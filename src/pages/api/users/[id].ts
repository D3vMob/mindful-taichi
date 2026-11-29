import { type NextApiRequest, type NextApiResponse } from "next";
import { withAuth } from "~/server/auth/guard";
import type { UserRole } from "~/types/auth";
import { deleteUser, getUserById, updateUser } from "../usersApi";

function handler(
  req: NextApiRequest,
  res: NextApiResponse,
  caller: { uid: string; role: UserRole },
) {
  if (req.method === "GET") {
    return getUserById(req, res, caller);
  } else if (req.method === "PUT") {
    return updateUser(req, res, caller);
  } else if (req.method === "DELETE") {
    return deleteUser(req, res, caller);
  }
  res.setHeader("Allow", ["GET", "PUT", "DELETE"]);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}

export default withAuth(handler, { role: "any" });
