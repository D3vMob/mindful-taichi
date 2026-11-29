/**
 * In-memory fake of the firebase-admin modular API for server code under test.
 *
 * Opt in from a test file with two lines (path relative to the test file):
 *
 *   vi.mock("firebase-admin/app", () => import("../../../test/firebase-admin-mock"));
 *   vi.mock("firebase-admin/auth", () => import("../../../test/firebase-admin-mock"));
 *
 * Then import the helpers from the same module to arrange state:
 *
 *   import { seedFirebaseUser, seedIdToken } from "../../../test/firebase-admin-mock";
 *
 * Assert on Auth accounts with getAuth() from "firebase-admin/auth".
 *
 * State is cleared before every test by test/setup.ts (resetFirebaseAdminMock).
 * Every auth method is a vi.fn with working default behaviour; override one with
 * mockRejectedValueOnce / mockResolvedValueOnce when a test needs a failure.
 */
import { type Mock, vi } from "vitest";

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
let revokedTokens = new Set<string>();
let nextUid = 1;

function notFound(): Error {
  return Object.assign(
    new Error(
      "There is no user record corresponding to the provided identifier.",
    ),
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

export function seedFirebaseUser(
  user: Partial<FakeUserRecord> & { uid: string },
) {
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

/** Marks a seeded token as revoked; verifyIdToken rejects it only when checkRevoked is true. */
export function revokeIdToken(token: string) {
  revokedTokens.add(token);
}

// Default behaviour of each fake, re-applied on every reset.
const defaults = {
  verifyIdToken: async (token: string, checkRevoked?: boolean) => {
    const decoded = tokens.get(token);
    if (!decoded) {
      throw Object.assign(new Error("Decoding Firebase ID token failed."), {
        code: "auth/argument-error",
      });
    }
    if (checkRevoked && revokedTokens.has(token)) {
      throw Object.assign(new Error("The Firebase ID token has been revoked."), {
        code: "auth/id-token-revoked",
      });
    }
    return decoded;
  },
  createUser: async (props: Partial<FakeUserRecord> & { email?: string }) => {
    if (
      props.email &&
      [...users.values()].some((u) => u.email === props.email)
    ) {
      throw Object.assign(
        new Error("The email address is already in use by another account."),
        { code: "auth/email-already-exists" },
      );
    }
    const uid = props.uid ?? `fake-uid-${nextUid++}`;
    return seedFirebaseUser({ ...props, uid });
  },
  deleteUser: async (uid: string) => {
    requireUser(uid);
    users.delete(uid);
  },
  getUser: async (uid: string) => requireUser(uid),
  listUsers: async () => ({
    users: [...users.values()],
    pageToken: undefined,
  }),
  setCustomUserClaims: async (
    uid: string,
    claims: Record<string, unknown> | null,
  ) => {
    requireUser(uid).customClaims = claims ?? undefined;
  },
  revokeRefreshTokens: async (uid: string) => {
    requireUser(uid).tokensValidAfterTime = new Date().toUTCString();
  },
  generatePasswordResetLink: async (email: string) => {
    findByEmail(email);
    return `https://fake-auth.test/reset?email=${encodeURIComponent(email)}`;
  },
  generateEmailVerificationLink: async (email: string) => {
    findByEmail(email);
    return `https://fake-auth.test/verify?email=${encodeURIComponent(email)}`;
  },
};

type Defaults = typeof defaults;
const auth = Object.fromEntries(
  Object.entries(defaults).map(([name, impl]) => [name, vi.fn(impl)]),
) as { [K in keyof Defaults]: Mock<Defaults[K]> };

function resetFake(name: keyof Defaults) {
  const fake = auth[name] as Mock;
  fake.mockReset();
  fake.mockImplementation(defaults[name]);
}

const app = { name: "[DEFAULT]" };
const apps: unknown[] = [];

export const initializeApp = vi.fn(() => {
  apps.push(app);
  return app;
});
export const getApps = () => apps;
export const cert = vi.fn((account: unknown) => account);
export const getAuth = () => auth;

/** Clears seeded users and tokens; restores default behaviour of every fake. */
export function resetFirebaseAdminMock() {
  users = new Map();
  tokens = new Map();
  revokedTokens = new Set();
  nextUid = 1;
  for (const name of Object.keys(defaults) as (keyof Defaults)[]) {
    resetFake(name);
  }
  apps.length = 0;
  initializeApp.mockClear();
  cert.mockClear();
}
