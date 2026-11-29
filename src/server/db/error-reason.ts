// Drizzle wraps every driver error in a "Failed query: <sql> params: ..."
// error and keeps the database's own error on `cause`. This returns only that
// database message, so server logs never carry SQL or query parameters.
// It is for server logs, not responses: API responses use fixed messages.
export function errorReason(error: unknown): string {
  const root =
    error instanceof Error && error.cause instanceof Error
      ? error.cause
      : error;
  return root instanceof Error ? root.message : String(root);
}

const UNIQUE_VIOLATION = "23505";

/** True when the database rejected a write for breaking a unique index. */
export function isUniqueViolation(error: unknown): boolean {
  const root =
    error instanceof Error && error.cause instanceof Error
      ? error.cause
      : error;
  return (root as { code?: unknown } | null)?.code === UNIQUE_VIOLATION;
}
