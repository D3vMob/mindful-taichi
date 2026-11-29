import { type NextApiRequest, type NextApiResponse } from "next";
import { deleteChannel, getChannelById, updateChannel } from "~/server/api/channelsApi";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "GET") {
    return getChannelById(req, res);
  } else if (req.method === "PUT") {
    return updateChannel(req, res);
  } else if (req.method === "DELETE") {
    return deleteChannel(req, res);
  }
  res.setHeader("Allow", ["GET", "PUT", "DELETE"]);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}
