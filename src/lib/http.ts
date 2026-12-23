/** Utilidades HTTP compartidas por todas las Netlify Functions. */

export function jsonResponse(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json; charset=utf-8");
  }
  if (!headers.has("Cache-Control")) {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(JSON.stringify(data), {
    ...init,
    headers,
  });
}

export function errorResponse(
  message: string,
  status: number,
  extra?: Record<string, unknown>,
): Response {
  return jsonResponse({ error: message, ...extra }, { status });
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return true;
  }
}

export function methodNotAllowed(allowed: string[]): Response {
  return new Response(JSON.stringify({ error: "Método no permitido." }), {
    status: 405,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      Allow: allowed.join(", "),
    },
  });
}

/**
 * Extrae el parámetro :id de la ruta usando primero Netlify Context
 * y, como respaldo, la expresión regular sobre pathname (útil en netlify dev).
 */
export function extractRouteId(
  req: Request,
  params: Record<string, string> | undefined,
  pattern: RegExp,
): string | null {
  const paramId = params?.id;
  if (paramId) return paramId;
  const match = new URL(req.url).pathname.match(pattern);
  return match ? decodeURIComponent(match[1]) : null;
}

/** Extrae el código SQLSTATE de PostgreSQL (incluyendo errores envueltos en cause). */
export function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as { code?: unknown; cause?: { code?: unknown } };
  if (typeof record.code === "string") return record.code;
  if (record.cause && typeof record.cause.code === "string") return record.cause.code;
  return undefined;
}
