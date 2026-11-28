import {
  ERROR_CODES,
  type CompanyProfileData,
  type UpdateCurrentCompanyInput,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { findCompanyById, updateCompanyById } from './companies.repository.js';

function mapCompanyProfile(company: {
  id: string;
  name: string;
  slug: string;
  status: string;
  defaultTimezone: string;
  verifiedAt: Date | null;
  createdAt: Date;
}): CompanyProfileData {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    status: company.status,
    defaultTimezone: company.defaultTimezone,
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
  isOwner: boolean,
  input: UpdateCurrentCompanyInput,
): Promise<CompanyProfileData> {
  if (!isOwner) {
    throw new AppError(
      'You do not have permission to update company settings',
      403,
      ERROR_CODES.PERMISSION_DENIED,
    );
  }

  const updated = await updateCompanyById(companyId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.defaultTimezone !== undefined ? { defaultTimezone: input.defaultTimezone } : {}),
  });

  return mapCompanyProfile(updated);
}
