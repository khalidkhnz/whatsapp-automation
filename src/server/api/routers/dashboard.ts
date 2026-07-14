import { and, count, desc, eq, gt, sql } from "drizzle-orm";

import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { campaigns, contacts, messages } from "~/server/db/schema";

export const dashboardRouter = createTRPCRouter({
  overview: protectedProcedure.query(async ({ ctx }) => {
    const uid = ctx.user.id;
    const now = new Date();

    const [
      contactRow,
      openWindowRow,
      campaignRow,
      sentRow,
      receivedRow,
      costRow,
      recentCampaigns,
    ] = await Promise.all([
      ctx.db
        .select({ c: count() })
        .from(contacts)
        .where(eq(contacts.userId, uid)),
      ctx.db
        .select({ c: count() })
        .from(contacts)
        .where(
          and(eq(contacts.userId, uid), gt(contacts.windowExpiresAt, now)),
        ),
      ctx.db
        .select({ c: count() })
        .from(campaigns)
        .where(eq(campaigns.userId, uid)),
      ctx.db
        .select({ c: count() })
        .from(messages)
        .where(and(eq(messages.userId, uid), eq(messages.direction, "out"))),
      ctx.db
        .select({ c: count() })
        .from(messages)
        .where(and(eq(messages.userId, uid), eq(messages.direction, "in"))),
      ctx.db
        .select({
          total: sql<string>`coalesce(sum(${messages.cost}), 0)`,
        })
        .from(messages)
        .where(eq(messages.userId, uid)),
      ctx.db
        .select()
        .from(campaigns)
        .where(eq(campaigns.userId, uid))
        .orderBy(desc(campaigns.createdAt))
        .limit(5),
    ]);

    return {
      contacts: contactRow[0]?.c ?? 0,
      openWindows: openWindowRow[0]?.c ?? 0,
      campaigns: campaignRow[0]?.c ?? 0,
      messagesSent: sentRow[0]?.c ?? 0,
      messagesReceived: receivedRow[0]?.c ?? 0,
      costSpent: Number(costRow[0]?.total ?? 0),
      recentCampaigns,
    };
  }),
});
