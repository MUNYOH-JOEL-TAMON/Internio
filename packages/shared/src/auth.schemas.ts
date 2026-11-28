import { z } from 'zod';

export function isValidIanaTimezone(value: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const passwordPolicySchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const registerCompanySchema = z.object({
  companyName: z.string().trim().min(2, 'Company name is required').max(120),
  defaultTimezone: z
    .string()
    .trim()
    .default('Africa/Douala')
    .refine(isValidIanaTimezone, 'Invalid IANA timezone identifier'),
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: passwordPolicySchema,
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'Verification token is required'),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or Intern ID is required'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Reset token is required'),
  newPassword: passwordPolicySchema,
});

export const activateAccountSchema = z.object({
  token: z.string().trim().min(16, 'Activation token is required'),
  password: passwordPolicySchema,
});

export type RegisterCompanyInput = z.infer<typeof registerCompanySchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ActivateAccountInput = z.infer<typeof activateAccountSchema>;

export interface AuthUserSummary {
  id: string;
  email: string;
  internLoginId: string | null;
  firstName: string;
  lastName: string;
  isPlatformAdmin: boolean;
  emailVerifiedAt: string | null;
}

export interface WorkspaceMembershipSummary {
  membershipId: string;
  companyId: string;
  companyName: string;
  companySlug: string;
  companyStatus: string;
  defaultTimezone: string;
  membershipStatus: string;
  isOwner: boolean;
}

export interface AuthSessionData {
  accessToken: string;
  user: AuthUserSummary;
  memberships: WorkspaceMembershipSummary[];
  activeCompanyId: string | null;
}

export interface RegisterCompanyResponseData {
  companyId: string;
  companySlug: string;
  email: string;
  verificationRequired: boolean;
}

export interface VerifyEmailResponseData {
  companyId: string;
  companyName: string;
  companyStatus: string;
  trialDaysConfigured: number;
  verifiedAt: string;
}
