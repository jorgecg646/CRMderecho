import { GoogleGenAI, type ContentListUnion } from "@google/genai";
import type { z } from "zod";
import { AiServiceError, normalizeAiError } from "./errors";
import { AI_LIMITS } from "./schemas";

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

// Límite básico en memoria por usuario (protege instancias cálidas en Netlify Functions)
const rateBuckets = new Map<string, number[]>();

export function checkAiRateLimit(userId: string): void {
  const now = Date.now();
  const windowStart = now - AI_LIMITS.rateLimitWindowMs;
  const previous = (rateBuckets.get(userId) ?? []).filter((ts) => ts > windowStart);

  if (previous.length >= AI_LIMITS.rateLimitMaxRequests) {
    rateBuckets.set(userId, previous);
    throw new AiServiceError(
      "RATE_LIMIT",
      "Has realizado varias consultas de IA seguidas. Espera un minuto antes de continuar.",
      429,
    );
  }

  previous.push(now);
  rateBuckets.set(userId, previous);
}

export function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new AiServiceError(
      "MISSING_KEY",
      "Falta configurar GEMINI_API_KEY en las variables de entorno del servidor.",
      503,
    );
  }
  return key;
}

export function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({ apiKey: getGeminiApiKey() });
}

export function extractJsonFromModelText(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new AiServiceError(
      "INVALID_OUTPUT",
      "El modelo de IA devolvió una respuesta vacía.",
      502,
    );
  }

  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    // Intento secundario: extraer el primer bloque {...} si vino rodeado de texto
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      } catch {
        // Sigue al error legible inferior
      }
    }
    throw new AiServiceError(
      "INVALID_OUTPUT",
      "La respuesta de la IA no tenía un formato JSON válido.",
      502,
    );
  }
}

export interface GenerateStructuredOptions<T> {
  schema: z.ZodType<T>;
  systemInstruction: string;
  contents: ContentListUnion;
  userId?: string;
  model?: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  temperature?: number;
}

export async function generateStructuredJson<T>(
  options: GenerateStructuredOptions<T>,
): Promise<{ data: T; model: string }> {
  if (options.userId) {
    checkAiRateLimit(options.userId);
  }

  if (typeof options.contents === "string" && options.contents.length > AI_LIMITS.maxPromptChars) {
    throw new AiServiceError(
      "INVALID_INPUT",
      "El texto enviado a la IA supera el tamaño máximo permitido.",
      400,
    );
  }

  const client = getGeminiClient();
  const model = options.model?.trim() || DEFAULT_GEMINI_MODEL;
  const timeoutMs = options.timeoutMs ?? AI_LIMITS.defaultTimeoutMs;
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      const requestPromise = client.models.generateContent({
        model,
        contents: options.contents,
        config: {
          systemInstruction: options.systemInstruction,
          responseMimeType: "application/json",
          temperature: options.temperature ?? 0.2,
          maxOutputTokens: options.maxOutputTokens ?? 2048,
          abortSignal: controller.signal,
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          controller.abort();
          reject(new Error("Request timeout"));
        }, timeoutMs);
      });

      const response = await Promise.race([requestPromise, timeoutPromise]);
      const text = response.text ?? "";
      const parsedJson = extractJsonFromModelText(text);
      const validated = options.schema.safeParse(parsedJson);

      if (!validated.success) {
        throw new AiServiceError(
          "INVALID_OUTPUT",
          "La respuesta de la IA no cumplió la estructura esperada. Inténtalo de nuevo.",
          502,
        );
      }

      return { data: validated.data, model };
    } catch (err) {
      const rawStatus =
        err && typeof err === "object" && "status" in err
          ? (err as { status?: unknown }).status
          : undefined;
      const rawMsg = err instanceof Error ? err.message.toLowerCase() : "";
      const isTransient503 =
        rawStatus === 503 ||
        rawMsg.includes("503") ||
        rawMsg.includes("unavailable") ||
        rawMsg.includes("overloaded");

      if (isTransient503 && attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      throw normalizeAiError(err);
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
    }
  }

  throw new AiServiceError(
    "UPSTREAM_ERROR",
    "No se pudo completar la consulta con el servicio de IA. Inténtalo de nuevo más tarde.",
    502,
  );
}
