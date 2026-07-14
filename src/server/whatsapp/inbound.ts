import { and, count, eq, sql } from "drizzle-orm";

import { countryOf } from "~/lib/phone";
import { orderedParams } from "~/lib/template";
import { isWindowOpen, windowExpiryFromNow } from "~/lib/window";
import { db } from "~/server/db";
import {
  autoReplyRules,
  campaignRecipients,
  campaigns,
  contacts,
  messages,
  templates,
  wabaConnections,
} from "~/server/db/schema";
import { clientFor, getPrimaryConnection } from "./connection";
import { WhatsAppClient } from "./provider";

/** Resolve which user a WABA phone_number_id belongs to. */
async function userIdForPhoneNumberId(
  phoneNumberId: string,
): Promise<string | null> {
  const [conn] = await db
    .select({ userId: wabaConnections.userId })
    .from(wabaConnections)
    .where(eq(wabaConnections.phoneNumberId, phoneNumberId))
    .limit(1);
  return conn?.userId ?? null;
}

/** Find or create a contact for an inbound sender. */
async function upsertContact(userId: string, fromPhone: string) {
  const e164 = fromPhone.startsWith("+") ? fromPhone : `+${fromPhone}`;
  const [existing] = await db
    .select()
    .from(contacts)
    .where(and(eq(contacts.userId, userId), eq(contacts.phoneE164, e164)))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(contacts)
    .values({
      userId,
      phoneE164: e164,
      countryCode: countryOf(e164),
      source: "inbound",
      consentStatus: "opted_in",
    })
    .returning();
  return created!;
}

/**
 * Process an inbound text message: open the 24h window, log it, handle STOP
 * opt-outs, and fire an auto-reply if a rule matches.
 */
export async function processInboundMessage(params: {
  phoneNumberId: string;
  fromPhone: string;
  text: string;
  waMessageId: string;
}) {
  const userId = await userIdForPhoneNumberId(params.phoneNumberId);
  if (!userId) return;

  const contact = await upsertContact(userId, params.fromPhone);
  const now = new Date();

  // Opt-out handling.
  const normalized = params.text.trim().toLowerCase();
  const isStop = ["stop", "unsubscribe", "cancel"].includes(normalized);

  await db
    .update(contacts)
    .set({
      lastInboundAt: now,
      windowExpiresAt: windowExpiryFromNow(now),
      ...(isStop ? { consentStatus: "opted_out", optedOutAt: now } : {}),
    })
    .where(eq(contacts.id, contact.id));

  await db.insert(messages).values({
    userId,
    contactId: contact.id,
    direction: "in",
    waMessageId: params.waMessageId,
    type: "text",
    body: params.text,
    status: "received",
  });

  if (isStop) return; // never auto-reply to an opt-out
  await runAutoReply(userId, contact.id, params.text);
}

/** Pick and send a matching auto-reply, if any. */
async function runAutoReply(
  userId: string,
  contactId: string,
  text: string,
): Promise<void> {
  const [contact] = await db
    .select()
    .from(contacts)
    .where(eq(contacts.id, contactId));
  if (!contact) return;

  const rules = await db
    .select()
    .from(autoReplyRules)
    .where(
      and(
        eq(autoReplyRules.userId, userId),
        eq(autoReplyRules.isActive, true),
      ),
    );
  if (rules.length === 0) return;

  const lower = text.toLowerCase();
  const byPriority = [...rules].sort((a, b) => b.priority - a.priority);

  const keywordMatch = byPriority.find(
    (r) =>
      r.trigger === "keyword" &&
      (r.matchValue ?? "")
        .split(",")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
        .some((k) => lower.includes(k)),
  );
  const rule = keywordMatch ?? byPriority.find((r) => r.trigger === "default");
  if (!rule) return;

  const windowOpen = isWindowOpen(contact.windowExpiresAt);
  if (rule.requiresWindow && !windowOpen) return;

  const conn = await getPrimaryConnection(userId);
  const client =
    conn != null
      ? clientFor(conn)
      : new WhatsAppClient({
          phoneNumberId: "demo",
          accessToken: "demo",
          simulate: true,
        });

  if (rule.responseType === "text" && rule.responseText) {
    const result = await client.sendText({
      to: contact.phoneE164,
      body: rule.responseText,
    });
    await db.insert(messages).values({
      userId,
      contactId,
      direction: "out",
      waMessageId: result.waMessageId,
      type: "text",
      body: rule.responseText,
      status: "sent",
      isAutomated: true,
    });
  } else if (rule.responseType === "template" && rule.responseTemplateId) {
    const [template] = await db
      .select()
      .from(templates)
      .where(eq(templates.id, rule.responseTemplateId));
    if (!template || template.status !== "approved") return;
    const result = await client.sendTemplate({
      to: contact.phoneE164,
      templateName: template.name,
      language: template.language,
      bodyParams: orderedParams({}, template.variableCount),
    });
    await db.insert(messages).values({
      userId,
      contactId,
      direction: "out",
      waMessageId: result.waMessageId,
      type: "template",
      templateId: template.id,
      body: template.components.body,
      status: "sent",
      isAutomated: true,
    });
  }
}

/** Apply a delivery/read/failed status update keyed by WhatsApp message id. */
export async function processStatusUpdate(params: {
  waMessageId: string;
  status: "sent" | "delivered" | "read" | "failed";
}) {
  const now = new Date();
  await db
    .update(messages)
    .set({ status: params.status })
    .where(eq(messages.waMessageId, params.waMessageId));

  const [recip] = await db
    .update(campaignRecipients)
    .set({
      status: params.status,
      ...(params.status === "delivered" ? { deliveredAt: now } : {}),
      ...(params.status === "read" ? { readAt: now } : {}),
    })
    .where(eq(campaignRecipients.waMessageId, params.waMessageId))
    .returning({ campaignId: campaignRecipients.campaignId });

  if (recip) await recomputeCampaignCounts(recip.campaignId);
}

/** Recompute a campaign's aggregate counters from its recipients. */
export async function recomputeCampaignCounts(campaignId: string) {
  const rows = await db
    .select({ status: campaignRecipients.status, c: count() })
    .from(campaignRecipients)
    .where(eq(campaignRecipients.campaignId, campaignId))
    .groupBy(campaignRecipients.status);

  const by: Record<string, number> = {};
  for (const r of rows) by[r.status] = r.c;

  const [costRow] = await db
    .select({
      total: sql<string>`coalesce(sum(${campaignRecipients.cost}), 0)`,
    })
    .from(campaignRecipients)
    .where(eq(campaignRecipients.campaignId, campaignId));

  const sent =
    (by.sent ?? 0) + (by.delivered ?? 0) + (by.read ?? 0);
  const remaining = by.queued ?? 0;

  await db
    .update(campaigns)
    .set({
      sentCount: sent,
      deliveredCount: (by.delivered ?? 0) + (by.read ?? 0),
      readCount: by.read ?? 0,
      failedCount: by.failed ?? 0,
      actualCost: Number(costRow?.total ?? 0).toFixed(4),
      status: remaining === 0 ? "completed" : "sending",
    })
    .where(eq(campaigns.id, campaignId));
}
