import type { NextApiHandler, NextApiRequest, NextApiResponse } from "next";

export type ApiResult = { status?: number; body?: unknown };

// Returns a `post(token, body)` that calls a pages/api handler with a fake
// req/res, sending `token` as the Bearer ID token, and records what it answered.
export function postAs(handler: NextApiHandler) {
  return async function post(token: string, body: unknown) {
    const result: ApiResult = {};
    const res = {
      status(code: number) {
        result.status = code;
        return res;
      },
      json(payload: unknown) {
        result.body = payload;
        return res;
      },
      setHeader() {
        return res;
      },
      end() {
        return res;
      },
    } as unknown as NextApiResponse;
    const req = {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body,
    } as unknown as NextApiRequest;
    await handler(req, res);
    return result;
  };
}
