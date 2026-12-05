import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { renderTemplate, type TemplateVariables } from "@/lib/email/render";
import { env } from "@/lib/env";

type DbClient = typeof db | Prisma.TransactionClient;

export interface QueuedEmail {
  templateKey: string;
  toEmail: string;
  toName?: string | null;
  variables: TemplateVariables;
}

/**
 * Queues an email in email_outbox. Pass the transaction client so the email
 * exists if and only if the business change committed.
 */
export async function enqueueEmail(email: QueuedEmail, client: DbClient = db): Promise<string> {
  const row = await client.emailOutbox.create({
    data: {
      templateKey: email.templateKey,
      toEmail: email.toEmail,
      toName: email.toName ?? null,
      payload: email.variables as Prisma.InputJsonValue,
    },
    select: { id: true },
  });
  return row.id;
}

let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) return transporter;
  transporter = env.SMTP_HOST
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
      })
    : null;
  return transporter;
}

const RETRY_DELAYS_MINUTES = [1, 5, 30, 120, 720];

/**
 * Delivers one queued email. Claims the row first (PENDING -> SENDING) so two
 * processes never send the same email. Failures are rescheduled with backoff;
 * the background worker (Phase 9) picks up anything left PENDING.
 */
export async function deliverEmail(outboxId: string): Promise<"sent" | "skipped" | "failed"> {
  const claimed = await db.emailOutbox.updateMany({
    where: { id: outboxId, status: "PENDING", scheduledAt: { lte: new Date() } },
    data: { status: "SENDING", lockedAt: new Date(), attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return "skipped";

  const email = await db.emailOutbox.findUniqueOrThrow({ where: { id: outboxId } });
  try {
    const template = await db.emailTemplate.findUnique({ where: { key: email.templateKey } });
    if (!template || !template.isActive) throw new Error(`Email template "${email.templateKey}" is missing or inactive`);

    const variables = { appUrl: env.APP_URL, ...(email.payload as TemplateVariables) };
    const message = {
      from: env.EMAIL_FROM,
      to: email.toName ? { name: email.toName, address: email.toEmail } : email.toEmail,
      subject: renderTemplate(template.subject, variables, "text"),
      html: renderTemplate(template.htmlBody, variables, "html"),
      text: template.textBody ? renderTemplate(template.textBody, variables, "text") : undefined,
    };

    const transport = getTransporter();
    if (transport) {
      await transport.sendMail(message);
    } else if (env.NODE_ENV === "production") {
      throw new Error("SMTP is not configured");
    } else {
      // Development without SMTP: print instead of sending.
      console.info(`\n[email:dev] to=${email.toEmail} subject="${message.subject}"\n${message.text ?? message.html}\n`);
    }

    await db.emailOutbox.update({
      where: { id: outboxId },
      data: { status: "SENT", sentAt: new Date(), lockedAt: null, lastError: null },
    });
    return "sent";
  } catch (error) {
    const lastError = error instanceof Error ? error.message : String(error);
    const exhausted = email.attempts >= email.maxAttempts;
    const delay = RETRY_DELAYS_MINUTES[Math.min(email.attempts - 1, RETRY_DELAYS_MINUTES.length - 1)];
    await db.emailOutbox.update({
      where: { id: outboxId },
      data: {
        status: exhausted ? "FAILED" : "PENDING",
        lockedAt: null,
        lastError: lastError.slice(0, 2000),
        scheduledAt: new Date(Date.now() + delay * 60_000),
      },
    });
    console.error(`[email] delivery failed for ${outboxId}: ${lastError}`);
    return "failed";
  }
}
