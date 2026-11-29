import {
  InternshipStatus,
  LeaveRequestStatus,
} from '@prisma/client';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {
  ERROR_CODES,
  getEffectiveTimezone,
  getLocalDateString,
  type AttendanceReportDto,
  type CompanyOverviewReportDto,
  type EmployeeReportDto,
  type InternReportDto,
  type LeaveReportDto,
  type PerformanceReportDto,
  type ReportExportHistoryDto,
  type ReportExportQueryInput,
  type ReportFilterQueryInput,
  type ReportScopeMeta,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { prisma } from '../../lib/prisma.js';
import type { RbacRequestContext } from '../../middleware/authorizePermission.js';
import { recordAuditLog } from '../audit/audit.service.js';

interface ResolvedReportContext {
  timezone: string;
  from: string;
  to: string;
  requestedBranchId: string | null;
  branchIdsFilter: string[] | null; // null => company-wide; array => restricted branches
  selfOnlyMembershipId: string | null; // when user has neither COMPANY nor ASSIGNED_BRANCHES scope
  branchNameMap: Map<string, string>;
}

async function resolveReportContext(
  companyId: string,
  companyDefaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  filters: ReportFilterQueryInput,
): Promise<ResolvedReportContext> {
  const branches = await prisma.branch.findMany({
    where: { companyId },
    select: { id: true, name: true, timezone: true },
  });
  const branchMap = new Map(branches.map((b) => [b.id, b]));
  const branchNameMap = new Map(branches.map((b) => [b.id, b.name]));

  if (filters.branchId && !branchMap.has(filters.branchId)) {
    throw new AppError(
      'Branch does not belong to active company',
      403,
      ERROR_CODES.TENANT_SCOPE_VIOLATION,
    );
  }

  const hasBranchRole = rbac.roles.some((r) => r.scopeType === 'ASSIGNED_BRANCHES');
  let branchIdsFilter: string[] | null = null;
  let selfOnlyMembershipId: string | null = null;

  if (rbac.isCompanyWide) {
    branchIdsFilter = filters.branchId ? [filters.branchId] : null;
  } else if (hasBranchRole) {
    if (filters.branchId && !rbac.assignedBranchIds.includes(filters.branchId)) {
      throw new AppError(
        'Requested branch is outside your assigned branch scope',
        403,
        ERROR_CODES.BRANCH_SCOPE_VIOLATION,
      );
    }
    branchIdsFilter = filters.branchId ? [filters.branchId] : rbac.assignedBranchIds;
  } else {
    selfOnlyMembershipId = membershipId;
    if (filters.branchId) {
      branchIdsFilter = [filters.branchId];
    }
  }

  const branchTz = filters.branchId ? branchMap.get(filters.branchId)?.timezone : null;
  const timezone = getEffectiveTimezone(companyDefaultTimezone, branchTz);
  const now = new Date();
  const to = filters.to ?? getLocalDateString(now, timezone);
  const from = filters.from ?? getLocalDateString(new Date(now.getTime() - 30 * 86_400_000), timezone);

  if (from > to) {
    throw new AppError(
      'Start date cannot be after end date',
      400,
      ERROR_CODES.VALIDATION_ERROR,
    );
  }

  return {
    timezone,
    from,
    to,
    requestedBranchId: filters.branchId ?? null,
    branchIdsFilter,
    selfOnlyMembershipId,
    branchNameMap,
  };
}

function buildMeta(ctx: ResolvedReportContext): ReportScopeMeta {
  return {
    timezone: ctx.timezone,
    from: ctx.from,
    to: ctx.to,
    branchId: ctx.requestedBranchId,
  };
}

export async function getAttendanceReport(
  companyId: string,
  defaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  filters: ReportFilterQueryInput,
): Promise<AttendanceReportDto> {
  const ctx = await resolveReportContext(companyId, defaultTimezone, membershipId, rbac, filters);

  const sessions = await prisma.attendanceSession.findMany({
    where: {
      companyId,
      localDate: { gte: ctx.from, lte: ctx.to },
      ...(ctx.branchIdsFilter ? { branchId: { in: ctx.branchIdsFilter } } : {}),
      ...(ctx.selfOnlyMembershipId ? { companyMembershipId: ctx.selfOnlyMembershipId } : {}),
    },
    orderBy: [{ localDate: 'desc' }, { checkInAt: 'desc' }],
  });

  const rows = sessions.map((s) => ({
    id: s.id,
    localDate: s.localDate,
    personType: s.personType,
    branchName: s.branchId ? (ctx.branchNameMap.get(s.branchId) ?? 'Unassigned') : 'Company-Wide',
    status: s.status,
    isLate: s.isLate,
    checkInAt: s.checkInAt.toISOString(),
    checkOutAt: s.checkOutAt ? s.checkOutAt.toISOString() : null,
    distanceMeters: s.checkInDistanceMeters,
  }));

  return {
    meta: buildMeta(ctx),
    summary: {
      totalSessions: rows.length,
      checkedOutCount: rows.filter((r) => Boolean(r.checkOutAt)).length,
      lateCount: rows.filter((r) => r.isLate).length,
      internSessions: rows.filter((r) => r.personType === 'INTERN').length,
      employeeSessions: rows.filter((r) => r.personType === 'EMPLOYEE').length,
    },
    rows,
  };
}

export async function getInternReport(
  companyId: string,
  defaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  filters: ReportFilterQueryInput,
): Promise<InternReportDto> {
  const ctx = await resolveReportContext(companyId, defaultTimezone, membershipId, rbac, filters);

  const interns = await prisma.intern.findMany({
    where: {
      companyId,
      ...(ctx.branchIdsFilter ? { branchId: { in: ctx.branchIdsFilter } } : {}),
      ...(ctx.selfOnlyMembershipId
        ? {
            OR: [
              { companyMembershipId: ctx.selfOnlyMembershipId },
              { internships: { some: { supervisorMembershipId: ctx.selfOnlyMembershipId } } },
            ],
          }
        : {}),
    },
    include: {
      internships: { orderBy: { createdAt: 'desc' } },
      activities: {
        where: {
          activityDate: {
            gte: new Date(`${ctx.from}T00:00:00.000Z`),
            lte: new Date(`${ctx.to}T23:59:59.999Z`),
          },
        },
      },
    },
  });

  const memberships = await prisma.companyMembership.findMany({
    where: { companyId, id: { in: interns.map((i) => i.companyMembershipId) } },
    include: { user: { select: { firstName: true, lastName: true } } },
  });
  const memNameMap = new Map(
    memberships.map((m) => [m.id, `${m.user.firstName} ${m.user.lastName}`]),
  );

  const internshipIds = interns.flatMap((i) => i.internships.map((s) => s.id));
  const evaluations = internshipIds.length
    ? await prisma.internEvaluation.findMany({
        where: { companyId, internshipId: { in: internshipIds } },
      })
    : [];

  const allInternships = interns.flatMap((i) => i.internships);
  const allActivities = interns.flatMap((i) => i.activities);
  const avgEval =
    evaluations.length > 0
      ? Math.round(
          (evaluations.reduce((s, e) => s + Number(e.overallScore ?? 0), 0) / evaluations.length) *
            100,
        ) / 100
      : null;

  return {
    meta: buildMeta(ctx),
    summary: {
      totalInterns: interns.length,
      activeInternships: allInternships.filter(
        (s) => s.status === InternshipStatus.ACTIVE || s.status === InternshipStatus.EXTENDED,
      ).length,
      completedInternships: allInternships.filter((s) => s.status === InternshipStatus.COMPLETED)
        .length,
      terminatedInternships: allInternships.filter((s) => s.status === InternshipStatus.TERMINATED)
        .length,
      submittedActivities: allActivities.filter((a) => a.status !== 'DRAFT').length,
      approvedActivities: allActivities.filter((a) => a.status === 'APPROVED').length,
      evaluationsCount: evaluations.length,
      averageEvaluationScore: avgEval,
    },
    rows: interns.map((intern) => {
      const latest = intern.internships[0];
      return {
        internId: intern.id,
        internCode: intern.internCode,
        name: memNameMap.get(intern.companyMembershipId) ?? intern.internCode,
        branchName: intern.branchId
          ? (ctx.branchNameMap.get(intern.branchId) ?? 'Unassigned')
          : 'Company-Wide',
        internshipTitle: latest?.title ?? '—',
        status: latest?.status ?? 'NONE',
        startDate: latest ? latest.startDate.toISOString().slice(0, 10) : '—',
        expectedEndDate: latest ? latest.expectedEndDate.toISOString().slice(0, 10) : '—',
      };
    }),
  };
}

export async function getEmployeeReport(
  companyId: string,
  defaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  filters: ReportFilterQueryInput,
): Promise<EmployeeReportDto> {
  const ctx = await resolveReportContext(companyId, defaultTimezone, membershipId, rbac, filters);

  const employees = await prisma.employee.findMany({
    where: {
      companyId,
      ...(ctx.branchIdsFilter ? { branchId: { in: ctx.branchIdsFilter } } : {}),
      ...(ctx.selfOnlyMembershipId
        ? {
            OR: [
              { companyMembershipId: ctx.selfOnlyMembershipId },
              { managerMembershipId: ctx.selfOnlyMembershipId },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
  });

  const employeeIds = employees.map((e) => e.id);
  const [memberships, approvedLeaves, reviews] = await Promise.all([
    prisma.companyMembership.findMany({
      where: { companyId, id: { in: employees.map((e) => e.companyMembershipId) } },
      include: { user: { select: { firstName: true, lastName: true } } },
    }),
    employeeIds.length
      ? prisma.leaveRequest.findMany({
          where: {
            companyId,
            employeeId: { in: employeeIds },
            status: LeaveRequestStatus.APPROVED,
            startDate: {
              gte: new Date(`${ctx.from}T00:00:00.000Z`),
              lte: new Date(`${ctx.to}T23:59:59.999Z`),
            },
          },
        })
      : Promise.resolve([]),
    employeeIds.length
      ? prisma.performanceReview.findMany({
          where: {
            companyId,
            employeeId: { in: employeeIds },
          },
        })
      : Promise.resolve([]),
  ]);

  const memMap = new Map(memberships.map((m) => [m.id, `${m.user.firstName} ${m.user.lastName}`]));
  const scored = reviews.filter((r) => r.overallScore !== null);
  const avgScore =
    scored.length > 0
      ? Math.round(
          (scored.reduce((s, r) => s + Number(r.overallScore ?? 0), 0) / scored.length) * 100,
        ) / 100
      : null;

  return {
    meta: buildMeta(ctx),
    summary: {
      totalEmployees: employees.length,
      activeCount: employees.filter((e) => e.employmentStatus === 'ACTIVE').length,
      onLeaveCount: employees.filter((e) => e.employmentStatus === 'ON_LEAVE').length,
      terminatedCount: employees.filter((e) => e.employmentStatus === 'TERMINATED').length,
      approvedLeaveDays: approvedLeaves.reduce((s, l) => s + l.totalDays, 0),
      reviewsCount: reviews.length,
      averagePerformanceScore: avgScore,
    },
    rows: employees.map((emp) => ({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      name: memMap.get(emp.companyMembershipId) ?? emp.employeeCode,
      jobTitle: emp.jobTitle,
      employmentType: emp.employmentType,
      employmentStatus: emp.employmentStatus,
      branchName: emp.branchId
        ? (ctx.branchNameMap.get(emp.branchId) ?? 'Unassigned')
        : 'Company-Wide',
      startDate: emp.startDate.toISOString().slice(0, 10),
    })),
  };
}

export async function getLeaveReport(
  companyId: string,
  defaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  filters: ReportFilterQueryInput,
): Promise<LeaveReportDto> {
  const ctx = await resolveReportContext(companyId, defaultTimezone, membershipId, rbac, filters);

  const requests = await prisma.leaveRequest.findMany({
    where: {
      companyId,
      startDate: {
        gte: new Date(`${ctx.from}T00:00:00.000Z`),
        lte: new Date(`${ctx.to}T23:59:59.999Z`),
      },
      ...(ctx.branchIdsFilter ? { branchId: { in: ctx.branchIdsFilter } } : {}),
      ...(ctx.selfOnlyMembershipId
        ? { employee: { companyMembershipId: ctx.selfOnlyMembershipId } }
        : {}),
    },
    include: { leaveType: { select: { name: true } } },
  });

  const byTypeMap = new Map<string, { requests: number; approvedDays: number }>();
  for (const r of requests) {
    const entry = byTypeMap.get(r.leaveType.name) ?? { requests: 0, approvedDays: 0 };
    entry.requests += 1;
    if (r.status === LeaveRequestStatus.APPROVED) {
      entry.approvedDays += r.totalDays;
    }
    byTypeMap.set(r.leaveType.name, entry);
  }

  return {
    meta: buildMeta(ctx),
    summary: {
      totalRequests: requests.length,
      pendingCount: requests.filter((r) => r.status === LeaveRequestStatus.PENDING).length,
      approvedCount: requests.filter((r) => r.status === LeaveRequestStatus.APPROVED).length,
      rejectedCount: requests.filter((r) => r.status === LeaveRequestStatus.REJECTED).length,
      approvedDays: requests
        .filter((r) => r.status === LeaveRequestStatus.APPROVED)
        .reduce((s, r) => s + r.totalDays, 0),
    },
    byType: Array.from(byTypeMap.entries()).map(([leaveTypeName, v]) => ({
      leaveTypeName,
      requests: v.requests,
      approvedDays: v.approvedDays,
    })),
  };
}

export async function getPerformanceReport(
  companyId: string,
  defaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  filters: ReportFilterQueryInput,
): Promise<PerformanceReportDto> {
  const ctx = await resolveReportContext(companyId, defaultTimezone, membershipId, rbac, filters);

  const [cyclesCount, reviews] = await Promise.all([
    prisma.performanceCycle.count({ where: { companyId } }),
    prisma.performanceReview.findMany({
      where: {
        companyId,
        employee: {
          ...(ctx.branchIdsFilter ? { branchId: { in: ctx.branchIdsFilter } } : {}),
          ...(ctx.selfOnlyMembershipId
            ? { companyMembershipId: ctx.selfOnlyMembershipId }
            : {}),
        },
      },
      include: {
        cycle: { select: { name: true } },
        employee: { select: { employeeCode: true, companyMembershipId: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const memberships = await prisma.companyMembership.findMany({
    where: { companyId, id: { in: reviews.map((r) => r.employee.companyMembershipId) } },
    include: { user: { select: { firstName: true, lastName: true } } },
  });
  const memMap = new Map(memberships.map((m) => [m.id, `${m.user.firstName} ${m.user.lastName}`]));

  const scored = reviews.filter((r) => r.overallScore !== null);
  const averageScore =
    scored.length > 0
      ? Math.round(
          (scored.reduce((s, r) => s + Number(r.overallScore ?? 0), 0) / scored.length) * 100,
        ) / 100
      : null;

  return {
    meta: buildMeta(ctx),
    summary: {
      cyclesCount,
      reviewsCount: reviews.length,
      averageScore,
    },
    rows: reviews.map((r) => ({
      cycleName: r.cycle.name,
      employeeCode: r.employee.employeeCode,
      employeeName: memMap.get(r.employee.companyMembershipId) ?? r.employee.employeeCode,
      overallScore: r.overallScore,
      createdAt: r.createdAt.toISOString().slice(0, 10),
    })),
  };
}

export async function getOverviewReport(
  companyId: string,
  defaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  filters: ReportFilterQueryInput,
): Promise<CompanyOverviewReportDto> {
  const ctx = await resolveReportContext(companyId, defaultTimezone, membershipId, rbac, filters);

  const [attendance, interns, employees, leave, performance, branches] = await Promise.all([
    getAttendanceReport(companyId, defaultTimezone, membershipId, rbac, filters),
    getInternReport(companyId, defaultTimezone, membershipId, rbac, filters),
    getEmployeeReport(companyId, defaultTimezone, membershipId, rbac, filters),
    getLeaveReport(companyId, defaultTimezone, membershipId, rbac, filters),
    getPerformanceReport(companyId, defaultTimezone, membershipId, rbac, filters),
    prisma.branch.findMany({
      where: {
        companyId,
        ...(ctx.branchIdsFilter ? { id: { in: ctx.branchIdsFilter } } : {}),
      },
      select: { id: true, name: true },
    }),
  ]);

  const byDayMap = new Map<string, { total: number; late: number; checkedOut: number }>();
  for (const row of attendance.rows) {
    const entry = byDayMap.get(row.localDate) ?? { total: 0, late: 0, checkedOut: 0 };
    entry.total += 1;
    if (row.isLate) entry.late += 1;
    if (row.checkOutAt) entry.checkedOut += 1;
    byDayMap.set(row.localDate, entry);
  }

  const branchComparisons = await Promise.all(
    branches.map(async (b) => {
      const [activeInterns, activeEmployees, attendanceSessions, lateSessions] = await Promise.all([
        prisma.intern.count({ where: { companyId, branchId: b.id } }),
        prisma.employee.count({
          where: { companyId, branchId: b.id, employmentStatus: { in: ['ACTIVE', 'ON_LEAVE'] } },
        }),
        prisma.attendanceSession.count({
          where: { companyId, branchId: b.id, localDate: { gte: ctx.from, lte: ctx.to } },
        }),
        prisma.attendanceSession.count({
          where: {
            companyId,
            branchId: b.id,
            isLate: true,
            localDate: { gte: ctx.from, lte: ctx.to },
          },
        }),
      ]);
      return {
        branchId: b.id,
        branchName: b.name,
        activeInterns,
        activeEmployees,
        attendanceSessions,
        lateSessions,
      };
    }),
  );

  return {
    meta: buildMeta(ctx),
    totals: {
      activeInterns: interns.summary.activeInternships,
      completedInternships: interns.summary.completedInternships,
      activeEmployees: employees.summary.activeCount,
      attendanceSessions: attendance.summary.totalSessions,
      lateAttendanceSessions: attendance.summary.lateCount,
      pendingLeaveRequests: leave.summary.pendingCount,
      approvedLeaveDays: leave.summary.approvedDays,
      performanceReviewsCount: performance.summary.reviewsCount,
      averagePerformanceScore: performance.summary.averageScore,
    },
    attendanceByDay: Array.from(byDayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({ date, ...v })),
    branchComparisons,
  };
}

async function buildTabularExport(
  companyId: string,
  defaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  query: ReportExportQueryInput,
): Promise<{ title: string; columns: string[]; rows: Array<Array<string | number>> }> {
  if (query.reportType === 'ATTENDANCE') {
    const r = await getAttendanceReport(companyId, defaultTimezone, membershipId, rbac, query);
    return {
      title: `Attendance Report (${r.meta.from} to ${r.meta.to}, ${r.meta.timezone})`,
      columns: ['Date', 'Type', 'Branch', 'Status', 'Late', 'Distance (m)'],
      rows: r.rows.map((x) => [
        x.localDate,
        x.personType,
        x.branchName,
        x.status,
        x.isLate ? 'Yes' : 'No',
        x.distanceMeters !== null ? Math.round(x.distanceMeters) : '-',
      ]),
    };
  }

  if (query.reportType === 'INTERNS') {
    const r = await getInternReport(companyId, defaultTimezone, membershipId, rbac, query);
    return {
      title: `Intern Report (${r.meta.from} to ${r.meta.to})`,
      columns: ['Intern Code', 'Name', 'Branch', 'Title', 'Status', 'Start', 'Expected End'],
      rows: r.rows.map((x) => [
        x.internCode,
        x.name,
        x.branchName,
        x.internshipTitle,
        x.status,
        x.startDate,
        x.expectedEndDate,
      ]),
    };
  }

  if (query.reportType === 'EMPLOYEES') {
    const r = await getEmployeeReport(companyId, defaultTimezone, membershipId, rbac, query);
    return {
      title: `Employee Report (${r.meta.from} to ${r.meta.to})`,
      columns: ['Employee Code', 'Name', 'Job Title', 'Type', 'Status', 'Branch', 'Start Date'],
      rows: r.rows.map((x) => [
        x.employeeCode,
        x.name,
        x.jobTitle,
        x.employmentType,
        x.employmentStatus,
        x.branchName,
        x.startDate,
      ]),
    };
  }

  if (query.reportType === 'LEAVE') {
    const r = await getLeaveReport(companyId, defaultTimezone, membershipId, rbac, query);
    return {
      title: `Leave Utilization Report (${r.meta.from} to ${r.meta.to})`,
      columns: ['Leave Type', 'Total Requests', 'Approved Days'],
      rows: r.byType.map((x) => [x.leaveTypeName, x.requests, x.approvedDays]),
    };
  }

  if (query.reportType === 'PERFORMANCE') {
    const r = await getPerformanceReport(companyId, defaultTimezone, membershipId, rbac, query);
    return {
      title: `Performance Summary (${r.meta.from} to ${r.meta.to})`,
      columns: ['Cycle', 'Employee Code', 'Employee', 'Overall Score (%)', 'Date'],
      rows: r.rows.map((x) => [
        x.cycleName,
        x.employeeCode,
        x.employeeName,
        x.overallScore ?? '-',
        x.createdAt,
      ]),
    };
  }

  const overview = await getOverviewReport(companyId, defaultTimezone, membershipId, rbac, query);
  return {
    title: `Company Workforce Overview (${overview.meta.from} to ${overview.meta.to}, ${overview.meta.timezone})`,
    columns: ['Branch', 'Active Interns', 'Active Employees', 'Attendance Sessions', 'Late Sessions'],
    rows: overview.branchComparisons.map((b) => [
      b.branchName,
      b.activeInterns,
      b.activeEmployees,
      b.attendanceSessions,
      b.lateSessions,
    ]),
  };
}

async function generatePdfBuffer(
  title: string,
  columns: string[],
  rows: Array<Array<string | number>>,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fillColor('#183D32').fontSize(18).text('Internio Operational Report');
    doc.moveDown(0.3);
    doc.fillColor('#292F2C').fontSize(12).text(title);
    doc.moveDown(0.5);
    doc.fillColor('#747B75').fontSize(9).text(`Generated at: ${new Date().toISOString()}`);
    doc.moveDown(1);

    doc.fillColor('#183D32').fontSize(10).text(columns.join('  |  '));
    doc.moveDown(0.4);

    if (rows.length === 0) {
      doc.fillColor('#747B75').fontSize(10).text('No matching records for the selected filters.');
    } else {
      for (const row of rows) {
        doc.fillColor('#292F2C').fontSize(9).text(row.map(String).join('  |  '));
        doc.moveDown(0.25);
      }
    }

    doc.end();
  });
}

async function generateExcelBuffer(
  title: string,
  columns: string[],
  rows: Array<Array<string | number>>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Internio';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Report');
  sheet.addRow([title]);
  sheet.addRow([]);
  const headerRow = sheet.addRow(columns);
  headerRow.font = { bold: true };
  for (const r of rows) {
    sheet.addRow(r);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function exportReport(
  companyId: string,
  defaultTimezone: string,
  membershipId: string,
  rbac: RbacRequestContext,
  query: ReportExportQueryInput,
  actorUserId: string,
): Promise<{ buffer: Buffer; filename: string; mimeType: string; rowCount: number }> {
  const { title, columns, rows } = await buildTabularExport(
    companyId,
    defaultTimezone,
    membershipId,
    rbac,
    query,
  );

  const buffer =
    query.format === 'pdf'
      ? await generatePdfBuffer(title, columns, rows)
      : await generateExcelBuffer(title, columns, rows);

  const filename = `internio-${query.reportType.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.${query.format}`;
  const mimeType =
    query.format === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  await prisma.reportExportHistory.create({
    data: {
      companyId,
      branchId: query.branchId ?? null,
      requestedByMembershipId: membershipId,
      reportType: query.reportType,
      format: query.format,
      filters: { from: query.from ?? null, to: query.to ?? null },
      rowCount: rows.length,
    },
  });

  await recordAuditLog({
    actorUserId,
    companyId,
    branchId: query.branchId ?? null,
    action: 'reports.exported',
    resourceType: 'report_export',
    afterState: { reportType: query.reportType, format: query.format, rowCount: rows.length },
  });

  return { buffer, filename, mimeType, rowCount: rows.length };
}

export async function listExportHistory(companyId: string): Promise<ReportExportHistoryDto[]> {
  const rows = await prisma.reportExportHistory.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });

  return rows.map((r) => ({
    id: r.id,
    reportType: r.reportType,
    format: r.format,
    branchId: r.branchId,
    rowCount: r.rowCount,
    createdAt: r.createdAt.toISOString(),
  }));
}
