/** Distinct {{n}} variable indices found in a template body, ascending. */
export function extractVariables(body: string): number[] {
  const set = new Set<number>();
  const re = /\{\{(\d+)\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    set.add(Number(m[1]));
  }
  return [...set].sort((a, b) => a - b);
}

export function countVariables(body: string): number {
  return extractVariables(body).length;
}

/**
 * Replace {{1}}..{{n}} in a body with provided values. Accepts either an
 * ordered array or a `{ "1": "value" }` map. Missing values keep the token.
 */
export function renderBody(
  body: string,
  values: Record<string, string> | string[] | undefined,
): string {
  if (!values) return body;
  return body.replace(/\{\{(\d+)\}\}/g, (_full, n: string) => {
    const idx = Number(n);
    const v = Array.isArray(values) ? values[idx - 1] : values[String(idx)];
    return v ?? `{{${n}}}`;
  });
}

/** Ordered array of body params from a map, for a given variable count. */
export function orderedParams(
  values: Record<string, string> | undefined,
  count: number,
): string[] {
  const out: string[] = [];
  for (let i = 1; i <= count; i++) out.push(values?.[String(i)] ?? "");
  return out;
}
