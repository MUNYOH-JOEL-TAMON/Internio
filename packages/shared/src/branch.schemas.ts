import { z } from 'zod';
import { isValidIanaTimezone } from './auth.schemas.js';

export const workingScheduleSchema = z.object({
  workingDays: z
    .array(z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']))
    .min(1, 'Select at least one working day'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  graceMinutes: z.coerce.number().int().min(0).max(180).default(15),
});

export const createBranchSchema = z.object({
  name: z.string().trim().min(2, 'Branch name is required').max(120),
  code: z
    .string()
    .trim()
    .min(2, 'Branch code is required')
    .max(24)
    .regex(/^[A-Za-z0-9_-]+$/, 'Branch code may contain letters, numbers, hyphens, and underscores')
    .transform((v) => v.toUpperCase()),
  timezone: z
    .string()
    .trim()
    .refine(isValidIanaTimezone, 'Invalid IANA timezone identifier')
    .optional()
    .nullable(),
  address: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email('Invalid branch email').or(z.literal('')).optional(),
  workingSchedule: workingScheduleSchema.optional(),
});

export const updateBranchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  timezone: z
    .string()
    .trim()
    .refine(isValidIanaTimezone, 'Invalid IANA timezone identifier')
    .optional()
    .nullable(),
  address: z.string().trim().max(240).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email('Invalid branch email').or(z.literal('')).optional().nullable(),
  workingSchedule: workingScheduleSchema.optional().nullable(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']).optional(),
});

export const createBranchLocationSchema = z.object({
  name: z.string().trim().min(2, 'Location name is required').max(120),
  address: z.string().trim().max(240).optional(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  geofenceRadiusMeters: z.coerce.number().int().min(10).max(10000).default(100),
  timezone: z
    .string()
    .trim()
    .refine(isValidIanaTimezone, 'Invalid IANA timezone identifier')
    .optional()
    .nullable(),
});

export const updateBranchLocationSchema = createBranchLocationSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export type WorkingScheduleDto = z.infer<typeof workingScheduleSchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type CreateBranchLocationInput = z.infer<typeof createBranchLocationSchema>;
export type UpdateBranchLocationInput = z.infer<typeof updateBranchLocationSchema>;

export interface BranchLocationDto {
  id: string;
  branchId: string;
  companyId: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  timezone: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface BranchSummaryDto {
  id: string;
  companyId: string;
  name: string;
  code: string;
  timezone: string | null;
  effectiveTimezone: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  workingSchedule: WorkingScheduleDto | null;
  status: string;
  locationCount: number;
  assignedMemberCount: number;
  createdAt: string;
}

export interface BranchDashboardDto {
  branch: BranchSummaryDto;
  locations: BranchLocationDto[];
  localDate: string;
  localTimeFormatted: string;
}
