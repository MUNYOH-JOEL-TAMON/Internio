import { z } from 'zod';

export const registerInternSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  branchId: z.string().uuid().optional().nullable(),
  supervisorMembershipId: z.string().uuid().optional().nullable(),
  department: z.string().trim().max(100).optional(),
  educationalInstitution: z.string().trim().max(160).optional(),
  programme: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  internshipType: z.string().trim().min(2).max(60).default('ACADEMIC'),
  title: z.string().trim().min(2, 'Internship title is required').max(160),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  expectedEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  objectives: z.array(z.string().trim().min(1)).optional(),
});

export const extendInternshipSchema = z.object({
  newExpectedEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  reason: z.string().trim().min(3).max(240).optional(),
});

export const terminateInternshipSchema = z.object({
  actualEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  reason: z.string().trim().min(3, 'Termination reason is required').max(500),
});

export const completeInternshipSchema = z.object({
  actualEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  completionNotes: z.string().trim().max(1000).optional(),
});

export const createDailyActivitySchema = z.object({
  activityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  activitiesPerformed: z.string().trim().min(3, 'Describe activities performed').max(4000),
  skillsAcquired: z.string().trim().max(2000).optional(),
  challenges: z.string().trim().max(2000).optional(),
  solutions: z.string().trim().max(2000).optional(),
  remarks: z.string().trim().max(2000).optional(),
  submitImmediately: z.boolean().default(false),
});

export const updateDailyActivitySchema = createDailyActivitySchema
  .omit({ submitImmediately: true })
  .partial();

export const reviewDailyActivitySchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED', 'REVISION_REQUESTED']),
  feedback: z.string().trim().min(2, 'Feedback is required').max(2000),
});

export const evaluationCriterionScoreSchema = z.object({
  criterion: z.string().trim().min(1).max(120),
  maxScore: z.coerce.number().positive(),
  score: z.coerce.number().min(0),
  comment: z.string().trim().max(500).optional(),
});

export const createInternEvaluationSchema = z.object({
  title: z.string().trim().min(2, 'Evaluation title is required').max(120),
  criteriaScores: z.array(evaluationCriterionScoreSchema).min(1),
  summaryFeedback: z.string().trim().min(3, 'Summary feedback is required').max(2000),
  isFinal: z.boolean().default(false),
});

export type RegisterInternInput = z.infer<typeof registerInternSchema>;
export type ExtendInternshipInput = z.infer<typeof extendInternshipSchema>;
export type TerminateInternshipInput = z.infer<typeof terminateInternshipSchema>;
export type CompleteInternshipInput = z.infer<typeof completeInternshipSchema>;
export type CreateDailyActivityInput = z.infer<typeof createDailyActivitySchema>;
export type UpdateDailyActivityInput = z.infer<typeof updateDailyActivitySchema>;
export type ReviewDailyActivityInput = z.infer<typeof reviewDailyActivitySchema>;
export type CreateInternEvaluationInput = z.infer<typeof createInternEvaluationSchema>;

export interface InternSummaryDto {
  id: string;
  companyId: string;
  companyMembershipId: string;
  internCode: string;
  firstName: string;
  lastName: string;
  email: string;
  branchId: string | null;
  branchName: string | null;
  department: string | null;
  educationalInstitution: string | null;
  programme: string | null;
  membershipStatus: string;
  activeInternship: {
    id: string;
    title: string;
    internshipType: string;
    status: string;
    startDate: string;
    expectedEndDate: string;
    actualEndDate: string | null;
    supervisorMembershipId: string | null;
  } | null;
}

export interface DailyActivityDto {
  id: string;
  internshipId: string;
  internId: string;
  activityDate: string;
  activitiesPerformed: string;
  skillsAcquired: string | null;
  challenges: string | null;
  solutions: string | null;
  remarks: string | null;
  status: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviews: Array<{
    id: string;
    decision: string;
    feedback: string;
    createdAt: string;
  }>;
}

export interface InternEvaluationDto {
  id: string;
  internshipId: string;
  title: string;
  criteriaScores: Array<{
    criterion: string;
    maxScore: number;
    score: number;
    comment?: string;
  }>;
  overallScore: number | null;
  summaryFeedback: string;
  isFinal: boolean;
  publishedAt: string | null;
  createdAt: string;
}
