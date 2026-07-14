/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
import "./src/env.js";

/** @type {import("next").NextConfig} */
const config = {
  // Type-checking still runs in the build; linting is run separately via
  // `pnpm lint` so intentional patterns (e.g. `value || null` to coerce empty
  // strings) don't block production deploys.
  eslint: { ignoreDuringBuilds: true },
};

export default config;
