import { CompanyStatus, MembershipStatus, Prisma, VerificationTokenType } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

export function slugifyCompanyName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'company'
  );
}

export async function generateUniqueCompanySlug(
  tx: Prisma.TransactionClient,
  companyName: string,
): Promise<string> {
  const baseSlug = slugifyCompanyName(companyName);
  const existing = await tx.company.findUnique({ where: { slug: baseSlug } });
  if (!existing) return baseSlug;

  for (let i = 2; i < 100; i += 1) {
    const candidate = `${baseSlug}-${i}`;
    const conflict = await tx.company.findUnique({ where: { slug: candidate } });
    if (!conflict) return candidate;
  }

  return `${baseSlug}-${Date.now().toString(36)}`;
}

export async function findUserByIdentifier(identifier: string) {
  const normalized = identifier.trim();
  const emailCandidate = normalized.toLowerCase();

  return prisma.user.findFirst({
    where: {
      OR: [{ email: emailCandidate }, { internLoginId: normalized }],
    },
    include: {
      memberships: {
        include: {
          company: true,
        },
      },
    },
  });
}

export async function findActiveMembershipsForUser(userId: string) {
  return prisma.companyMembership.findMany({
    where: {
      userId,
      status: MembershipStatus.ACTIVE,
      company: {
        status: CompanyStatus.ACTIVE,
      },
    },
    include: {
      company: true,
    },
    orderBy: { createdAt: 'asc' },
  });
}

export async function findVerificationTokenByHash(tokenHash: string, type: VerificationTokenType) {
  return prisma.verificationToken.findFirst({
    where: {
      tokenHash,
      type,
    },
    include: {
      user: true,
      company: true,
    },
  });
}
