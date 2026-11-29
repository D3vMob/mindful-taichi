import { type NextApiRequest, type NextApiResponse } from "next";
import { withAuth } from "~/server/auth/guard";
import { createUser } from "~/server/api/usersApi";

export default withAuth(
  (req: NextApiRequest, res: NextApiResponse, caller) => {
    if (req.method === "POST") {
      return createUser(req, res, caller);
    } else {
      res.setHeader("Allow", ["POST", "PUT", "DELETE", "GET"]);
      res.status(405).end(`Method ${req.method} Not Allowed`);
    }
  },
  { role: "any" },
);
