import { z } from "zod";

export const DEADLINE_PRIORITIES = ["baja", "media", "alta", "urgente"] as const;
export type DeadlinePriority = (typeof DEADLINE_PRIORITIES)[number];

export const DEADLINE_PRIORITY_LABELS: Record<DeadlinePriority, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  urgente: "Urgente",
};

export const DEADLINE_STATUSES = ["pendiente", "hecha"] as const;
export type DeadlineStatus = (typeof DEADLINE_STATUSES)[number];

export const DEADLINE_STATUS_LABELS: Record<DeadlineStatus, string> = {
  pendiente: "Pendiente",
  hecha: "Hecha",
};

const dateStringSchema = z
  .string({ error: "Indica la fecha límite del plazo." })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Introduce una fecha válida (AAAA-MM-DD).")
  .refine((val) => {
    const parsed = new Date(`${val}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === val;
  }, "La fecha indicada no existe en el calendario.");

export const deadlineInputSchema = z.object({
  caseId: z
    .string({ error: "Selecciona un expediente válido." })
    .uuid("Identificador de expediente no válido."),
  title: z
    .string({ error: "Introduce una descripción para el plazo." })
    .trim()
    .min(3, "El título del plazo debe tener al menos 3 caracteres.")
    .max(200, "El título del plazo no puede superar los 200 caracteres."),
  dueDate: dateStringSchema,
  priority: z
    .enum(DEADLINE_PRIORITIES, { error: "Selecciona una prioridad válida." })
    .default("media"),
  status: z
    .enum(DEADLINE_STATUSES, { error: "Selecciona un estado válido." })
    .default("pendiente"),
});

export const deadlinePatchSchema = z
  .object({
    title: z
      .string({ error: "El título debe ser texto." })
      .trim()
      .min(3, "El título del plazo debe tener al menos 3 caracteres.")
      .max(200, "El título del plazo no puede superar los 200 caracteres.")
      .optional(),
    dueDate: dateStringSchema.optional(),
    priority: z
      .enum(DEADLINE_PRIORITIES, { error: "Selecciona una prioridad válida." })
      .optional(),
    status: z
      .enum(DEADLINE_STATUSES, { error: "Selecciona un estado válido." })
      .optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Indica al menos un campo para actualizar.",
  });

export const caseEventInputSchema = z.object({
  body: z
    .string({ error: "Describe la actuación realizada." })
    .trim()
    .min(2, "La actuación debe tener al menos 2 caracteres.")
    .max(2000, "La actuación no puede superar los 2000 caracteres."),
});

export interface DeadlineRecord {
  id: string;
  caseId: string;
  caseTitle?: string | null;
  caseReferenceCode?: string | null;
  clientId?: string | null;
  clientName?: string | null;
  title: string;
  dueDate: string;
  priority: DeadlinePriority;
  status: DeadlineStatus;
  createdAt: string;
}

export interface CaseEventRecord {
  id: string;
  caseId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

/**
 * Calcula cuántos días naturales quedan hasta una fecha YYYY-MM-DD respecto a hoy (local).
 * Valores negativos indican plazo vencido.
 */
export function daysUntilDate(dateStr: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = dateStr.split("-").map(Number);
  const target = new Date(y, (m ?? 1) - 1, d ?? 1);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}
