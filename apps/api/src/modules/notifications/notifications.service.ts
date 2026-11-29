import { Prisma } from '@prisma/client';
import {
  ERROR_CODES,
  type NotificationCenterDto,
  type NotificationItemDto,
  type NotificationPreferenceDto,
  type UpdateNotificationPreferencesInput,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { prisma } from '../../lib/prisma.js';
import {
  queueAndDeliverEmail,
  type EmailTemplateData,
} from '../../services/email/email.service.js';

export async function getNotificationPreferences(
  companyId: string,
  userId: string,
): Promise<NotificationPreferenceDto> {
  const pref = await prisma.notificationPreference.findUnique({
    where: { userId_companyId: { userId, companyId } },
  });

  if (!pref) {
    return {
      inAppEnabled: true,
      emailEnabled: true,
      mutedCategories: [],
    };
  }

  return {
    inAppEnabled: pref.inAppEnabled,
    emailEnabled: pref.emailEnabled,
    mutedCategories: Array.isArray(pref.mutedCategories)
      ? (pref.mutedCategories as string[])
      : [],
  };
}

export async function updateNotificationPreferences(
  companyId: string,
  userId: string,
  input: UpdateNotificationPreferencesInput,
): Promise<NotificationPreferenceDto> {
  const existing = await getNotificationPreferences(companyId, userId);

  const nextInApp = input.inAppEnabled ?? existing.inAppEnabled;
  const nextEmail = input.emailEnabled ?? existing.emailEnabled;
  const nextMuted = input.mutedCategories ?? existing.mutedCategories;

  const saved = await prisma.notificationPreference.upsert({
    where: { userId_companyId: { userId, companyId } },
    update: {
      inAppEnabled: nextInApp,
      emailEnabled: nextEmail,
      mutedCategories: nextMuted as unknown as Prisma.InputJsonValue,
    },
    create: {
      userId,
      companyId,
      inAppEnabled: nextInApp,
      emailEnabled: nextEmail,
      mutedCategories: nextMuted as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    inAppEnabled: saved.inAppEnabled,
    emailEnabled: saved.emailEnabled,
    mutedCategories: Array.isArray(saved.mutedCategories)
      ? (saved.mutedCategories as string[])
      : [],
  };
}

export async function dispatchNotification<K extends keyof EmailTemplateData>(params: {
  companyId: string;
  userId: string;
  type: string;
  category?: string;
  title: string;
  message: string;
  email?: {
    toEmail: string;
    template: K;
    data: EmailTemplateData[K];
  };
}): Promise<{ inAppSent: boolean; emailSent: boolean }> {
  const pref = await getNotificationPreferences(params.companyId, params.userId);
  const category = params.category ?? params.type;
  const isMuted = pref.mutedCategories.includes(category) || pref.mutedCategories.includes(params.type);

  if (isMuted) {
    return { inAppSent: false, emailSent: false };
  }

  let inAppSent = false;
  let emailSent = false;

  if (pref.inAppEnabled) {
    await prisma.notification.create({
      data: {
        companyId: params.companyId,
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
      },
    });
    inAppSent = true;
  }

  if (pref.emailEnabled && params.email) {
    await queueAndDeliverEmail(params.email.toEmail, params.email.template, params.email.data);
    emailSent = true;
  }

  return { inAppSent, emailSent };
}

export async function listUserNotifications(
  companyId: string,
  userId: string,
): Promise<NotificationCenterDto> {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: {
        companyId,
        OR: [{ userId }, { userId: null }],
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.notification.count({
      where: {
        companyId,
        OR: [{ userId }, { userId: null }],
        readAt: null,
      },
    }),
  ]);

  return {
    unreadCount,
    items: items.map(
      (n): NotificationItemDto => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      }),
    ),
  };
}

export async function markNotificationRead(
  companyId: string,
  userId: string,
  notificationId: string,
): Promise<NotificationItemDto> {
  const existing = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      companyId,
      OR: [{ userId }, { userId: null }],
    },
  });

  if (!existing) {
    throw new AppError('Notification not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const updated = existing.readAt
    ? existing
    : await prisma.notification.update({
        where: { id: existing.id },
        data: { readAt: new Date() },
      });

  return {
    id: updated.id,
    type: updated.type,
    title: updated.title,
    message: updated.message,
    readAt: updated.readAt ? updated.readAt.toISOString() : null,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function markAllNotificationsRead(companyId: string, userId: string): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: {
      companyId,
      OR: [{ userId }, { userId: null }],
      readAt: null,
    },
    data: { readAt: new Date() },
  });
  return result.count;
}
