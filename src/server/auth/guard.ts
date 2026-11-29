import "server-only";

import type { NextApiHandler, NextApiRequest, NextApiResponse } from "next";
import { getAdminAuth } from "~/lib/firebase/firebaseAdmin";
import { resolveRole } from "~/lib/roles";
import type { UserRole } from "~/types/auth";

export { resolveRole };

/** The verified identity behind a guarded request. */
export type Caller = { uid: string; role: UserRole; email?: string };

export type GuardedHandler = (
  req: NextApiRequest,
  res: NextApiResponse,
  caller: Caller,
) => unknown;

export function withAuth(
  handler: GuardedHandler,
  options: { role: "admin" | "any" },
): NextApiHandler {
  return async (req, res) => {
    const match = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
    if (!match?.[1]) {
      return res.status(401).json({ error: "Missing or invalid ID token" });
    }

    let decoded: { uid: string; role?: unknown; email?: string };
    try {
      decoded = await getAdminAuth().verifyIdToken(match[1], true);
    } catch {
      return res.status(401).json({ error: "Missing or invalid ID token" });
    }

    const role = resolveRole(decoded);
    if (options.role === "admin" && role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }

    await handler(req, res, { uid: decoded.uid, role, email: decoded.email });
  };
}
