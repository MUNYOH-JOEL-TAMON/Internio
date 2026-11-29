import {
  BackgroundJobStatus,
  EmailOutboxStatus,
  InternshipStatus,
  MembershipStatus,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import {
  ERROR_CODES,
  getLocalDateString,
  type BackgroundJobSummaryDto,
} from '@internio/shared';
import { AppError } from '../../common/AppError.js';
import { prisma } from '../../lib/prisma.js';
import { retryEmailOutboxItem } from '../../services/email/email.service.js';
import { dispatchNotification } from '../notifications/notifications.service.js';

export type JobHandler = (payload: Record<string, unknown>, companyId: string | null) => Promise<void>;

const customHandlers = new Map<string, JobHandler>();

export function registerJobHandler(jobType: string, handler: JobHandler): void {
  customHandlers.set(jobType, handler);
}

export async function enqueueJob(params: {
  jobType: string;
  payload?: Record<string, unknown>;
  companyId?: string | null;
  idempotencyKey?: string;
  maxAttempts?: number;
  nextRunAt?: Date;
}): Promise<{ id: string; deduplicated: boolean }> {
  if (params.idempotencyKey) {
    const existing = await prisma.backgroundJob.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
      select: { id: true },
    });
    if (existing) {
      return { id: existing.id, deduplicated: true };
    }
  }

  const created = await prisma.backgroundJob.create({
    data: {
      jobType: params.jobType,
      companyId: params.companyId ?? null,
      idempotencyKey: params.idempotencyKey ?? null,
      payload: (params.payload ?? {}) as Prisma.InputJsonValue,
      status: BackgroundJobStatus.PENDING,
      maxAttempts: params.maxAttempts ?? 3,
      nextRunAt: params.nextRunAt ?? new Date(),
    },
    select: { id: true },
  });

  return { id: created.id, deduplicated: false };
}

async function handleInternshipExpiryReminders(asOf: Date): Promise<number> {
  const windowEnd = new Date(asOf.getTime() + 14 * 24 * 60 * 60 * 1000);
  const expiring = await prisma.internship.findMany({
    where: {
      status: { in: [InternshipStatus.ACTIVE, InternshipStatus.EXTENDED] },
      expectedEndDate: { gte: asOf, lte: windowEnd },
    },
    include: {
      intern: { select: { internCode: true, companyMembershipId: true } },
    },
  });

  let sentCount = 0;

  for (const internship of expiring) {
    const company = await prisma.company.findUnique({
      where: { id: internship.companyId },
      select: { id: true, name: true, defaultTimezone: true },
    });
    if (!company) continue;

    const todayStr = getLocalDateString(asOf, company.defaultTimezone);
    const jobKey = `notif:internship-expiry:${internship.id}:${todayStr}`;
    const alreadyLogged = await prisma.backgroundJob.findUnique({
      where: { idempotencyKey: jobKey },
      select: { id: true },
    });
    if (alreadyLogged) continue;

    const admins = await prisma.companyMembership.findMany({
      where: {
        companyId: company.id,
        status: MembershipStatus.ACTIVE,
        OR: [
          { isOwner: true },
          ...(internship.supervisorMembershipId
            ? [{ id: internship.supervisorMembershipId }]
            : []),
        ],
      },
      include: { user: { select: { id: true, email: true, firstName: true } } },
    });

    const expectedEndStr = internship.expectedEndDate.toISOString().slice(0, 10);
    for (const admin of admins) {
      await dispatchNotification({
        companyId: company.id,
        userId: admin.user.id,
        type: 'INTERNSHIP_EXPIRY_REMINDER',
        category: 'REMINDERS',
        title: `Internship ending soon: ${internship.intern.internCode}`,
        message: `${internship.intern.internCode} (${internship.title}) finishes on ${expectedEndStr}.`,
        email: {
          toEmail: admin.user.email,
          template: 'internshipReminder',
          data: {
            firstName: admin.user.firstName,
            companyName: company.name,
            internCode: internship.intern.internCode,
            expectedEndDate: expectedEndStr,
          },
        },
      });
      sentCount += 1;
    }

    await prisma.backgroundJob.create({
      data: {
        jobType: 'INTERNSHIP_EXPIRY_MARKER',
        companyId: company.id,
        idempotencyKey: jobKey,
        status: BackgroundJobStatus.COMPLETED,
        attempts: 1,
        completedAt: asOf,
      },
    });
  }

  return sentCount;
}

