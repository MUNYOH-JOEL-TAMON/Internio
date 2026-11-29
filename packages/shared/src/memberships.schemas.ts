import { z } from 'zod';

export const inviteCompanyUserSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  roleIds: z.array(z.string().uuid()).min(1, 'At least one role must be assigned'),
  branchIds: z.array(z.string().uuid()).optional(),
});

export const updateMembershipStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
});

export type InviteCompanyUserInput = z.infer<typeof inviteCompanyUserSchema>;
export type UpdateMembershipStatusInput = z.infer<typeof updateMembershipStatusSchema>;

export interface CompanyMemberSummaryDto {
  membershipId: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  accountStatus: string;
  membershipStatus: string;
  isOwner: boolean;
  joinedAt: string | null;
  roles: Array<{
    id: string;
    code: string;
    name: string;
    scopeType: string;
  }>;
  branchIds: string[];
}
