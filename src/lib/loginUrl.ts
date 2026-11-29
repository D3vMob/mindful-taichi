/** The login page URL that returns the user to `nextPath` after signing in. */
export function loginUrl(nextPath: string): string {
  return `/login?${new URLSearchParams({ next: nextPath })}`;
}
