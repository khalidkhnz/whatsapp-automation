import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  /**
   * Specify your server-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars.
   */
  server: {
    DATABASE_URL: z.string().url(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    /** Secret used by better-auth to sign sessions. */
    BETTER_AUTH_SECRET: z.string().min(1),
    /** Public base URL of the app, used by better-auth. */
    BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
    /** 32-byte key (base64 or hex) used to encrypt WABA access tokens at rest. */
    ENCRYPTION_KEY: z.string().min(16),
    /** Shared secret the Vercel Cron worker route requires. */
    CRON_SECRET: z.string().min(1).optional(),
    /** Meta Graph API version, e.g. v21.0. */
    WHATSAPP_API_VERSION: z.string().default("v21.0"),
    /**
     * When true, sends are simulated (no real Graph API call). Lets the app
     * run end-to-end without a live WABA. Defaults on outside production.
     */
    WHATSAPP_SIMULATE: z
      .enum(["true", "false"])
      .optional(),
  },

  /**
   * Specify your client-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars. To expose them to the client, prefix them with
   * `NEXT_PUBLIC_`.
   */
  client: {
    // NEXT_PUBLIC_CLIENTVAR: z.string(),
  },

  /**
   * You can't destruct `process.env` as a regular object in the Next.js edge runtimes (e.g.
   * middlewares) or client-side so we need to destruct manually.
   */
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
    CRON_SECRET: process.env.CRON_SECRET,
    WHATSAPP_API_VERSION: process.env.WHATSAPP_API_VERSION,
    WHATSAPP_SIMULATE: process.env.WHATSAPP_SIMULATE,
    // NEXT_PUBLIC_CLIENTVAR: process.env.NEXT_PUBLIC_CLIENTVAR,
  },
  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
   * useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  /**
   * Makes it so that empty strings are treated as undefined. `SOME_VAR: z.string()` and
   * `SOME_VAR=''` will throw an error.
   */
  emptyStringAsUndefined: true,
});
