import { z } from 'zod';

export const attendanceCheckInSchema = z.object({
  personType: z.enum(['INTERN', 'EMPLOYEE']),
  locationId: z.string().uuid().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  accuracyMeters: z.coerce.number().min(0).optional(),
  capturedAt: z.string().datetime().optional(),
});

export const attendanceCheckOutSchema = z.object({
  locationId: z.string().uuid().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  accuracyMeters: z.coerce.number().min(0).optional(),
  capturedAt: z.string().datetime().optional(),
});

export const attendanceCorrectionSchema = z.object({
  newCheckInAt: z.string().datetime().optional(),
  newCheckOutAt: z.string().datetime().optional().nullable(),
  newStatus: z.enum(['CHECKED_IN', 'CHECKED_OUT', 'INCOMPLETE', 'LATE', 'ABSENT', 'EXCUSED']),
  reason: z.string().trim().min(3, 'Correction reason is required').max(500),
});

export const registerEmployeeSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  employeeCode: z.string().trim().min(2).max(40).optional(),
  jobTitle: z.string().trim().min(2, 'Job title is required').max(120),
  employmentType: z.enum(['PERMANENT', 'CONTRACT', 'TEMPORARY', 'PART_TIME']).default('PERMANENT'),
  branchId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  managerMembershipId: z.string().uuid().optional().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  contractEndDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  phone: z.string().trim().max(40).optional(),
});

export const transferEmployeeSchema = z.object({
  newBranchId: z.string().uuid().optional().nullable(),
  newJobTitle: z.string().trim().min(2).max(120).optional(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  notes: z.string().trim().max(500).optional(),
});

export const createLeaveTypeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(80),
  isPaid: z.boolean().default(true),
  defaultDaysPerYear: z.coerce.number().min(0).max(365).default(15),
  requiresEvidence: z.boolean().default(false),
});

export const createLeaveRequestSchema = z.object({
  leaveTypeId: z.string().uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalDays: z.coerce.number().positive().max(365),
  reason: z.string().trim().min(3, 'Leave reason is required').max(500),
});

export const reviewLeaveRequestSchema = z.object({
  comment: z.string().trim().max(500).optional(),
});

export const createPerformanceCycleSchema = z.object({
  name: z.string().trim().min(2).max(120),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  criteria: z
    .array(z.object({ name: z.string().min(1), weight: z.coerce.number().positive() }))
    .min(1),
});

export const createPerformanceReviewSchema = z.object({
  employeeId: z.string().uuid(),
  achievements: z.string().trim().max(2000).optional(),
  scores: z
    .array(
      z.object({
        criterion: z.string().min(1),
        maxScore: z.coerce.number().positive(),
        score: z.coerce.number().min(0),
      }),
    )
    .min(1),
  managerFeedback: z.string().trim().min(3).max(2000),
});

export type AttendanceCheckInInput = z.infer<typeof attendanceCheckInSchema>;
export type AttendanceCheckOutInput = z.infer<typeof attendanceCheckOutSchema>;
export type AttendanceCorrectionInput = z.infer<typeof attendanceCorrectionSchema>;
export type RegisterEmployeeInput = z.infer<typeof registerEmployeeSchema>;
export type TransferEmployeeInput = z.infer<typeof transferEmployeeSchema>;
export type CreateLeaveTypeInput = z.infer<typeof createLeaveTypeSchema>;
export type CreateLeaveRequestInput = z.infer<typeof createLeaveRequestSchema>;
export type CreatePerformanceCycleInput = z.infer<typeof createPerformanceCycleSchema>;
export type CreatePerformanceReviewInput = z.infer<typeof createPerformanceReviewSchema>;

export interface AttendanceSessionDto {
  id: string;
  companyMembershipId: string;
  personType: string;
  branchId: string | null;
  locationId: string | null;
  localDate: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInDistanceMeters: number | null;
  status: string;
  isLate: boolean;
}

export interface EmployeeSummaryDto {
  id: string;
  companyId: string;
  companyMembershipId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  employmentType: string;
  employmentStatus: string;
  branchId: string | null;
  branchName: string | null;
  startDate: string;
}

export interface LeaveRequestDto {
  id: string;
  employeeId: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: string;
  reviewComment: string | null;
}

export interface PerformanceCycleDto {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  criteria: Array<{ name: string; weight: number }>;
}
