"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "~/context/authContext";
import { auth } from "~/lib/firebase/firebase";
import { syncIdTokenCookie } from "~/lib/idTokenCookie";
import { safeNextPath } from "~/lib/safeNextPath";
import { AuthLayout } from "./AuthLayout";
import { LoadingSpinner } from "./LoadSpinner";

export function LoginGate({ next }: { next: string | null }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [refreshFailed, setRefreshFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        // Forcing a refresh fails for a revoked session, so the form shows
        // instead of bouncing back to an admin page that rejects the token.
        const token = await auth.currentUser?.getIdToken(true);
        if (!token) throw new Error("No signed-in user to refresh");
        syncIdTokenCookie(token);
        router.replace(safeNextPath(next));
      } catch {
        setRefreshFailed(true);
      }
    })();
  }, [user, next, router]);

  if (loading || (user && !refreshFailed)) return <LoadingSpinner />;
  return <AuthLayout next={safeNextPath(next)} />;
}
