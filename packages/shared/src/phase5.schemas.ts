import { z } from 'zod';

export const REPORT_TYPES = [
  'OVERVIEW',
  'ATTENDANCE',
  'INTERNS',
  'EMPLOYEES',
  'LEAVE',
  'PERFORMANCE',
  'BRANCH_COMPARISON',
] as const;

export const REPORT_EXPORT_FORMATS = ['pdf', 'xlsx'] as const;

export const reportFilterQuerySchema = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
    .optional(),
  branchId: z.string().uuid().optional(),
});

export const reportExportQuerySchema = reportFilterQuerySchema.extend({
  reportType: z.enum(REPORT_TYPES).default('OVERVIEW'),
  format: z.enum(REPORT_EXPORT_FORMATS).default('pdf'),
});

export const updateNotificationPreferencesSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  mutedCategories: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
});

export type ReportFilterQueryInput = z.infer<typeof reportFilterQuerySchema>;
export type ReportExportQueryInput = z.infer<typeof reportExportQuerySchema>;
export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;

export interface ReportScopeMeta {
  timezone: string;
  from: string;
  to: string;
  branchId: string | null;
}

export interface CompanyOverviewReportDto {
  meta: ReportScopeMeta;
  totals: {
    activeInterns: number;
    completedInternships: number;
    activeEmployees: number;
    attendanceSessions: number;
    lateAttendanceSessions: number;
    pendingLeaveRequests: number;
    approvedLeaveDays: number;
    performanceReviewsCount: number;
    averagePerformanceScore: number | null;
  };
  attendanceByDay: Array<{
    date: string;
    total: number;
    late: number;
    checkedOut: number;
  }>;
  branchComparisons: Array<{
    branchId: string;
    branchName: string;
    activeInterns: number;
    activeEmployees: number;
    attendanceSessions: number;
    lateSessions: number;
  }>;
}

export interface AttendanceReportRowDto {
  id: string;
  localDate: string;
  personType: string;
  branchName: string;
  status: string;
  isLate: boolean;
  checkInAt: string;
  checkOutAt: string | null;
  distanceMeters: number | null;
}

export interface AttendanceReportDto {
  meta: ReportScopeMeta;
  summary: {
    totalSessions: number;
    checkedOutCount: number;
    lateCount: number;
    internSessions: number;
    employeeSessions: number;
  };
  rows: AttendanceReportRowDto[];
}

export interface InternReportDto {
  meta: ReportScopeMeta;
  summary: {
    totalInterns: number;
    activeInternships: number;
    completedInternships: number;
    terminatedInternships: number;
    submittedActivities: number;
    approvedActivities: number;
    evaluationsCount: number;
    averageEvaluationScore: number | null;
  };
  rows: Array<{
    internId: string;
    internCode: string;
    name: string;
    branchName: string;
    internshipTitle: string;
    status: string;
    startDate: string;
    expectedEndDate: string;
  }>;
}

export interface EmployeeReportDto {
  meta: ReportScopeMeta;
  summary: {
    totalEmployees: number;
    activeCount: number;
    onLeaveCount: number;
    terminatedCount: number;
    approvedLeaveDays: number;
    reviewsCount: number;
    averagePerformanceScore: number | null;
  };
  rows: Array<{
    employeeId: string;
    employeeCode: string;
    name: string;
    jobTitle: string;
    employmentType: string;
    employmentStatus: string;
    branchName: string;
    startDate: string;
  }>;
}

export interface LeaveReportDto {
  meta: ReportScopeMeta;
  summary: {
    totalRequests: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    approvedDays: number;
  };
  byType: Array<{
    leaveTypeName: string;
    requests: number;
    approvedDays: number;
  }>;
}

export interface PerformanceReportDto {
  meta: ReportScopeMeta;
  summary: {
    cyclesCount: number;
    reviewsCount: number;
    averageScore: number | null;
  };
  rows: Array<{
    cycleName: string;
    employeeCode: string;
    employeeName: string;
    overallScore: number | null;
    createdAt: string;
  }>;
}

export interface ReportExportHistoryDto {
  id: string;
  reportType: string;
  format: string;
  branchId: string | null;
  rowCount: number;
  createdAt: string;
}

export interface NotificationItemDto {
  id: string;
  type: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationCenterDto {
  unreadCount: number;
  items: NotificationItemDto[];
}

export interface NotificationPreferenceDto {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  mutedCategories: string[];
}

export interface BackgroundJobSummaryDto {
  id: string;
  jobType: string;
  companyId: string | null;
  status: string;
  attempts: number;
  maxAttempts: number;
  nextRunAt: string;
  lastError: string | null;
  completedAt: string | null;
  createdAt: string;
}
