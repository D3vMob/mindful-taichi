const FALLBACK = "/";
const PROBE_ORIGIN = "http://x.invalid";

export function safeNextPath(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return FALLBACK;
  if (next[1] === "/" || next[1] === "\\") return FALLBACK;
  try {
    if (new URL(next, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return FALLBACK;
  } catch {
    return FALLBACK;
  }
  return next;
}
