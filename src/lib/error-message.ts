// The text to show for an error caught in a client component. In production
// Next.js replaces the message of an error thrown by a server action with a
// generic English one and marks it with `digest`; the caller's own Portuguese
// fallback reads better than that.
export function errorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || "digest" in err) return fallback;
  return err.message;
}
