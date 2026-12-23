export type AiErrorCode =
  | "MISSING_KEY"
  | "RATE_LIMIT"
  | "INVALID_INPUT"
  | "TIMEOUT"
  | "INVALID_OUTPUT"
  | "UPSTREAM_ERROR";

export class AiServiceError extends Error {
  code: AiErrorCode;
  status: number;

  constructor(code: AiErrorCode, message: string, status = 500) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.status = status;
  }
}

export function normalizeAiError(err: unknown): AiServiceError {
  if (err instanceof AiServiceError) {
    return err;
  }

  const rawMsg = err instanceof Error ? err.message : String(err ?? "");
  const lower = rawMsg.toLowerCase();
  const numericStatus =
    err && typeof err === "object" && "status" in err && typeof (err as { status: unknown }).status === "number"
      ? (err as { status: number }).status
      : undefined;

  if (lower.includes("timeout") || lower.includes("aborted") || lower.includes("timed out")) {
    return new AiServiceError(
      "TIMEOUT",
      "El servicio de IA ha tardado demasiado en responder. Inténtalo de nuevo.",
      504,
    );
  }

  if (
    numericStatus === 429 ||
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted")
  ) {
    return new AiServiceError(
      "RATE_LIMIT",
      "Se ha superado temporalmente el límite de uso de Gemini. Espera unos segundos e inténtalo de nuevo.",
      429,
    );
  }

  if (
    numericStatus === 401 ||
    numericStatus === 403 ||
    lower.includes("api_key") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthenticated")
  ) {
    return new AiServiceError(
      "MISSING_KEY",
      "La clave de Gemini no es válida o no tiene permisos. Revisa GEMINI_API_KEY en el entorno.",
      502,
    );
  }

  if (numericStatus === 404 || lower.includes("not found") || lower.includes("no longer available")) {
    return new AiServiceError(
      "UPSTREAM_ERROR",
      "El modelo de IA configurado no está disponible. Revisa la variable GEMINI_MODEL o usa el modelo por defecto.",
      502,
    );
  }

  return new AiServiceError(
    "UPSTREAM_ERROR",
    "No se pudo completar la consulta con el servicio de IA. Inténtalo de nuevo más tarde.",
    502,
  );
}
