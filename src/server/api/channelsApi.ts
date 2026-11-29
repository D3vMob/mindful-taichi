import { eq } from "drizzle-orm";
import { type NextApiRequest, type NextApiResponse } from "next";
import { db } from "~/server/db";
import { errorReason } from "~/server/db/error-reason";
import { channels, type InsertChannel } from "~/server/db/schema";
import {
  deleteChannel as deleteChannelQuery,
  updateChannel as updateChannelQuery,
} from "~/server/channelsQueries";

const isChannelId = (id: unknown): id is string =>
  typeof id === "string" && id !== "" && Number.isInteger(Number(id));

const SHORT_NAME_ERROR = 'Short name must be non-empty and must not contain "/"';

export const isValidShortName = (shortName: unknown): shortName is string =>
  typeof shortName === "string" &&
  shortName.trim() !== "" &&
  !shortName.includes("/");

export const createChannel = async (
  req: NextApiRequest,
  res: NextApiResponse,
) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); // Allow all origins
  res.setHeader("Access-Control-Allow-Methods", "POST");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  const { name, shortName, description, active, playlistId } =
    req.body as InsertChannel;

  if (shortName !== undefined && !isValidShortName(shortName)) {
    return res.status(400).json({ error: SHORT_NAME_ERROR });
  }

  if (!name || !shortName || !description || !active || !playlistId) {
    return res.status(400).json({ error: "All fields are required" });
  }

  try {
    const result = await db
      .insert(channels)
      .values({ name, shortName, description, active, playlistId })
      .returning();
    res.status(200).json({ message: "Channel created successfully", result });
  } catch (error) {
    console.error("Failed to create channel:", errorReason(error));
    res.status(500).json({ error: "Failed to create channel" });
  }
};

export const updateChannel = async (
  req: NextApiRequest,
  res: NextApiResponse,
) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); // Allow all origins
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  const { id } = req.query;
  const { name, shortName, description, active, playlistId } =
    req.body as InsertChannel;

  if (!isChannelId(id)) {
    return res.status(400).json({ error: "Valid channel ID is required" });
  }

  if (shortName !== undefined && !isValidShortName(shortName)) {
    return res.status(400).json({ error: SHORT_NAME_ERROR });
  }

  try {
    const updated = await updateChannelQuery(Number(id), {
      name,
      shortName,
      description,
      active,
      playlistId,
    });

    if (!updated) {
      return res.status(404).json({ error: "Channel not found" });
    }

    const result = [updated];
    res.status(200).json({ message: "Channel updated successfully", result });
  } catch (error) {
    console.error("Error updating channel:", errorReason(error));
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getChannelById = async (
  req: NextApiRequest,
  res: NextApiResponse,
) => {
  const { id } = req.query;

  if (!id || typeof id !== "string") {
    return res.status(400).json({ error: "Valid channel ID is required" });
  }

  try {
    const channel = await db.query.channels.findFirst({
      where: eq(channels.id, Number(id)),
    });

    if (!channel) {
      return res.status(404).json({ error: "Channel not found" });
    }

    res.status(200).json({ channel });
  } catch (error) {
    console.error("Error fetching channel by ID:", errorReason(error));
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const deleteChannel = async (
  req: NextApiRequest,
  res: NextApiResponse,
) => {
  const { id } = req.query;

  if (!isChannelId(id)) {
    return res.status(400).json({ error: "Valid channel ID is required" });
  }

  try {
    const channel = await deleteChannelQuery(Number(id));

    if (!channel) {
      return res.status(404).json({ error: "Channel not found" });
    }

    res.status(200).json({ channel });
  } catch (error) {
    console.error("Error deleting channel:", errorReason(error));
    res.status(500).json({ error: "Internal Server Error" });
  }
};
