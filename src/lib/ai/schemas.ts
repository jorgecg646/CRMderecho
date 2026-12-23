import { z } from "zod";
import type { AiAnalysis } from "../../db/schema";

export const AI_LIMITS = {
  maxPromptChars: 40_000,
  maxAssistantQuestionChars: 1_500,
  maxInlineFileBytes: 4 * 1024 * 1024, // 4 MB (límite de subida de Netlify Blobs)
  rateLimitMaxRequests: 15,
  rateLimitWindowMs: 60_000,
  defaultTimeoutMs: 25_000,
} as const;

export const aiAnalysisSchema: z.ZodType<AiAnalysis> = z.object({
  tipoDocumento: z.enum(["Demanda", "Notificación", "Contrato", "Otro"], {
    error: "Tipo de documento no reconocido.",
  }),
  resumen: z
    .string({ error: "El resumen debe ser texto." })
    .trim()
    .min(1, "El resumen no puede estar vacío.")
    .max(2_000, "El resumen supera la longitud máxima."),
  organoJudicial: z.string().trim().min(1).max(200).nullable(),
  numeroAutos: z.string().trim().min(1).max(120).nullable(),
  partes: z
    .array(
      z.object({
        nombre: z.string().trim().min(1).max(200),
        rol: z.enum(["Demandante", "Demandado"]),
      }),
    )
    .max(20),
  fechasClave: z
    .array(
      z.object({
        fecha: z.string().trim().min(1).max(60),
        descripcion: z.string().trim().min(1).max(300),
        citaLiteral: z.string().trim().min(1).max(360).nullable().optional(),
      }),
    )
    .max(20),
  accionesSugeridas: z.array(z.string().trim().min(1).max(300)).max(15),
});

export const aiAssistantReferenceSchema = z.object({
  tipo: z.enum(["cliente", "expediente", "plazo", "documento"]),
  etiqueta: z.string().trim().min(1).max(200),
  id: z.string().trim().min(1).max(80).nullable(),
});

export const aiAssistantResponseSchema = z.object({
  respuesta: z
    .string({ error: "La respuesta del asistente debe ser texto." })
    .trim()
    .min(1, "La respuesta del asistente no puede estar vacía.")
    .max(4_000),
  referencias: z.array(aiAssistantReferenceSchema).max(20),
  sinDatosSuficientes: z.boolean(),
});

export type AiAssistantResponse = z.infer<typeof aiAssistantResponseSchema>;

export const aiEmailDraftSchema = z.object({
  asunto: z.string().trim().min(1).max(180),
  cuerpo: z.string().trim().min(1).max(4_000),
});

export type AiEmailDraft = z.infer<typeof aiEmailDraftSchema>;
