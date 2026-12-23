import type { Config } from "@netlify/functions";
import { buildClearSessionCookie } from "../../src/lib/auth-server";
import { jsonResponse, methodNotAllowed } from "../../src/lib/http";

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return methodNotAllowed(["POST"]);
  }

  return jsonResponse(
    { ok: true },
    {
      status: 200,
      headers: {
        "Set-Cookie": buildClearSessionCookie(req),
      },
    },
  );
}

export const config: Config = {
  path: "/api/auth/logout",
};
