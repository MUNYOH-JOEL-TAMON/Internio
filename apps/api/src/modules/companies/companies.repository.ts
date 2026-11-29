import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

export async function findCompanyById(companyId: string) {
  return prisma.company.findUnique({
    where: { id: companyId },
  });
}

export async function updateCompanyById(
  companyId: string,
  data: {
    name?: string;
    defaultTimezone?: string;
    branding?: Prisma.InputJsonValue;
  },
) {
  return prisma.company.update({
    where: { id: companyId },
    data,
  });
}

export async function listCompanyNotifications(companyId: string, userId: string) {
  return prisma.notification.findMany({
    where: {
      companyId,
      targetPlatformAdmin: false,
      OR: [{ userId: null }, { userId }],
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
}

export async function markCompanyNotificationRead(
  companyId: string,
  userId: string,
  notificationId: string,
) {
  return prisma.notification.updateMany({
    where: {
      id: notificationId,
      companyId,
      targetPlatformAdmin: false,
      OR: [{ userId: null }, { userId }],
    },
    data: { readAt: new Date() },
  });
}
