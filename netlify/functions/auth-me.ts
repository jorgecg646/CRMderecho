import type { Config } from "@netlify/functions";
import { requireSession } from "../../src/lib/auth-server";
import { jsonResponse, methodNotAllowed } from "../../src/lib/http";

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "GET") {
    return methodNotAllowed(["GET"]);
  }

  const auth = await requireSession(req);
  if (auth.response) {
    return auth.response;
  }

  return jsonResponse({ user: auth.session }, { status: 200 });
}

export const config: Config = {
  path: "/api/auth/me",
};