async function handleTrialAndSubscriptionReminders(asOf: Date): Promise<number> {
  const windowEnd = new Date(asOf.getTime() + 3 * 24 * 60 * 60 * 1000);
  const subs = await prisma.companySubscription.findMany({
    where: {
      OR: [
        {
          status: SubscriptionStatus.TRIALING,
          trialEndsAt: { gte: asOf, lte: windowEnd },
        },
        {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodEnd: { gte: asOf, lte: windowEnd },
        },
      ],
    },
    include: {
      company: { select: { id: true, name: true, defaultTimezone: true } },
      product: { select: { name: true } },
    },
  });

  let sentCount = 0;

  for (const sub of subs) {
    const todayStr = getLocalDateString(asOf, sub.company.defaultTimezone);
    const key = `notif:sub-expiry:${sub.id}:${sub.status}:${todayStr}`;
    const already = await prisma.backgroundJob.findUnique({
      where: { idempotencyKey: key },
      select: { id: true },
    });
    if (already) continue;

    const owners = await prisma.companyMembership.findMany({
      where: { companyId: sub.companyId, status: MembershipStatus.ACTIVE, isOwner: true },
      include: { user: { select: { id: true, email: true, firstName: true } } },
    });

    const isTrial = sub.status === SubscriptionStatus.TRIALING;
    const dueDate = (isTrial ? sub.trialEndsAt : sub.currentPeriodEnd)?.toISOString().slice(0, 10) ?? todayStr;

    for (const owner of owners) {
      await dispatchNotification({
        companyId: sub.companyId,
        userId: owner.user.id,
        type: isTrial ? 'TRIAL_EXPIRY_REMINDER' : 'SUBSCRIPTION_REMINDER',
        category: 'BILLING',
        title: `${sub.product.name} ${isTrial ? 'trial' : 'subscription'} ending ${dueDate}`,
        message: `${sub.company.name} ${sub.product.name} ${isTrial ? 'trial expires' : 'period ends'} on ${dueDate}.`,
        email: isTrial
          ? {
              toEmail: owner.user.email,
              template: 'trialExpiryReminder',
              data: {
                firstName: owner.user.firstName,
                companyName: sub.company.name,
                productName: sub.product.name,
                trialEndsAt: dueDate,
              },
            }
          : {
              toEmail: owner.user.email,
              template: 'subscriptionReminder',
              data: {
                firstName: owner.user.firstName,
                companyName: sub.company.name,
                productName: sub.product.name,
                periodEnd: dueDate,
              },
            },
      });
      sentCount += 1;
    }

    await prisma.backgroundJob.create({
      data: {
        jobType: 'SUBSCRIPTION_REMINDER_MARKER',
        companyId: sub.companyId,
        idempotencyKey: key,
        status: BackgroundJobStatus.COMPLETED,
        attempts: 1,
        completedAt: asOf,
      },
    });
  }

  return sentCount;
}

async function executeJob(
  jobType: string,
  payload: Record<string, unknown>,
  companyId: string | null,
  asOf: Date,
): Promise<void> {
  const custom = customHandlers.get(jobType);
  if (custom) {
    await custom(payload, companyId);
    return;
  }

  if (jobType === 'EMAIL_RETRY') {
    const outboxId = typeof payload.outboxId === 'string' ? payload.outboxId : null;
    if (outboxId) {
      const ok = await retryEmailOutboxItem(outboxId);
      if (!ok) {
        throw new Error(`Email retry failed for outbox ${outboxId}`);
      }
      return;
    }

    const failedEmails = await prisma.emailOutbox.findMany({
      where: {
        status: { in: [EmailOutboxStatus.FAILED, EmailOutboxStatus.PENDING] },
        OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: asOf } }],
      },
      take: 25,
    });
    for (const item of failedEmails) {
      const ok = await retryEmailOutboxItem(item.id);
      if (!ok) {
        throw new Error(`Email retry failed for outbox ${item.id}`);
      }
    }
    return;
  }

  if (jobType === 'INTERNSHIP_EXPIRY_REMINDER') {
    await handleInternshipExpiryReminders(asOf);
    return;
  }

  if (jobType === 'TRIAL_SUBSCRIPTION_REMINDER') {
    await handleTrialAndSubscriptionReminders(asOf);
    return;
  }

  throw new Error(`Unsupported background job type: ${jobType}`);
}

