import { EmailOutboxStatus, Prisma } from '@prisma/client';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { ConsoleEmailProvider } from './console-email.provider.js';
import type { EmailMessage, IEmailProvider } from './email.types.js';
import { ResendEmailProvider } from './resend-email.provider.js';

function createEmailProvider(): IEmailProvider {
  if (env.EMAIL_PROVIDER === 'resend' && env.RESEND_API_KEY) {
    return new ResendEmailProvider(env.RESEND_API_KEY, env.EMAIL_FROM);
  }
  return new ConsoleEmailProvider();
}

export const emailProvider: IEmailProvider = createEmailProvider();

export interface EmailTemplateData {
  verification: { firstName: string; companyName: string; verifyUrl: string; expiresHours: number };
  passwordReset: { firstName: string; resetUrl: string; expiresMinutes: number };
  invitation: {
    firstName: string;
    companyName: string;
    activateUrl: string;
    internLoginId?: string;
    expiresHours: number;
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderEmailTemplate<K extends keyof EmailTemplateData>(
  template: K,
  data: EmailTemplateData[K],
): { subject: string; html: string; text: string } {
  if (template === 'verification') {
    const d = data as EmailTemplateData['verification'];
    const subject = `Verify your Internio company account — ${d.companyName}`;
    const text = `Hello ${d.firstName},\n\nPlease verify your email to activate ${d.companyName} on Internio:\n${d.verifyUrl}\n\nThis single-use link expires in ${d.expiresHours} hours.`;
    const html = `<p>Hello ${escapeHtml(d.firstName)},</p><p>Please verify your email to activate <strong>${escapeHtml(d.companyName)}</strong> on Internio:</p><p><a href="${escapeHtml(d.verifyUrl)}">Verify Company Email</a></p><p>This single-use link expires in ${d.expiresHours} hours.</p>`;
    return { subject, html, text };
  }

  if (template === 'passwordReset') {
    const d = data as EmailTemplateData['passwordReset'];
    const subject = 'Reset your Internio password';
    const text = `Hello ${d.firstName},\n\nUse this single-use link to reset your Internio password:\n${d.resetUrl}\n\nThis link expires in ${d.expiresMinutes} minutes.`;
    const html = `<p>Hello ${escapeHtml(d.firstName)},</p><p>Use this single-use link to reset your Internio password:</p><p><a href="${escapeHtml(d.resetUrl)}">Reset Password</a></p><p>This link expires in ${d.expiresMinutes} minutes.</p>`;
    return { subject, html, text };
  }

  const d = data as EmailTemplateData['invitation'];
  const subject = `You're invited to join ${d.companyName} on Internio`;
  const idNote = d.internLoginId ? `\nYour Intern ID: ${d.internLoginId}` : '';
  const text = `Hello ${d.firstName},\n\nYou have been invited to ${d.companyName} on Internio.${idNote}\nActivate your account and set your password:\n${d.activateUrl}\n\nThis single-use link expires in ${d.expiresHours} hours.`;
  const html = `<p>Hello ${escapeHtml(d.firstName)},</p><p>You have been invited to <strong>${escapeHtml(d.companyName)}</strong> on Internio.</p>${d.internLoginId ? `<p>Your Intern ID: <strong>${escapeHtml(d.internLoginId)}</strong></p>` : ''}<p><a href="${escapeHtml(d.activateUrl)}">Activate Account</a></p><p>This single-use link expires in ${d.expiresHours} hours.</p>`;
  return { subject, html, text };
}

export async function queueAndDeliverEmail<K extends keyof EmailTemplateData>(
  toEmail: string,
  template: K,
  data: EmailTemplateData[K],
): Promise<void> {
  const rendered = renderEmailTemplate(template, data);

  const outbox = await prisma.emailOutbox.create({
    data: {
      toEmail,
      template,
      subject: rendered.subject,
      payload: data as unknown as Prisma.InputJsonValue,
      status: EmailOutboxStatus.PENDING,
    },
  });

  const message: EmailMessage = {
    to: toEmail,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  };

  try {
    await emailProvider.send(message);
    await prisma.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: EmailOutboxStatus.SENT,
        attempts: { increment: 1 },
        sentAt: new Date(),
      },
    });
  } catch (error) {
    await prisma.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: EmailOutboxStatus.FAILED,
        attempts: { increment: 1 },
        lastError: error instanceof Error ? error.message : 'Unknown email delivery error',
        nextRetryAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });
  }
}
