import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";

import { estimateCost, getRateMap } from "~/server/pricing";
import { drainJobs } from "~/server/whatsapp/worker";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { db } from "~/server/db";
import {
  campaignRecipients,
  campaigns,
  contactListMembers,
  contacts,
  jobs,
  templates,
} from "~/server/db/schema";

type Contact = typeof contacts.$inferSelect;

/** Contacts eligible to receive a campaign: everyone except opted-out. */
async function eligibleContacts(
  database: typeof db,
  userId: string,
  listId?: string | null,
): Promise<Contact[]> {
  const filters = [
    eq(contacts.userId, userId),
    ne(contacts.consentStatus, "opted_out"),
  ];
  if (listId) {
    const rows = await database
      .select({ id: contactListMembers.contactId })
      .from(contactListMembers)
      .where(eq(contactListMembers.listId, listId));
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return [];
    filters.push(inArray(contacts.id, ids));
  }
  return database
    .select()
    .from(contacts)
    .where(and(...filters));
}

function countryCounts(list: Contact[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const c of list) {
    const key = c.countryCode ?? "UNKNOWN";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

export const campaignRouter = createTRPCRouter({
  all: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db
      .select()
      .from(campaigns)
      .where(eq(campaigns.userId, ctx.user.id))
      .orderBy(desc(campaigns.createdAt));
  }),

  get: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const [campaign] = await ctx.db
        .select()
        .from(campaigns)
        .where(
          and(eq(campaigns.id, input.id), eq(campaigns.userId, ctx.user.id)),
        );
      if (!campaign) return null;
      const [template] = await ctx.db
        .select()
        .from(templates)
        .where(eq(templates.id, campaign.templateId));
      const recipients = await ctx.db
        .select()
        .from(campaignRecipients)
        .where(eq(campaignRecipients.campaignId, campaign.id))
        .limit(500);
      return { campaign, template: template ?? null, recipients };
    }),

  /** Preview recipient count + cost for a template/list combination. */
  estimate: protectedProcedure
    .input(
      z.object({
        templateId: z.string().uuid(),
        listId: z.string().uuid().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const [template] = await ctx.db
        .select()
        .from(templates)
        .where(
          and(
            eq(templates.id, input.templateId),
            eq(templates.userId, ctx.user.id),
          ),
        );
      if (!template) throw new Error("Template not found");

      const eligible = await eligibleContacts(
        ctx.db,
        ctx.user.id,
        input.listId,
      );
      const counts = countryCounts(eligible);
      const rateMap = await getRateMap(template.category, ctx.db);
      const estimate = estimateCost(rateMap, counts);
      return {
        recipientCount: eligible.length,
        category: template.category,
        estimate,
      };
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1),
        templateId: z.string().uuid(),
        listId: z.string().uuid().optional(),
        variableValues: z.record(z.string(), z.string()).default({}),
        timezone: z.string().default("UTC"),
        /** How to launch: keep as draft, send now, or schedule for later. */
        mode: z.enum(["draft", "now", "schedule"]).default("draft"),
        scheduledAt: z.string().datetime().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [template] = await ctx.db
        .select()
        .from(templates)
        .where(
          and(
            eq(templates.id, input.templateId),
            eq(templates.userId, ctx.user.id),
          ),
        );
      if (!template) throw new Error("Template not found");
      if (input.mode !== "draft" && template.status !== "approved") {
        throw new Error(
          "Template must be approved before sending. Submit it for review first.",
        );
      }

      const eligible = await eligibleContacts(
        ctx.db,
        ctx.user.id,
        input.listId,
      );
      if (input.mode !== "draft" && eligible.length === 0) {
        throw new Error("No eligible recipients (all opted out or list empty).");
      }

      const counts = countryCounts(eligible);
      const rateMap = await getRateMap(template.category, ctx.db);
      const estimate = estimateCost(rateMap, counts);

      const scheduledAt =
        input.mode === "schedule" && input.scheduledAt
          ? new Date(input.scheduledAt)
          : input.mode === "now"
            ? new Date()
            : null;
      const status =
        input.mode === "now"
          ? "sending"
          : input.mode === "schedule"
            ? "scheduled"
            : "draft";

      const [campaign] = await ctx.db
        .insert(campaigns)
        .values({
          userId: ctx.user.id,
          name: input.name,
          templateId: input.templateId,
          listId: input.listId ?? null,
          status,
          scheduledAt,
          timezone: input.timezone,
          variableValues: input.variableValues,
          estimatedCost: estimate.total.toFixed(4),
          currency: estimate.currency,
          totalRecipients: eligible.length,
        })
        .returning();

      if (input.mode !== "draft" && campaign) {
        // Materialize recipients + enqueue one job each.
        const recipientRows = await ctx.db
          .insert(campaignRecipients)
          .values(
            eligible.map((c) => ({
              campaignId: campaign.id,
              contactId: c.id,
              status: "queued" as const,
            })),
          )
          .returning({ id: campaignRecipients.id });

        const runAt = scheduledAt ?? new Date();
        await ctx.db.insert(jobs).values(
          recipientRows.map((r) => ({
            userId: ctx.user.id,
            type: "send_campaign_recipient" as const,
            payload: { recipientId: r.id, campaignId: campaign.id },
            runAt,
          })),
        );
      }

      return campaign;
    }),

  /**
   * Process this user's due send jobs now (drives immediate sending after a
   * "send now" launch, in addition to the scheduled Vercel cron worker).
   */
  processDueJobs: protectedProcedure.mutation(async ({ ctx }) => {
    return drainJobs({ userId: ctx.user.id, batch: 100 });
  }),

  cancel: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [campaign] = await ctx.db
        .update(campaigns)
        .set({ status: "canceled" })
        .where(
          and(eq(campaigns.id, input.id), eq(campaigns.userId, ctx.user.id)),
        )
        .returning();
      if (campaign) {
        // Drop any not-yet-run jobs for this campaign's recipients.
        const recips = await ctx.db
          .select({ id: campaignRecipients.id })
          .from(campaignRecipients)
          .where(
            and(
              eq(campaignRecipients.campaignId, campaign.id),
              eq(campaignRecipients.status, "queued"),
            ),
          );
        const ids = recips.map((r) => r.id);
        if (ids.length) {
          await ctx.db
            .delete(jobs)
            .where(
              and(
                eq(jobs.userId, ctx.user.id),
                eq(jobs.status, "pending"),
                eq(jobs.type, "send_campaign_recipient"),
              ),
            );
          await ctx.db
            .update(campaignRecipients)
            .set({ status: "skipped" })
            .where(inArray(campaignRecipients.id, ids));
        }
      }
      return { ok: true };
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .delete(campaigns)
        .where(
          and(eq(campaigns.id, input.id), eq(campaigns.userId, ctx.user.id)),
        );
      return { ok: true };
    }),
});