export async function processDueJobs(
  limit = 25,
  asOf = new Date(),
): Promise<{ processed: number; completed: number; failed: number; deadLettered: number }> {
  const dueJobs = await prisma.backgroundJob.findMany({
    where: {
      status: { in: [BackgroundJobStatus.PENDING, BackgroundJobStatus.FAILED] },
      nextRunAt: { lte: asOf },
    },
    orderBy: [{ nextRunAt: 'asc' }, { createdAt: 'asc' }],
    take: limit,
  });

  let completed = 0;
  let failed = 0;
  let deadLettered = 0;

  for (const job of dueJobs) {
    const nextAttempt = job.attempts + 1;
    await prisma.backgroundJob.update({
      where: { id: job.id },
      data: { status: BackgroundJobStatus.PROCESSING, attempts: nextAttempt },
    });

    try {
      const payload =
        job.payload && typeof job.payload === 'object' && !Array.isArray(job.payload)
          ? (job.payload as Record<string, unknown>)
          : {};
      await executeJob(job.jobType, payload, job.companyId, asOf);
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: BackgroundJobStatus.COMPLETED,
          lastError: null,
          completedAt: asOf,
        },
      });
      completed += 1;
    } catch (error) {
      const exhausted = nextAttempt >= job.maxAttempts;
      const backoffMs = Math.pow(2, nextAttempt) * 60 * 1000;
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: exhausted ? BackgroundJobStatus.DEAD_LETTER : BackgroundJobStatus.FAILED,
          lastError: error instanceof Error ? error.message : 'Background job execution failed',
          nextRunAt: exhausted ? job.nextRunAt : new Date(asOf.getTime() + backoffMs),
        },
      });
      if (exhausted) {
        deadLettered += 1;
      } else {
        failed += 1;
      }
    }
  }

  return { processed: dueJobs.length, completed, failed, deadLettered };
}

export async function listJobs(companyId?: string): Promise<BackgroundJobSummaryDto[]> {
  const jobs = await prisma.backgroundJob.findMany({
    where: companyId ? { companyId } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return jobs.map((j) => ({
    id: j.id,
    jobType: j.jobType,
    companyId: j.companyId,
    status: j.status,
    attempts: j.attempts,
    maxAttempts: j.maxAttempts,
    nextRunAt: j.nextRunAt.toISOString(),
    lastError: j.lastError,
    completedAt: j.completedAt ? j.completedAt.toISOString() : null,
    createdAt: j.createdAt.toISOString(),
  }));
}

export async function retryJob(jobId: string): Promise<BackgroundJobSummaryDto> {
  const job = await prisma.backgroundJob.findUnique({ where: { id: jobId } });
  if (!job) {
    throw new AppError('Background job not found', 404, ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  const updated = await prisma.backgroundJob.update({
    where: { id: job.id },
    data: {
      status: BackgroundJobStatus.PENDING,
      attempts: 0,
      lastError: null,
      nextRunAt: new Date(),
    },
  });

  return {
    id: updated.id,
    jobType: updated.jobType,
    companyId: updated.companyId,
    status: updated.status,
    attempts: updated.attempts,
    maxAttempts: updated.maxAttempts,
    nextRunAt: updated.nextRunAt.toISOString(),
    lastError: updated.lastError,
    completedAt: updated.completedAt ? updated.completedAt.toISOString() : null,
    createdAt: updated.createdAt.toISOString(),
  };
}
