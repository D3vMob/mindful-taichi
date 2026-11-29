import { type NextApiRequest, type NextApiResponse } from "next";
import { createChannel, getChannelById, updateChannel } from "~/server/api/channelsApi";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "POST") {
    return createChannel(req, res);
  } else if (req.method === "PUT") {
    return updateChannel(req, res);
  } else if (req.method === "GET") {
    return getChannelById(req, res);
  } else {
    res.setHeader("Allow", ["POST", "PUT", "GET"]);
    res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}
