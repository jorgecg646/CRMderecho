import { z } from "zod";

export const CLIENT_STATUSES = ["activo", "potencial", "archivado"] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  activo: "Activo",
  potencial: "Potencial",
  archivado: "Archivado",
};

const optionalText = (max: number, label: string) =>
  z
    .string({ error: `${label} debe ser texto.` })
    .trim()
    .max(max, `${label} no puede superar los ${max} caracteres.`)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalEmail = z
  .string({ error: "El correo debe ser texto." })
  .trim()
  .max(200, "El correo es demasiado largo.")
  .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
    message: "Introduce un correo electrónico válido.",
  })
  .optional()
  .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null));

export const clientInputSchema = z.object({
  fullName: z
    .string({ error: "Introduce el nombre o razón social del cliente." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(200, "El nombre no puede superar los 200 caracteres."),
  taxId: optionalText(32, "El NIF/CIF"),
  email: optionalEmail,
  phone: optionalText(40, "El teléfono"),
  address: optionalText(300, "La dirección"),
  status: z.enum(CLIENT_STATUSES, { error: "Selecciona un estado válido." }).default("activo"),
  gdprConsent: z.boolean({ error: "Valor de RGPD inválido." }).default(false),
  notes: optionalText(2000, "Las notas"),
});

export const clientPatchSchema = z
  .object({
    fullName: z
      .string({ error: "El nombre debe ser texto." })
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(200, "El nombre no puede superar los 200 caracteres.")
      .optional(),
    taxId: optionalText(32, "El NIF/CIF"),
    email: optionalEmail,
    phone: optionalText(40, "El teléfono"),
    address: optionalText(300, "La dirección"),
    status: z.enum(CLIENT_STATUSES, { error: "Selecciona un estado válido." }).optional(),
    gdprConsent: z.boolean({ error: "Valor de RGPD inválido." }).optional(),
    notes: optionalText(2000, "Las notas"),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Indica al menos un campo para actualizar.",
  });

export const uuidSchema = z.string().uuid("Identificador no válido.");

export interface ClientFormValues {
  fullName: string;
  taxId: string;
  email: string;
  phone: string;
  address: string;
  status: ClientStatus;
  gdprConsent: boolean;
  notes: string;
}

export interface ClientRecord {
  id: string;
  fullName: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  status: ClientStatus;
  gdprConsent: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  casesCount?: number;
}
