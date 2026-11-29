import { type NextApiRequest, type NextApiResponse } from "next";
import { z } from "zod";
import {
  createUserFirebase,
  discardAuthAccount,
  setCustomUserClaims,
} from "~/lib/firebase/firebaseAdmin";
import { withAuth } from "~/server/auth/guard";
import { createUser } from "~/server/usersQueries";

const bodySchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  surname: z.string().optional(),
  section: z.string().optional(),
  role: z.enum(["admin", "user"]),
});

function failure(error: unknown) {
  const reason = error instanceof Error ? error.message : String(error);
  return { error: `Failed to create user: ${reason}` };
}

function isEmailTaken(error: unknown): error is Error {
  return (
    error instanceof Error &&
    (error as { code?: string }).code === "auth/email-already-exists"
  );
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.errors[0]?.message });
  }
  const { email, name, surname, section, role } = parsed.data;

  let created: Awaited<ReturnType<typeof createUserFirebase>>;
  try {
    created = await createUserFirebase(email);
  } catch (error) {
    if (isEmailTaken(error)) {
      return res.status(409).json({ error: error.message });
    }
    console.error("Error creating Auth account: ", error);
    return res.status(500).json(failure(error));
  }

  const { uid } = created.user;
  try {
    await setCustomUserClaims(uid, { role });
    await createUser({
      uuid: uid,
      email,
      name: name ?? null,
      surname: surname ?? null,
      section: section ?? null,
      role,
    });
  } catch (error) {
    // No transaction spans Firebase and Postgres: remove the Auth account so
    // it never exists without its User record.
    console.error("Error creating User record, removing Auth account: ", error);
    await discardAuthAccount(uid, error);
    return res.status(500).json(failure(error));
  }

  return res
    .status(200)
    .json({ user: { uid, reset: created.reset, verify: created.verify } });
}

export default withAuth(handler, { role: "admin" });
