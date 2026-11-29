import { describe, expect, it } from "vitest";

import {
  deleteChannel,
  getAllPlaylists,
  getChannelById,
  updateChannel,
} from "./channelsQueries";
import { db } from "./db";
import { channels } from "./db/schema";
import { createUser, getUserById } from "./usersQueries";

const makeUser = (uuid: string, section: string) => ({
  name: `Name ${uuid}`,
  surname: "Tester",
  role: "student",
  uuid,
  active: true,
  fav: [],
  email: `${uuid}@example.com`,
  section,
  createdAt: new Date("2024-01-01T00:00:00Z"),
  updatedAt: null,
});

describe("channels queries", () => {
  it("renaming a channel rewrites it in every User record's Channel access, matching whole short names only", async () => {
    await db.insert(channels).values({
      name: "Tai",
      shortName: "tai",
      playlistId: "playlist-tai",
      active: true,
    });
    const [channel] = await getAllPlaylists();

    await createUser(makeUser("u-only", "tai"));
    await createUser(makeUser("u-first", "tai/taichi"));
    await createUser(makeUser("u-mixed", "qigong/tai/taichi"));
    await createUser(makeUser("u-prefix", "taichi"));
    await createUser(makeUser("u-none", "qigong/yoga"));

    const updated = await updateChannel(channel!.id, { shortName: "qi" });

    const access = async (uuid: string) => (await getUserById(uuid))?.section;
    expect({
      channel: updated?.shortName,
      only: await access("u-only"),
      first: await access("u-first"),
      mixed: await access("u-mixed"),
      prefix: await access("u-prefix"),
      none: await access("u-none"),
    }).toEqual({
      channel: "qi",
      only: "qi",
      first: "qi/taichi",
      mixed: "qigong/qi/taichi",
      prefix: "taichi",
      none: "qigong/yoga",
    });
  });

  it("deleting a channel removes it from every User record's Channel access and leaves it well-formed", async () => {
    await db.insert(channels).values({
      name: "Tai",
      shortName: "tai",
      playlistId: "playlist-tai",
      active: true,
    });
    const [channel] = await getAllPlaylists();

    await createUser(makeUser("u-only", "tai"));
    await createUser(makeUser("u-first", "tai/taichi"));
    await createUser(makeUser("u-mixed", "qigong/tai/taichi"));
    await createUser(makeUser("u-prefix", "taichi"));
    await createUser(makeUser("u-malformed", "taichi//tai/"));
    await createUser(makeUser("u-none", "qigong/yoga"));

    const deleted = await deleteChannel(channel!.id);

    const access = async (uuid: string) => (await getUserById(uuid))?.section;
    expect({
      channel: deleted?.shortName,
      remaining: (await getAllPlaylists()).length,
      only: await access("u-only"),
      first: await access("u-first"),
      mixed: await access("u-mixed"),
      prefix: await access("u-prefix"),
      malformed: await access("u-malformed"),
      none: await access("u-none"),
    }).toEqual({
      channel: "tai",
      remaining: 0,
      only: "",
      first: "taichi",
      mixed: "qigong/taichi",
      prefix: "taichi",
      malformed: "taichi",
      none: "qigong/yoga",
    });
  });

  it("a rename the channel table rejects leaves the Channel and every User record's Channel access unchanged", async () => {
    await db.insert(channels).values({
      name: "Tai",
      shortName: "tai",
      playlistId: "playlist-tai",
      active: true,
    });
    const [channel] = await getAllPlaylists();

    await createUser(makeUser("u-only", "tai"));
    await createUser(makeUser("u-mixed", "qigong/tai/taichi"));

    await expect(
      updateChannel(channel!.id, { shortName: "name-too-long-for-column" }),
    ).rejects.toThrow();

    const access = async (uuid: string) => (await getUserById(uuid))?.section;
    expect({
      channel: (await getChannelById(channel!.id))?.shortName,
      only: await access("u-only"),
      mixed: await access("u-mixed"),
    }).toEqual({ channel: "tai", only: "tai", mixed: "qigong/tai/taichi" });
  });

  it("editing a channel without changing its short name leaves every User record's Channel access untouched", async () => {
    await db.insert(channels).values({
      name: "Tai",
      shortName: "tai",
      playlistId: "playlist-tai",
      active: true,
    });
    const [channel] = await getAllPlaylists();
    await createUser(makeUser("u-mixed", "qigong//tai/"));

    const renamedOnly = await updateChannel(channel!.id, { name: "Tai Chi" });
    const sameShortName = await updateChannel(channel!.id, {
      shortName: "tai",
    });

    expect({
      name: renamedOnly?.name,
      shortName: sameShortName?.shortName,
      mixed: (await getUserById("u-mixed"))?.section,
    }).toEqual({ name: "Tai Chi", shortName: "tai", mixed: "qigong//tai/" });
  });

  it("updating or deleting a channel that does not exist returns undefined and touches nothing", async () => {
    await createUser(makeUser("u-mixed", "qigong/tai"));

    const updated = await updateChannel(9999, { shortName: "qi" });
    const deleted = await deleteChannel(9999);

    expect({
      updated,
      deleted,
      mixed: (await getUserById("u-mixed"))?.section,
    }).toEqual({ updated: undefined, deleted: undefined, mixed: "qigong/tai" });
  });
});
