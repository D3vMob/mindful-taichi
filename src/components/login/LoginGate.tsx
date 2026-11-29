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

type AutoReturnMarker = { next: string; at: number };

// Survives the client-side router.replace -> server redirect -> /login round
// trip when sessionStorage is unavailable, so a rejected session still shows
// the form instead of looping.
let memoryMarker: AutoReturnMarker | null = null;

function isRecent(marker: { next?: unknown; at?: unknown }, target: string) {
  return (
    marker.next === target &&
    typeof marker.at === "number" &&
    Date.now() - marker.at < AUTO_RETURN_WINDOW_MS
  );
}

function isRepeatArrival(target: string): boolean {
  const inMemory = memoryMarker !== null && isRecent(memoryMarker, target);
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(AUTO_RETURN_KEY);
  } catch {
    return inMemory;
  }
  // Empty storage may mean the write failed while reads still work.
  if (!raw) return inMemory;
  try {
    return isRecent(
      JSON.parse(raw) as { next?: unknown; at?: unknown },
      target,
    );
  } catch {
    return true;
  }
}

function markAutoReturn(target: string): void {
  const marker = { next: target, at: Date.now() };
  memoryMarker = marker;
  try {
    sessionStorage.setItem(AUTO_RETURN_KEY, JSON.stringify(marker));
  } catch {
    // The module variable still records the arrival.
  }
}

export function LoginGate({ next }: { next: string | null }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  // "repeat": this next was already returned to moments ago, so the server
  // keeps rejecting the session.
  const [failure, setFailure] = useState<"refresh" | "repeat" | null>(null);
  // Only the user already signed in when the gate first finishes loading is
  // sent back; the forms navigate themselves after a sign-in or sign-up they
  // run, including one by a different user.
  const [uidAtLoad, setUidAtLoad] = useState<string | null | undefined>(
    undefined,
  );
  if (!loading && uidAtLoad === undefined) setUidAtLoad(user?.uid ?? null);
  const autoReturning = uidAtLoad != null && user?.uid === uidAtLoad;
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
        markAutoReturn(target);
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
