import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";

export interface NormalizedPhone {
  e164: string;
  /** ISO-3166 alpha-2 country, e.g. "US". */
  country: string | null;
}

/**
 * Normalize a raw phone string to E.164. A country code in the number
 * (leading "+") is required for reliable parsing; `defaultCountry` is used as a
 * hint when the "+" is missing.
 */
export function normalizePhone(
  raw: string,
  defaultCountry?: string,
): NormalizedPhone | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parsePhoneNumberFromString(
    trimmed,
    defaultCountry as CountryCode | undefined,
  );
  if (!parsed || !parsed.isValid()) return null;
  return {
    e164: parsed.number,
    country: parsed.country ?? null,
  };
}

/** Best-effort country lookup for an already-E.164 number. */
export function countryOf(e164: string): string | null {
  const parsed = parsePhoneNumberFromString(e164);
  return parsed?.country ?? null;
}
