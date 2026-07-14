import { autoReplyRouter } from "~/server/api/routers/autoReply";
import { campaignRouter } from "~/server/api/routers/campaign";
import { contactRouter } from "~/server/api/routers/contact";
import { dashboardRouter } from "~/server/api/routers/dashboard";
import { inboxRouter } from "~/server/api/routers/inbox";
import { listRouter } from "~/server/api/routers/list";
import { templateRouter } from "~/server/api/routers/template";
import { wabaRouter } from "~/server/api/routers/waba";
import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  contact: contactRouter,
  list: listRouter,
  template: templateRouter,
  campaign: campaignRouter,
  inbox: inboxRouter,
  autoReply: autoReplyRouter,
  waba: wabaRouter,
  dashboard: dashboardRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.contact.list(...);
 */
export const createCaller = createCallerFactory(appRouter);
