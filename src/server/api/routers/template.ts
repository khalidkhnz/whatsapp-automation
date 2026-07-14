import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { countVariables } from "~/lib/template";
import { isSimulateEnabled } from "~/server/whatsapp/provider";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { templates } from "~/server/db/schema";

const componentsSchema = z.object({
  headerType: z
    .enum(["none", "text", "image", "video", "document"])
    .default("none"),
  headerText: z.string().optional(),
  body: z.string().min(1, "Body is required"),
  footer: z.string().optional(),
  buttons: z
    .array(
      z.object({
        type: z.enum(["url", "quick_reply", "phone"]),
        text: z.string().min(1),
        value: z.string().optional(),
      }),
    )
    .optional(),
});

export const templateRouter = createTRPCRouter({
  all: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db
      .select()
      .from(templates)
      .where(eq(templates.userId, ctx.user.id))
      .orderBy(desc(templates.createdAt));
  }),

  approved: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db
      .select()
      .from(templates)
      .where(
        and(
          eq(templates.userId, ctx.user.id),
          eq(templates.status, "approved"),
        ),
      )
      .orderBy(desc(templates.createdAt));
  }),

  get: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .select()
        .from(templates)
        .where(
          and(eq(templates.id, input.id), eq(templates.userId, ctx.user.id)),
        );
      return row ?? null;
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: z
          .string()
          .min(1)
          .regex(
            /^[a-z0-9_]+$/,
            "Use lowercase letters, numbers and underscores only",
          ),
        category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
        language: z.string().default("en_US"),
        components: componentsSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .insert(templates)
        .values({
          userId: ctx.user.id,
          name: input.name,
          category: input.category,
          language: input.language,
          components: input.components,
          variableCount: countVariables(input.components.body),
          status: "draft",
        })
        .returning();
      return row;
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]).optional(),
        language: z.string().optional(),
        components: componentsSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .update(templates)
        .set({
          category: input.category,
          language: input.language,
          components: input.components,
          variableCount: input.components
            ? countVariables(input.components.body)
            : undefined,
          // Editing resets an approved/rejected template back to draft.
          status: "draft",
        })
        .where(
          and(eq(templates.id, input.id), eq(templates.userId, ctx.user.id)),
        )
        .returning();
      return row;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .delete(templates)
        .where(
          and(eq(templates.id, input.id), eq(templates.userId, ctx.user.id)),
        );
      return { ok: true };
    }),

  /**
   * Submit to Meta for review. In simulate mode we approve immediately so the
   * end-to-end flow works without a live WABA; otherwise it moves to pending.
   */
  submit: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const simulate = isSimulateEnabled();
      const [row] = await ctx.db
        .update(templates)
        .set({
          status: simulate ? "approved" : "pending",
          metaTemplateId: simulate ? `sim_${input.id.slice(0, 8)}` : undefined,
          rejectionReason: null,
        })
        .where(
          and(eq(templates.id, input.id), eq(templates.userId, ctx.user.id)),
        )
        .returning();
      return row;
    }),
});
