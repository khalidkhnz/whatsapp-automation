import { eq } from "drizzle-orm";

import { db as defaultDb } from "~/server/db";
import { pricingRates, type TemplateCategory } from "~/server/db/schema";

/**
 * Approximate per-message rates in USD, by category then ISO country code.
 * These are indicative defaults for cost *estimation* — real billing comes
 * from Meta and is reconciled from delivery webhooks. Rates are editable in
 * the DB (`pricing_rate` table) and override these fallbacks.
 */
export const DEFAULT_RATES: Record<
  TemplateCategory,
  Record<string, number>
> = {
  MARKETING: {
    DEFAULT: 0.05,
    US: 0.025,
    CA: 0.025,
    GB: 0.0529,
    DE: 0.0768,
    FR: 0.0768,
    IN: 0.0107,
    ID: 0.0411,
    BR: 0.0625,
    MX: 0.0436,
    AE: 0.0384,
    SA: 0.0455,
    NG: 0.0516,
    ZA: 0.0379,
  },
  UTILITY: {
    DEFAULT: 0.02,
    US: 0.004,
    GB: 0.012,
    IN: 0.0014,
    BR: 0.008,
    ID: 0.02,
  },
  AUTHENTICATION: {
    DEFAULT: 0.025,
    US: 0.0135,
    GB: 0.0396,
    IN: 0.0014,
    BR: 0.0315,
    ID: 0.0304,
  },
};

/**
 * Build a country -> rate map for a category, applying DB overrides on top of
 * the built-in defaults.
 */
export async function getRateMap(
  category: TemplateCategory,
  database = defaultDb,
): Promise<Record<string, number>> {
  const map: Record<string, number> = { ...DEFAULT_RATES[category] };
  const rows = await database
    .select()
    .from(pricingRates)
    .where(eq(pricingRates.category, category));
  for (const row of rows) {
    map[row.country] = Number(row.rate);
  }
  return map;
}

/** Look up the rate for a single country with DEFAULT fallback. */
export function rateFor(
  rateMap: Record<string, number>,
  country: string | null | undefined,
): number {
  if (country && rateMap[country] != null) return rateMap[country]!;
  return rateMap.DEFAULT ?? 0;
}

export interface CostLine {
  country: string;
  count: number;
  rate: number;
  subtotal: number;
}

export interface CostEstimate {
  currency: string;
  total: number;
  lines: CostLine[];
}

/**
 * Estimate cost from a map of country -> recipient count.
 * `freeCount` recipients (inside the 24h window sending a service message) are
 * excluded, though marketing templates are always billable regardless of window.
 */
export function estimateCost(
  rateMap: Record<string, number>,
  countryCounts: Record<string, number>,
): CostEstimate {
  const lines: CostLine[] = Object.entries(countryCounts)
    .map(([country, count]) => {
      const rate = rateFor(rateMap, country === "UNKNOWN" ? null : country);
      return {
        country,
        count,
        rate,
        subtotal: Math.round(rate * count * 10000) / 10000,
      };
    })
    .sort((a, b) => b.subtotal - a.subtotal);
  const total =
    Math.round(lines.reduce((sum, l) => sum + l.subtotal, 0) * 10000) / 10000;
  return { currency: "USD", total, lines };
}
