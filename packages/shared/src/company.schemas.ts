import { z } from 'zod';
import { isValidIanaTimezone } from './auth.schemas.js';

export const companyBrandingSchema = z.object({
  tagline: z.string().trim().max(160).optional(),
  supportEmail: z.string().trim().email('Invalid support email').or(z.literal('')).optional(),
  websiteUrl: z.string().trim().url('Invalid website URL').or(z.literal('')).optional(),
});

export const switchWorkspaceSchema = z.object({
  companyId: z.string().uuid('Valid company ID is required'),
});

export const updateCurrentCompanySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Company name must be at least 2 characters')
      .max(120)
      .optional(),
    defaultTimezone: z
      .string()
      .trim()
      .refine(isValidIanaTimezone, 'Invalid IANA timezone identifier')
      .optional(),
    branding: companyBrandingSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined || data.defaultTimezone !== undefined || data.branding !== undefined,
    {
      message: 'At least one field must be provided for update',
    },
  );

export type CompanyBrandingDto = z.infer<typeof companyBrandingSchema>;
export type SwitchWorkspaceInput = z.infer<typeof switchWorkspaceSchema>;
export type UpdateCurrentCompanyInput = z.infer<typeof updateCurrentCompanySchema>;

export interface CompanyProfileData {
  id: string;
  name: string;
  slug: string;
  status: string;
  defaultTimezone: string;
  branding: CompanyBrandingDto | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface CompanyNotificationDto {
  id: string;
  type: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}
