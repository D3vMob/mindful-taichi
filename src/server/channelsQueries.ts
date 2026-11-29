import "server-only";

import { db } from "./db";

import {
  type InsertChannel,
  channels,
  type Channels,
  users,
} from "./db/schema";
import { eq, sql } from "drizzle-orm";

export async function getAllPlaylists() {
  const channels = await db.query.channels.findMany({
    orderBy: (channels, { asc }) => [asc(channels.createdAt)],
  });
  return channels;
}

export async function getChannelById(id: number) {
  const channel = await db.query.channels.findFirst({
    where: (model, { eq }) => eq(model.id, id),
  });
  return channel;
}

export async function createChannel(channel: InsertChannel) {
  const newChannel = await db.insert(channels).values(channel);
  return newChannel;
}

// Rewrites the Channel access of every User record that grants `oldShortName`
// as an exact "/"-separated token: replaced by `newShortName`, or removed when
// it is omitted. Empty segments are dropped.
function rewriteUsersChannelAccess(
  oldShortName: string,
  newShortName?: string,
) {
  const tokens = sql`string_to_array(${users.section}, '/')`;
  const rewritten =
    newShortName === undefined
      ? sql`array_remove(${tokens}, ${oldShortName})`
      : sql`array_replace(${tokens}, ${oldShortName}, ${newShortName})`;
  return db
    .update(users)
    .set({
      section: sql`array_to_string(array_remove(${rewritten}, ''), '/')`,
    })
    .where(sql`${oldShortName} = ANY(${tokens})`);
}

export async function updateChannel(
  channelId: number,
  changes: Partial<Omit<InsertChannel, "id" | "createdAt" | "updatedAt">>,
): Promise<Channels | undefined> {
  const current = await getChannelById(channelId);
  if (!current) return undefined;

  const updateChannelQuery = db
    .update(channels)
    .set(changes)
    .where(eq(channels.id, channelId))
    .returning();

  const renamed =
    changes.shortName !== undefined && changes.shortName !== current.shortName;

  if (!renamed) {
    const [updated] = await updateChannelQuery;
    return updated;
  }

  const rewriteChannelAccess = rewriteUsersChannelAccess(
    current.shortName,
    changes.shortName,
  );

  const [, updatedRows] = await db.batch([
    rewriteChannelAccess,
    updateChannelQuery,
  ]);
  return updatedRows[0];
}

export async function deleteChannel(
  channelId: number,
): Promise<Channels | undefined> {
  const current = await getChannelById(channelId);
  if (!current) return undefined;

  const [, deletedRows] = await db.batch([
    rewriteUsersChannelAccess(current.shortName),
    db.delete(channels).where(eq(channels.id, channelId)).returning(),
  ]);
  return deletedRows[0];
}

export async function activateChannel(channelId: number, activity: boolean) {
  const updatedChannel = await db
    .update(channels)
    .set({ active: !activity })
    .where(eq(channels.id, channelId))
    .returning();
  return updatedChannel;
}

export async function deactivateChannel(channelId: number) {
  const updatedChannel = await db
    .update(channels)
    .set({ active: false })
    .where(eq(channels.id, channelId))
    .returning();
  return updatedChannel;
}
