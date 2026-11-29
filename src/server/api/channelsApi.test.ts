import { inspect } from "node:util";
import { type NextApiRequest, type NextApiResponse } from "next";
import { describe, expect, it, vi } from "vitest";

import { getAllPlaylists } from "~/server/channelsQueries";
import { db } from "~/server/db";
import { channels } from "~/server/db/schema";
import { createChannel, updateChannel } from "./channelsApi";

const SHORT_NAME_ERROR = 'Short name must be non-empty and must not contain "/"';

const call = async (
  handler: (req: NextApiRequest, res: NextApiResponse) => unknown,
  req: { body: unknown; query?: Record<string, string> },
) => {
  const out: { status?: number; body?: unknown } = {};
  const res = {
    setHeader: () => res,
    status: (code: number) => {
      out.status = code;
      return res;
    },
    json: (body: unknown) => {
      out.body = body;
      return res;
    },
    end: () => res,
  };
  await handler(
    { query: {}, ...req } as unknown as NextApiRequest,
    res as unknown as NextApiResponse,
  );
  return out;
};

const channelFields = (shortName: string) => ({
  name: "Tai",
  shortName,
  description: "Tai chi",
  active: true,
  playlistId: "playlist-tai",
});

describe("channels api short name validation", () => {
  it.each(["", "   ", "tai/qi"])(
    "creating a channel with short name %j answers 400 and creates nothing",
    async (shortName) => {
      const response = await call(createChannel, {
        body: channelFields(shortName),
      });

      expect({
        response,
        stored: (await getAllPlaylists()).length,
      }).toEqual({
        response: { status: 400, body: { error: SHORT_NAME_ERROR } },
        stored: 0,
      });
    },
  );

  it.each(["", "   ", "tai/qi"])(
    "updating a channel to short name %j answers 400 and leaves it unchanged",
    async (shortName) => {
      await db.insert(channels).values({
        name: "Tai",
        shortName: "tai",
        playlistId: "playlist-tai",
        active: true,
      });
      const [channel] = await getAllPlaylists();

      const response = await call(updateChannel, {
        body: channelFields(shortName),
        query: { id: String(channel!.id) },
      });

      expect({
        response,
        stored: (await getAllPlaylists()).map((c) => c.shortName),
      }).toEqual({
        response: { status: 400, body: { error: SHORT_NAME_ERROR } },
        stored: ["tai"],
      });
    },
  );

  it("creating a channel with a valid short name still works", async () => {
    const response = await call(createChannel, {
      body: channelFields("tai"),
    });

    expect(response.status).toBe(200);
  });

  it("answers a database failure on update with a fixed 500 message and keeps query params out of the response and the logs", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await db.insert(channels).values({
      name: "Tai",
      shortName: "tai",
      playlistId: "playlist-tai",
      active: true,
    });
    const [channel] = await getAllPlaylists();

    const response = await call(updateChannel, {
      body: { ...channelFields("tai"), name: "n".repeat(300) },
      query: { id: String(channel!.id) },
    });

    const logs = inspect(logged.mock.calls, { depth: 6 });
    logged.mockRestore();
    expect(response).toEqual({
      status: 500,
      body: { error: "Internal Server Error" },
    });
    expect(logs).not.toMatch(/nnnnnnnnnn|params:|Failed query/);
  });

  it("answers a database failure on create with a fixed 500 message and keeps database text out of the response", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await call(createChannel, {
      body: channelFields("short-name-way-too-long"),
    });

    const logs = inspect(logged.mock.calls, { depth: 6 });
    logged.mockRestore();
    expect(response).toEqual({
      status: 500,
      body: { error: "Failed to create channel" },
    });
    expect(logs).not.toMatch(/short-name-way-too-long|params:|Failed query/);
  });
});
