import { AttendancePersonType, AttendanceStatus, Prisma } from '@prisma/client';
import {
  calculateHaversineDistanceMeters,
  ERROR_CODES,
  getEffectiveTimezone,
  getLocalDateString,
  type AttendanceCheckInInput,
  type AttendanceCheckOutInput,
  type AttendanceCorrectionInput,
  type AttendanceSessionDto,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { prisma } from '../../lib/prisma.js';
import type { RbacRequestContext } from '../../middleware/authorizePermission.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { evaluateModuleEntitlement } from '../subscriptions/subscriptions.service.js';

function mapSession(s: {
  id: string;
  companyMembershipId: string;
  personType: AttendancePersonType;
  branchId: string | null;
  locationId: string | null;
  localDate: string;
  checkInAt: Date;
  checkOutAt: Date | null;
  checkInDistanceMeters: number | null;
  status: AttendanceStatus;
  isLate: boolean;
}): AttendanceSessionDto {
  return {
    id: s.id,
    companyMembershipId: s.companyMembershipId,
    personType: s.personType,
    branchId: s.branchId,
    locationId: s.locationId,
    localDate: s.localDate,
    checkInAt: s.checkInAt.toISOString(),
    checkOutAt: s.checkOutAt ? s.checkOutAt.toISOString() : null,
    checkInDistanceMeters: s.checkInDistanceMeters,
    status: s.status,
    isLate: s.isLate,
  };
}

async function resolvePolicy(companyId: string, branchId: string | null) {
  if (branchId) {
    const branchPolicy = await prisma.attendancePolicy.findFirst({
      where: { companyId, branchId },
    });
    if (branchPolicy) return branchPolicy;
  }

  const companyPolicy = await prisma.attendancePolicy.findFirst({
    where: { companyId, branchId: null },
  });

  return (
    companyPolicy ?? {
      expectedStartTime: '08:30',
      expectedEndTime: '17:00',
      graceMinutes: 15,
      maxGpsAccuracyMeters: 150,
      maxCoordinateAgeSeconds: 120,
      requireGeofence: true,
      allowMultipleSessionsPerDay: false,
    }
  );
}

async function validateGeofenceIfRequired(params: {
  companyId: string;
  branchId: string | null;
  locationId?: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  capturedAt?: string;
  policy: {
    requireGeofence: boolean;
    maxGpsAccuracyMeters: number;
    maxCoordinateAgeSeconds: number;
  };
}): Promise<{ locationId: string | null; distanceMeters: number | null }> {
  if (!params.locationId && !params.policy.requireGeofence) {
    return { locationId: null, distanceMeters: null };
  }

  if (!params.locationId) {
    throw new AppError(
      'Attendance location is required by policy',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  const location = await prisma.branchLocation.findFirst({
    where: {
      id: params.locationId,
      companyId: params.companyId,
      ...(params.branchId ? { branchId: params.branchId } : {}),
    },
  });

  if (!location || !location.isActive) {
    throw new AppError(
      'Selected attendance location is inactive or invalid',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  if (params.latitude === undefined || params.longitude === undefined) {
    throw new AppError(
      'GPS coordinates are required for geofence verification',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  if (
    params.accuracyMeters !== undefined &&
    params.accuracyMeters > params.policy.maxGpsAccuracyMeters
  ) {
    throw new AppError(
      `GPS accuracy (${params.accuracyMeters}m) exceeds maximum threshold (${params.policy.maxGpsAccuracyMeters}m)`,
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  if (params.capturedAt) {
    const ageSeconds = (Date.now() - new Date(params.capturedAt).getTime()) / 1000;
    if (ageSeconds > params.policy.maxCoordinateAgeSeconds) {
      throw new AppError(
        'Location reading is stale; please refresh GPS coordinates',
        400,
        ERROR_CODES.VALIDATION_ERROR,
      );
    }
  }

  const distanceMeters = calculateHaversineDistanceMeters(
    params.latitude,
    params.longitude,
    location.latitude,
    location.longitude,
  );

  if (distanceMeters > location.geofenceRadiusMeters) {
    throw new AppError(
      `Outside geofence boundary (${distanceMeters}m from ${location.name}; allowed ${location.geofenceRadiusMeters}m)`,
      403,
      ERROR_CODES.PERMISSION_DENIED,
    );
  }

  return { locationId: location.id, distanceMeters };
}

export async function checkIn(
  companyId: string,
  companyDefaultTimezone: string,
  membershipId: string,
  input: AttendanceCheckInInput,
): Promise<AttendanceSessionDto> {
  await evaluateModuleEntitlement(
    companyId,
    input.personType === 'INTERN' ? 'INTERN_MANAGEMENT' : 'EMPLOYEE_MANAGEMENT',
  );

  let branchId: string | null = null;
  if (input.personType === 'INTERN') {
    const intern = await prisma.intern.findFirst({
      where: { companyId, companyMembershipId: membershipId },
      select: { id: true, branchId: true },
    });
    if (!intern) {
      throw new AppError('Active intern profile not found', 403, ERROR_CODES.PERMISSION_DENIED);
    }
    branchId = intern.branchId;
  } else {
    const employee = await prisma.employee.findFirst({
      where: { companyId, companyMembershipId: membershipId },
      select: { id: true, branchId: true },
    });
    if (!employee) {
      throw new AppError('Active employee profile not found', 403, ERROR_CODES.PERMISSION_DENIED);
    }
    branchId = employee.branchId;
  }

  const branch = branchId
    ? await prisma.branch.findFirst({
        where: { id: branchId, companyId },
        select: { timezone: true },
      })
    : null;
  const effectiveTimezone = getEffectiveTimezone(branch?.timezone, companyDefaultTimezone);
  const now = new Date();
  const localDate = getLocalDateString(now, effectiveTimezone);
  const policy = await resolvePolicy(companyId, branchId);

  const openSession = await prisma.attendanceSession.findFirst({
    where: {
      companyId,
      companyMembershipId: membershipId,
      checkOutAt: null,
      status: { in: [AttendanceStatus.CHECKED_IN, AttendanceStatus.LATE] },
    },
  });

  if (openSession) {
    throw new AppError(
      'You already have an active check-in session',
      409,
      ERROR_CODES.STATE_TRANSITION_INVALID,
    );
  }

  if (!policy.allowMultipleSessionsPerDay) {
    const existingToday = await prisma.attendanceSession.findFirst({
      where: {
        companyId,
        companyMembershipId: membershipId,
        localDate,
      },
    });
    if (existingToday) {
      throw new AppError(
        'An attendance session already exists for today',
        409,
        ERROR_CODES.STATE_TRANSITION_INVALID,
      );
    }
  }

  const geo = await validateGeofenceIfRequired({
    companyId,
    branchId,
    locationId: input.locationId,
    latitude: input.latitude,
    longitude: input.longitude,
    accuracyMeters: input.accuracyMeters,
    capturedAt: input.capturedAt,
    policy,
  });

  const localTimeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: effectiveTimezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  const [curHour = 0, curMin = 0] = localTimeStr.split(':').map(Number);
  const [expHour = 8, expMin = 30] = policy.expectedStartTime.split(':').map(Number);
  const isLate = curHour * 60 + curMin > expHour * 60 + expMin + policy.graceMinutes;

  const created = await prisma.attendanceSession.create({
    data: {
      companyId,
      companyMembershipId: membershipId,
      personType: input.personType as AttendancePersonType,
      branchId,
      locationId: geo.locationId,
      localDate,
      checkInAt: now,
      checkInLat: input.latitude ?? null,
      checkInLng: input.longitude ?? null,
      checkInAccuracyMeters: input.accuracyMeters ?? null,
      checkInDistanceMeters: geo.distanceMeters,
      status: isLate ? AttendanceStatus.LATE : AttendanceStatus.CHECKED_IN,
      isLate,
    },
  });

  return mapSession(created);
}

export async function checkOut(
  companyId: string,
  membershipId: string,
  input: AttendanceCheckOutInput,
): Promise<AttendanceSessionDto> {
  const openSession = await prisma.attendanceSession.findFirst({
    where: {
      companyId,
      companyMembershipId: membershipId,
      checkOutAt: null,
      status: { in: [AttendanceStatus.CHECKED_IN, AttendanceStatus.LATE] },
    },
    orderBy: { checkInAt: 'desc' },
  });

  if (!openSession) {
    throw new AppError(
      'No active check-in session found to check out from',
      400,
      ERROR_CODES.STATE_TRANSITION_INVALID,
    );
  }

  const policy = await resolvePolicy(companyId, openSession.branchId);
  const geo = await validateGeofenceIfRequired({
    companyId,
    branchId: openSession.branchId,
    locationId: input.locationId ?? openSession.locationId ?? undefined,
    latitude: input.latitude,
    longitude: input.longitude,
    accuracyMeters: input.accuracyMeters,
    capturedAt: input.capturedAt,
    policy,
  });

  const updated = await prisma.attendanceSession.update({
    where: { id: openSession.id },
    data: {
      checkOutAt: new Date(),
      checkOutLat: input.latitude ?? null,
      checkOutLng: input.longitude ?? null,
      checkOutDistanceMeters: geo.distanceMeters,
      status: AttendanceStatus.CHECKED_OUT,
    },
  });

  return mapSession(updated);
}

export async function listAttendance(
  companyId: string,
  membershipId: string,
  rbac: RbacRequestContext,
): Promise<AttendanceSessionDto[]> {
  const hasBranchRole = rbac.roles.some((r) => r.scopeType === 'ASSIGNED_BRANCHES');

  const where: Prisma.AttendanceSessionWhereInput = {
    companyId,
    ...(rbac.isCompanyWide
      ? {}
      : hasBranchRole
        ? { branchId: { in: rbac.assignedBranchIds } }
        : { companyMembershipId: membershipId }),
  };

  const rows = await prisma.attendanceSession.findMany({
    where,
    orderBy: [{ localDate: 'desc' }, { checkInAt: 'desc' }],
    take: 100,
  });

  return rows.map(mapSession);
}

export async function correctAttendance(
  companyId: string,
  sessionId: string,
  correctedByMembershipId: string,
  rbac: RbacRequestContext,
  input: AttendanceCorrectionInput,
  actorUserId: string,
): Promise<AttendanceSessionDto> {
  const existing = await prisma.attendanceSession.findFirst({
    where: { id: sessionId, companyId },
  });

  if (!existing) {
    throw new AppError('Attendance session not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  if (
    !rbac.isCompanyWide &&
    (!existing.branchId || !rbac.assignedBranchIds.includes(existing.branchId))
  ) {
    throw new AppError(
      'You do not have branch scope to correct this attendance record',
      403,
      ERROR_CODES.BRANCH_SCOPE_VIOLATION,
    );
  }

  const nextCheckIn = input.newCheckInAt ? new Date(input.newCheckInAt) : existing.checkInAt;
  const nextCheckOut =
    input.newCheckOutAt !== undefined
      ? input.newCheckOutAt
        ? new Date(input.newCheckOutAt)
        : null
      : existing.checkOutAt;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.attendanceCorrection.create({
      data: {
        companyId,
        attendanceSessionId: existing.id,
        correctedByMembershipId,
        previousCheckInAt: existing.checkInAt,
        previousCheckOutAt: existing.checkOutAt,
        previousStatus: existing.status,
        newCheckInAt: nextCheckIn,
        newCheckOutAt: nextCheckOut,
        newStatus: input.newStatus as AttendanceStatus,
        reason: input.reason,
      },
    });

    const session = await tx.attendanceSession.update({
      where: { id: existing.id },
      data: {
        checkInAt: nextCheckIn,
        checkOutAt: nextCheckOut,
        status: input.newStatus as AttendanceStatus,
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        companyId,
        branchId: existing.branchId,
        action: 'attendance.corrected',
        resourceType: 'attendance_session',
        resourceId: existing.id,
        beforeState: { status: existing.status, checkInAt: existing.checkInAt },
        afterState: { status: session.status, reason: input.reason },
      },
      tx,
    );

    return session;
  });

  return mapSession(updated);
}
