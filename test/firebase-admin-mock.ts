/**
 * In-memory fake of firebase-admin for server code under test.
 *
 * Opt in from a test file with one line (path relative to the test file):
 *
 *   vi.mock("firebase-admin", () => import("../../../test/firebase-admin-mock"));
 *
 * Then import the helpers from the same module to arrange state:
 *
 *   import { seedFirebaseUser, seedIdToken } from "../../../test/firebase-admin-mock";
 *
 * State is cleared before every test by test/setup.ts (resetFirebaseAdminMock).
 * Every auth method is a vi.fn with working default behaviour; override one with
 * mockRejectedValueOnce / mockResolvedValueOnce when a test needs a failure.
 */
import { vi } from "vitest";

export interface FakeUserRecord {
  uid: string;
  email?: string;
  password?: string;
  disabled: boolean;
  emailVerified: boolean;
  photoURL?: string | null;
  displayName?: string | null;
  customClaims?: Record<string, unknown>;
  tokensValidAfterTime?: string;
}

let users = new Map<string, FakeUserRecord>();
let tokens = new Map<string, Record<string, unknown>>();
let nextUid = 1;

function notFound(): Error {
  return Object.assign(
    new Error("There is no user record corresponding to the provided identifier."),
    { code: "auth/user-not-found" },
  );
}

function requireUser(uid: string): FakeUserRecord {
  const user = users.get(uid);
  if (!user) throw notFound();
  return user;
}

function findByEmail(email: string): FakeUserRecord {
  const user = [...users.values()].find((u) => u.email === email);
  if (!user) throw notFound();
  return user;
}

export function seedFirebaseUser(user: Partial<FakeUserRecord> & { uid: string }) {
  const record: FakeUserRecord = {
    disabled: false,
    emailVerified: false,
    photoURL: null,
    ...user,
  };
  users.set(record.uid, record);
  return record;
}

export function seedIdToken(token: string, decoded: Record<string, unknown>) {
  tokens.set(token, decoded);
}

const auth = {
  verifyIdToken: vi.fn(async (token: string) => {
    const decoded = tokens.get(token);
    if (!decoded) {
      throw Object.assign(new Error("Decoding Firebase ID token failed."), {
        code: "auth/argument-error",
      });
    }
    return decoded;
  }),
  createUser: vi.fn(
    async (props: Partial<FakeUserRecord> & { email?: string }) => {
      const uid = props.uid ?? `fake-uid-${nextUid++}`;
      return seedFirebaseUser({ ...props, uid });
    },
  ),
  deleteUser: vi.fn(async (uid: string) => {
    requireUser(uid);
    users.delete(uid);
  }),
  getUser: vi.fn(async (uid: string) => requireUser(uid)),
  listUsers: vi.fn(async () => ({
    users: [...users.values()],
    pageToken: undefined,
  })),
  setCustomUserClaims: vi.fn(
    async (uid: string, claims: Record<string, unknown> | null) => {
      requireUser(uid).customClaims = claims ?? undefined;
    },
  ),
  revokeRefreshTokens: vi.fn(async (uid: string) => {
    requireUser(uid).tokensValidAfterTime = new Date().toUTCString();
  }),
  generatePasswordResetLink: vi.fn(async (email: string) => {
    findByEmail(email);
    return `https://fake-auth.test/reset?email=${encodeURIComponent(email)}`;
  }),
  generateEmailVerificationLink: vi.fn(async (email: string) => {
    findByEmail(email);
    return `https://fake-auth.test/verify?email=${encodeURIComponent(email)}`;
  }),
};

const app = { auth: () => auth };

const admin = {
  apps: [] as unknown[],
  initializeApp: vi.fn(() => {
    admin.apps.push(app);
    return app;
  }),
  credential: { cert: vi.fn((account: unknown) => account) },
  app: vi.fn(() => app),
  auth: vi.fn(() => auth),
};

/** Clears seeded users and tokens; restores default behaviour of every fake. */
export function resetFirebaseAdminMock() {
  users = new Map();
  tokens = new Map();
  nextUid = 1;
  for (const fn of Object.values(auth)) fn.mockClear();
  admin.initializeApp.mockClear();
  admin.credential.cert.mockClear();
}

export default admin;
