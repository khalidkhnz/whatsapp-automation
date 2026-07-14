import { and, asc, eq, lte } from "drizzle-orm";

import { orderedParams, renderBody } from "~/lib/template";
import { getRateMap, rateFor } from "~/server/pricing";
import { db } from "~/server/db";
import {
  campaignRecipients,
  campaigns,
  contacts,
  jobs,
  messages,
  templates,
  type TemplateCategory,
} from "~/server/db/schema";
import { clientFor, getPrimaryConnection } from "./connection";
import { WhatsAppClient } from "./provider";
import { recomputeCampaignCounts } from "./inbound";

const MAX_ATTEMPTS = 3;

export interface DrainResult {
  processed: number;
  scanned: number;
}

/**
 * Drain due `send_campaign_recipient` jobs, sending one WhatsApp template each.
 * Pass `userId` to scope to a single user (used by the in-app trigger); omit
 * for the global cron worker. `batch` caps throughput per invocation.
 */
export async function drainJobs(opts: {
  userId?: string;
  batch?: number;
} = {}): Promise<DrainResult> {
  const batch = opts.batch ?? 50;
  const now = new Date();
  const filters = [
    eq(jobs.status, "pending"),
    eq(jobs.type, "send_campaign_recipient"),
    lte(jobs.runAt, now),
  ];
  if (opts.userId) filters.push(eq(jobs.userId, opts.userId));

  const due = await db
    .select()
    .from(jobs)
    .where(and(...filters))
    .orderBy(asc(jobs.runAt))
    .limit(batch);

  const clientCache = new Map<string, WhatsAppClient>();
  const rateCache = new Map<string, Record<string, number>>();
  const touchedCampaigns = new Set<string>();
  let processed = 0;

  for (const job of due) {
    const claimed = await db
      .update(jobs)
      .set({ status: "processing", lockedAt: new Date() })
      .where(and(eq(jobs.id, job.id), eq(jobs.status, "pending")))
      .returning({ id: jobs.id });
    if (claimed.length === 0) continue;

    const recipientId = job.payload.recipientId as string;
    try {
      const [recipient] = await db
        .select()
        .from(campaignRecipients)
        .where(eq(campaignRecipients.id, recipientId));
      if (!recipient || recipient.status !== "queued") {
        await db.update(jobs).set({ status: "done" }).where(eq(jobs.id, job.id));
        continue;
      }

      const [campaign] = await db
        .select()
        .from(campaigns)
        .where(eq(campaigns.id, recipient.campaignId));
      if (!campaign || campaign.status === "canceled") {
        await db
          .update(campaignRecipients)
          .set({ status: "skipped" })
          .where(eq(campaignRecipients.id, recipient.id));
        await db.update(jobs).set({ status: "done" }).where(eq(jobs.id, job.id));
        continue;
      }

      const [template] = await db
        .select()
        .from(templates)
        .where(eq(templates.id, campaign.templateId));
      const [contact] = await db
        .select()
        .from(contacts)
        .where(eq(contacts.id, recipient.contactId));
      if (!template || !contact) throw new Error("Missing template or contact");

      let client = clientCache.get(job.userId);
      if (!client) {
        const conn = await getPrimaryConnection(job.userId);
        client = conn
          ? clientFor(conn)
          : new WhatsAppClient({
              phoneNumberId: "demo",
              accessToken: "demo",
              simulate: true,
            });
        clientCache.set(job.userId, client);
      }

      const params = orderedParams(
        campaign.variableValues ?? {},
        template.variableCount,
      );
      const result = await client.sendTemplate({
        to: contact.phoneE164,
        templateName: template.name,
        language: template.language,
        bodyParams: params,
      });

      let rateMap = rateCache.get(template.category);
      if (!rateMap) {
        rateMap = await getRateMap(template.category as TemplateCategory);
        rateCache.set(template.category, rateMap);
      }
      const cost = rateFor(rateMap, contact.countryCode);

      await db
        .update(campaignRecipients)
        .set({
          status: "sent",
          waMessageId: result.waMessageId,
          cost: cost.toFixed(4),
          sentAt: new Date(),
        })
        .where(eq(campaignRecipients.id, recipient.id));

      await db.insert(messages).values({
        userId: job.userId,
        contactId: contact.id,
        direction: "out",
        waMessageId: result.waMessageId,
        type: "template",
        body: renderBody(
          template.components.body,
          campaign.variableValues ?? {},
        ),
        templateId: template.id,
        campaignId: campaign.id,
        status: "sent",
        cost: cost.toFixed(4),
      });

      await db.update(jobs).set({ status: "done" }).where(eq(jobs.id, job.id));
      touchedCampaigns.add(campaign.id);
      processed++;
    } catch (err) {
      const attempts = job.attempts + 1;
      const failed = attempts >= MAX_ATTEMPTS;
      await db
        .update(jobs)
        .set({
          status: failed ? "failed" : "pending",
          attempts,
          lastError: err instanceof Error ? err.message : String(err),
          lockedAt: null,
        })
        .where(eq(jobs.id, job.id));
      if (failed) {
        await db
          .update(campaignRecipients)
          .set({
            status: "failed",
            error: err instanceof Error ? err.message : String(err),
          })
          .where(eq(campaignRecipients.id, recipientId));
        const [r] = await db
          .select({ campaignId: campaignRecipients.campaignId })
          .from(campaignRecipients)
          .where(eq(campaignRecipients.id, recipientId));
        if (r) touchedCampaigns.add(r.campaignId);
      }
    }
  }

  for (const campaignId of touchedCampaigns) {
    await recomputeCampaignCounts(campaignId);
  }

  return { processed, scanned: due.length };
}
