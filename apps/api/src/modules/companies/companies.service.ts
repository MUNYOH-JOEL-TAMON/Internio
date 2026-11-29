import { Prisma } from '@prisma/client';
import {
  ERROR_CODES,
  type CompanyBrandingDto,
  type CompanyNotificationDto,
  type CompanyProfileData,
  type UpdateCurrentCompanyInput,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { recordAuditLog } from '../audit/audit.service.js';
import {
  findCompanyById,
  listCompanyNotifications,
  markCompanyNotificationRead,
  updateCompanyById,
} from './companies.repository.js';

function mapCompanyProfile(company: {
  id: string;
  name: string;
  slug: string;
  status: string;
  defaultTimezone: string;
  branding: Prisma.JsonValue;
  verifiedAt: Date | null;
  createdAt: Date;
}): CompanyProfileData {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    status: company.status,
    defaultTimezone: company.defaultTimezone,
    branding: (company.branding as CompanyBrandingDto | null) ?? null,
    verifiedAt: company.verifiedAt ? company.verifiedAt.toISOString() : null,
    createdAt: company.createdAt.toISOString(),
  };
}

export async function getCurrentCompany(companyId: string): Promise<CompanyProfileData> {
  const company = await findCompanyById(companyId);
  if (!company) {
    throw new AppError('Company not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }
  return mapCompanyProfile(company);
}

export async function updateCurrentCompany(
  companyId: string,
  input: UpdateCurrentCompanyInput,
  actorUserId?: string,
): Promise<CompanyProfileData> {
  const existing = await findCompanyById(companyId);
  const mergedBranding =
    input.branding !== undefined
      ? {
          ...((existing?.branding as Record<string, unknown> | null) ?? {}),
          ...input.branding,
        }
      : undefined;

  const updated = await updateCompanyById(companyId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.defaultTimezone !== undefined ? { defaultTimezone: input.defaultTimezone } : {}),
    ...(mergedBranding !== undefined
      ? { branding: mergedBranding as Prisma.InputJsonValue }
      : {}),
  });

  await recordAuditLog({
    actorUserId: actorUserId ?? null,
    companyId,
    action: 'company.updated',
    resourceType: 'company',
    resourceId: companyId,
    beforeState: existing
      ? { name: existing.name, defaultTimezone: existing.defaultTimezone }
      : undefined,
    afterState: { name: updated.name, defaultTimezone: updated.defaultTimezone },
  });

  return mapCompanyProfile(updated);
}

export async function getCompanyNotifications(
  companyId: string,
  userId: string,
): Promise<CompanyNotificationDto[]> {
  const rows = await listCompanyNotifications(companyId, userId);
  return rows.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  }));
}

export async function markNotificationAsRead(
  companyId: string,
  userId: string,
  notificationId: string,
): Promise<void> {
  await markCompanyNotificationRead(companyId, userId, notificationId);
}
