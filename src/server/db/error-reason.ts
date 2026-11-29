// Drizzle wraps every driver error in a "Failed query: <sql> params: ..."
// error and keeps the database's own error on `cause`. API responses use the
// database's message so they never echo SQL or query parameters to clients.
export function errorReason(error: unknown): string {
  const root =
    error instanceof Error && error.cause instanceof Error
      ? error.cause
      : error;
  return root instanceof Error ? root.message : String(root);
}
