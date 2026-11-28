import { prisma } from '../../lib/prisma.js';

export async function findCompanyById(companyId: string) {
  return prisma.company.findUnique({
    where: { id: companyId },
  });
}

export async function updateCompanyById(
  companyId: string,
  data: { name?: string; defaultTimezone?: string },
) {
  return prisma.company.update({
    where: { id: companyId },
    data,
  });
}
