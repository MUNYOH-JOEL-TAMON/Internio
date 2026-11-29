import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'tokenhash',
  'refreshtoken',
  'accesstoken',
  'secret',
]);

function sanitizeState(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeState);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeState(v);
      }
    }
    return out;
  }
  return value;
}

export interface AuditLogInput {
  actorUserId?: string | null;
  companyId?: string | null;
  branchId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
  ipAddress?: string;
  userAgent?: string;
}

export async function recordAuditLog(
  input: AuditLogInput,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const client = tx ?? prisma;
  await client.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      companyId: input.companyId ?? null,
      branchId: input.branchId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      beforeState:
        input.beforeState !== undefined
          ? (sanitizeState(input.beforeState) as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      afterState:
        input.afterState !== undefined
          ? (sanitizeState(input.afterState) as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}
