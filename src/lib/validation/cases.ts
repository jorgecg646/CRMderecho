import { z } from "zod";

export const CASE_JURISDICTIONS = [
  "civil",
  "penal",
  "laboral",
  "mercantil",
  "familia",
] as const;
export type CaseJurisdiction = (typeof CASE_JURISDICTIONS)[number];

export const CASE_JURISDICTION_LABELS: Record<CaseJurisdiction, string> = {
  civil: "Civil",
  penal: "Penal",
  laboral: "Laboral",
  mercantil: "Mercantil",
  familia: "Familia",
};

export const CASE_PHASES = [
  "estudio",
  "tramite",
  "vista",
  "sentencia",
  "cerrado",
] as const;
export type CasePhase = (typeof CASE_PHASES)[number];

export const CASE_PHASE_LABELS: Record<CasePhase, string> = {
  estudio: "Estudio",
  tramite: "Trámite",
  vista: "Vista",
  sentencia: "Sentencia",
  cerrado: "Cerrado",
};

const optionalText = (max: number, label: string) =>
  z
    .string({ error: `${label} debe ser texto.` })
    .trim()
    .max(max, `${label} no puede superar los ${max} caracteres.`)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalReferenceCode = z
  .string({ error: "El código de referencia debe ser texto." })
  .trim()
  .max(40, "El código de referencia es demasiado largo.")
  .refine(
    (v) => v === "" || /^[A-Za-z0-9][A-Za-z0-9/_-]{2,39}$/.test(v),
    {
      message: "Usa letras, números o guiones (ej. EXP-2026-001).",
    },
  )
  .optional()
  .transform((v) => (v && v.length > 0 ? v.toUpperCase() : null));

export const caseInputSchema = z.object({
  clientId: z
    .string({ error: "Selecciona un cliente para el expediente." })
    .uuid("Selecciona un cliente válido."),
  title: z
    .string({ error: "Introduce el título del expediente." })
    .trim()
    .min(3, "El título debe tener al menos 3 caracteres.")
    .max(200, "El título no puede superar los 200 caracteres."),
  referenceCode: optionalReferenceCode,
  courtNumber: optionalText(80, "El número de autos"),
  courtName: optionalText(160, "El juzgado u órgano judicial"),
  jurisdiction: z
    .enum(CASE_JURISDICTIONS, { error: "Selecciona una jurisdicción válida." })
    .default("civil"),
  oppositeParty: optionalText(200, "La parte contraria"),
  phase: z
    .enum(CASE_PHASES, { error: "Selecciona una fase procesal válida." })
    .default("estudio"),
  description: optionalText(4000, "La descripción"),
  aiMemory: optionalText(2000, "La memoria IA"),
});

export const casePatchSchema = z
  .object({
    clientId: z
      .string({ error: "Selecciona un cliente válido." })
      .uuid("Selecciona un cliente válido.")
      .optional(),
    title: z
      .string({ error: "El título debe ser texto." })
      .trim()
      .min(3, "El título debe tener al menos 3 caracteres.")
      .max(200, "El título no puede superar los 200 caracteres.")
      .optional(),
    referenceCode: optionalReferenceCode,
    courtNumber: optionalText(80, "El número de autos"),
    courtName: optionalText(160, "El juzgado u órgano judicial"),
    jurisdiction: z
      .enum(CASE_JURISDICTIONS, { error: "Selecciona una jurisdicción válida." })
      .optional(),
    oppositeParty: optionalText(200, "La parte contraria"),
    phase: z
      .enum(CASE_PHASES, { error: "Selecciona una fase procesal válida." })
      .optional(),
    description: optionalText(4000, "La descripción"),
    aiMemory: optionalText(2000, "La memoria IA"),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Indica al menos un campo para actualizar.",
  });

export type ValidatedCaseField =
  | "clientId"
  | "title"
  | "referenceCode"
  | "courtNumber"
  | "courtName"
  | "oppositeParty"
  | "description";

/**
 * Valida un único campo del formulario de expediente al salir o dejar de escribir.
 */
export function validateCaseField(field: ValidatedCaseField, value: string): string | null {
  const shape = caseInputSchema.shape[field];
  const result = shape.safeParse(value);
  if (result.success) return null;
  return result.error.issues[0]?.message ?? "Valor no válido.";
}

export const caseUuidSchema = z.string().uuid("Identificador de expediente no válido.");

export interface CaseFormValues {
  clientId: string;
  title: string;
  referenceCode: string;
  courtNumber: string;
  courtName: string;
  jurisdiction: CaseJurisdiction;
  oppositeParty: string;
  phase: CasePhase;
  description: string;
}

export interface CaseRecord {
  id: string;
  clientId: string;
  clientName?: string | null;
  clientTaxId?: string | null;
  clientEmail?: string | null;
  clientGdprConsent?: boolean | null;
  title: string;
  referenceCode: string;
  courtNumber: string | null;
  courtName: string | null;
  jurisdiction: CaseJurisdiction;
  oppositeParty: string | null;
  phase: CasePhase;
  description: string | null;
  aiMemory?: string | null;
  pendingDeadlinesCount?: number;
  documentsCount?: number;
  createdAt: string;
  updatedAt: string;
}
