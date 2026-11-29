import "server-only";

import type { NextApiHandler, NextApiRequest, NextApiResponse } from "next";
import { admin } from "~/lib/firebase/firebaseAdmin";
import { resolveRole } from "~/lib/roles";
import type { UserRole } from "~/types/auth";

export { resolveRole };

export type GuardedHandler = (
  req: NextApiRequest,
  res: NextApiResponse,
  caller: { uid: string; role: UserRole },
) => unknown | Promise<unknown>;

export function withAuth(
  handler: GuardedHandler,
  options: { role: "admin" | "any" },
): NextApiHandler {
  return async (req, res) => {
    const match = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
    if (!match?.[1]) {
      return res.status(401).json({ error: "Missing or invalid ID token" });
    }

    let decoded: { uid: string; role?: unknown };
    try {
      decoded = await admin.auth().verifyIdToken(match[1]);
    } catch {
      return res.status(401).json({ error: "Missing or invalid ID token" });
    }

    const role = resolveRole(decoded);
    if (options.role === "admin" && role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }

    await handler(req, res, { uid: decoded.uid, role });
  };
}
