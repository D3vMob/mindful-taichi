"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "~/context/authContext";
import { auth } from "~/lib/firebase/firebase";
import { syncIdTokenCookie } from "~/lib/idTokenCookie";
import { safeNextPath } from "~/lib/safeNextPath";
import { AuthLayout } from "./AuthLayout";
import { LoadingSpinner } from "./LoadSpinner";

const AUTO_RETURN_KEY = "loginGate.autoReturn";
const AUTO_RETURN_WINDOW_MS = 30_000;
const REPEAT_ARRIVAL_ERROR =
  "セッションを確認できませんでした。もう一度サインインしてください。";

// Unreadable storage counts as a repeat: a browser that blocks it likely blocks
// the cookie too and would loop.
function isRepeatArrival(target: string): boolean {
  try {
    const raw = sessionStorage.getItem(AUTO_RETURN_KEY);
    if (!raw) return false;
    const marker = JSON.parse(raw) as { next?: unknown; at?: unknown };
    return (
      marker.next === target &&
      typeof marker.at === "number" &&
      Date.now() - marker.at < AUTO_RETURN_WINDOW_MS
    );
  } catch {
    return true;
  }
}

function markAutoReturn(target: string): boolean {
  try {
    sessionStorage.setItem(
      AUTO_RETURN_KEY,
      JSON.stringify({ next: target, at: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export function LoginGate({ next }: { next: string | null }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  // "repeat": this next was already returned to moments ago (or storage is
  // unusable), so the server keeps rejecting the session.
  const [failure, setFailure] = useState<"refresh" | "repeat" | null>(null);
  // Only a user already signed in when the gate first finishes loading is sent
  // back; the forms navigate themselves after a sign-in or sign-up they run.
  const [signedInAtLoad, setSignedInAtLoad] = useState<boolean | null>(null);
  if (!loading && signedInAtLoad === null) setSignedInAtLoad(user !== null);
  const autoReturning = signedInAtLoad === true && user !== null;
  const uid = user?.uid;

  useEffect(() => {
    if (!autoReturning || !uid) return;
    const target = safeNextPath(next);
    void (async () => {
      if (isRepeatArrival(target)) {
        setFailure("repeat");
        return;
      }
      try {
        // Forcing a refresh fails for a revoked session, so the form shows
        // instead of bouncing back to an admin page that rejects the token.
        const token = await auth.currentUser?.getIdToken(true);
        if (!token) throw new Error("No signed-in user to refresh");
        if (auth.currentUser?.uid !== uid) throw new Error("User changed");
        if (!markAutoReturn(target)) {
          setFailure("repeat");
          return;
        }
        syncIdTokenCookie(token);
        router.replace(target);
      } catch {
        setFailure("refresh");
      }
    })();
  }, [autoReturning, uid, next, router]);

  if (loading || (autoReturning && !failure)) return <LoadingSpinner />;
  return (
    <AuthLayout
      next={safeNextPath(next)}
      error={failure === "repeat" ? REPEAT_ARRIVAL_ERROR : undefined}
    />
  );
}
