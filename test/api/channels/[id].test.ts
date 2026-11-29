import { type NextApiRequest, type NextApiResponse } from "next";
import { describe, expect, it } from "vitest";

import { db } from "~/server/db";
import { channels } from "~/server/db/schema";
import { getAllPlaylists } from "~/server/channelsQueries";
import { createUser, getUserById } from "~/server/usersQueries";

import handler from "~/pages/api/channels/[id]";

type Reply = {
  status: number;
  body: unknown;
  headers: Record<string, unknown>;
};

async function call(
  method: string,
  id: string,
  body?: Record<string, unknown>,
): Promise<Reply> {
  const reply: Reply = { status: 200, body: undefined, headers: {} };
  const res = {
    setHeader(name: string, value: unknown) {
      reply.headers[name] = value;
      return res;
    },
    status(code: number) {
      reply.status = code;
      return res;
    },
    json(payload: unknown) {
      reply.body = payload;
      return res;
    },
    end(payload?: unknown) {
      reply.body = payload;
      return res;
    },
  };
  await handler(
    { method, query: { id }, body } as unknown as NextApiRequest,
    res as unknown as NextApiResponse,
  );
  return reply;
}

const seedChannel = async () => {
  await db.insert(channels).values({
    name: "Tai",
    shortName: "tai",
    playlistId: "playlist-tai",
    active: true,
  });
  const [channel] = await getAllPlaylists();
  await createUser({
    name: "Name",
    surname: "Tester",
    role: "student",
    uuid: "u1",
    active: true,
    fav: [],
    email: "u1@example.com",
    section: "qigong/tai/taichi",
    createdAt: new Date("2024-01-01T00:00:00Z"),
    updatedAt: null,
  });
  return channel!;
};

describe("channels api route", () => {
  it("DELETE returns the deleted channel and removes its short name from Channel access", async () => {
    const channel = await seedChannel();

    const reply = await call("DELETE", String(channel.id));

    expect({
      status: reply.status,
      shortName: (reply.body as { channel: { shortName: string } }).channel
        .shortName,
      section: (await getUserById("u1"))?.section,
    }).toEqual({ status: 200, shortName: "tai", section: "qigong/taichi" });
  });

  it("DELETE answers 404 for a missing channel and 400 for a non-numeric id", async () => {
    const missing = await call("DELETE", "9999");
    const invalid = await call("DELETE", "abc");

    expect({
      missing: [missing.status, Object.keys(missing.body as object)],
      invalid: invalid.status,
    }).toEqual({ missing: [404, ["error"]], invalid: 400 });
  });

  it("PUT renaming the short name returns the updated channel and rewrites Channel access", async () => {
    const channel = await seedChannel();

    const reply = await call("PUT", String(channel.id), {
      name: "Tai",
      shortName: "qi",
      playlistId: "playlist-tai",
      active: true,
    });

    expect({
      status: reply.status,
      shortName: (reply.body as { result: { shortName: string }[] }).result[0]
        ?.shortName,
      section: (await getUserById("u1"))?.section,
    }).toEqual({ status: 200, shortName: "qi", section: "qigong/qi/taichi" });
  });

  it("PUT answers 404 for a missing channel and 400 for a non-numeric id", async () => {
    const missing = await call("PUT", "9999", { shortName: "qi" });
    const invalid = await call("PUT", "abc", { shortName: "qi" });

    expect({ missing: missing.status, invalid: invalid.status }).toEqual({
      missing: 404,
      invalid: 400,
    });
  });

  it("an unsupported method answers 405 listing GET, PUT and DELETE", async () => {
    const reply = await call("PATCH", "1");

    expect({ status: reply.status, allow: reply.headers.Allow }).toEqual({
      status: 405,
      allow: ["GET", "PUT", "DELETE"],
    });
  });
});
