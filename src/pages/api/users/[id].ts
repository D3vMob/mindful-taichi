import { type NextApiRequest, type NextApiResponse } from "next";
import { withAuth } from "~/server/auth/guard";
import type { UserRole } from "~/types/auth";
import { deleteUser, getUserById, updateUser } from "~/server/api/usersApi";

function handler(
  req: NextApiRequest,
  res: NextApiResponse,
  caller: { uid: string; role: UserRole },
) {
  if (caller.role !== "admin" && caller.uid !== req.query.id) {
    return res.status(403).json({ error: "Forbidden" });
  }
  if (req.method === "GET") {
    return getUserById(req, res);
  } else if (req.method === "PUT") {
    return updateUser(req, res, caller);
  } else if (req.method === "DELETE") {
    return deleteUser(req, res, caller);
  }
  res.setHeader("Allow", ["GET", "PUT", "DELETE"]);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}

export default withAuth(handler, { role: "any" });
