import { z } from 'zod';
import { isValidIanaTimezone } from './auth.schemas.js';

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
  })
  .refine((data) => data.name !== undefined || data.defaultTimezone !== undefined, {
    message: 'At least one field must be provided for update',
  });

export type SwitchWorkspaceInput = z.infer<typeof switchWorkspaceSchema>;
export type UpdateCurrentCompanyInput = z.infer<typeof updateCurrentCompanySchema>;

export interface CompanyProfileData {
  id: string;
  name: string;
  slug: string;
  status: string;
  defaultTimezone: string;
  verifiedAt: string | null;
  createdAt: string;
}
