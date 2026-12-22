import { z } from "zod";

export const CLIENT_STATUSES = ["activo", "potencial", "archivado"] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  activo: "Activo",
  potencial: "Potencial",
  archivado: "Archivado",
};

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
const CIF_CONTROL_LETTERS = "JABCDEFGHI";

/**
 * Valida NIF (DNI), NIE y CIF españoles comprobando formato y letra/dígito de control.
 */
export function isValidSpanishTaxId(raw: string): boolean {
  const value = raw.toUpperCase().replace(/[\s-]/g, "");
  if (!value) return true;

  // DNI: 8 dígitos + letra de control
  if (/^\d{8}[A-Z]$/.test(value)) {
    const num = Number.parseInt(value.slice(0, 8), 10);
    return value[8] === DNI_LETTERS[num % 23];
  }

  // NIE: X/Y/Z + 7 dígitos + letra de control
  if (/^[XYZ]\d{7}[A-Z]$/.test(value)) {
    const prefixMap: Record<string, string> = { X: "0", Y: "1", Z: "2" };
    const num = Number.parseInt(`${prefixMap[value[0]]}${value.slice(1, 8)}`, 10);
    return value[8] === DNI_LETTERS[num % 23];
  }

  // CIF: letra entidad + 7 dígitos + dígito/letra de control
  if (/^[ABCDEFGHJKLMNPQRSUVW]\d{7}[0-9A-J]$/.test(value)) {
    const first = value[0];
    const digits = value.slice(1, 8);
    const control = value[8];

    let sumEven = 0;
    let sumOdd = 0;
    for (let i = 0; i < digits.length; i++) {
      const n = Number.parseInt(digits[i], 10);
      if (i % 2 === 1) {
        sumEven += n;
      } else {
        const doubled = n * 2;
        sumOdd += Math.floor(doubled / 10) + (doubled % 10);
      }
    }
    const total = sumEven + sumOdd;
    const expectedDigit = (10 - (total % 10)) % 10;
    const expectedLetter = CIF_CONTROL_LETTERS[expectedDigit];

    if ("KPQS".includes(first) || "NW".includes(first)) {
      return control === expectedLetter;
    }
    if ("ABEH".includes(first)) {
      return control === String(expectedDigit);
    }
    return control === String(expectedDigit) || control === expectedLetter;
  }

  return false;
}

/**
 * Valida teléfono español (9 dígitos que empiecen por 6/7/8/9, con o sin +34)
 * o teléfono internacional con prefijo + (7 a 15 dígitos). Rechaza letras.
 */
export function isValidPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) return false;

  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    if (digits.startsWith("34")) {
      return /^34[6789]\d{8}$/.test(digits);
    }
    return digits.length >= 7 && digits.length <= 15;
  }

  if (digits.length === 9) {
    return /^[6789]\d{8}$/.test(digits);
  }
  if (digits.length === 11 && digits.startsWith("34")) {
    return /^34[6789]\d{8}$/.test(digits);
  }
  return false;
}

const optionalText = (max: number, label: string) =>
  z
    .string({ error: `${label} debe ser texto.` })
    .trim()
    .max(max, `${label} no puede superar los ${max} caracteres.`)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalTaxId = z
  .string({ error: "El NIF/CIF debe ser texto." })
  .trim()
  .max(32, "El NIF/CIF es demasiado largo.")
  .refine((v) => v === "" || isValidSpanishTaxId(v), {
    message: "NIF/NIE/CIF no válido. Revisa el formato y la letra o dígito de control.",
  })
  .optional()
  .transform((v) => (v && v.length > 0 ? v.toUpperCase().replace(/[\s-]/g, "") : null));

const optionalEmail = z
  .string({ error: "El correo debe ser texto." })
  .trim()
  .max(200, "El correo es demasiado largo.")
  .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), {
    message: "Introduce un correo electrónico válido (ej. cliente@ejemplo.es).",
  })
  .optional()
  .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null));

const optionalPhone = z
  .string({ error: "El teléfono debe ser texto." })
  .trim()
  .max(40, "El teléfono es demasiado largo.")
  .refine((v) => v === "" || isValidPhone(v), {
    message: "Introduce un teléfono válido (ej. 612 345 678 o +34 954 123 456).",
  })
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null));

export const clientInputSchema = z.object({
  fullName: z
    .string({ error: "Introduce el nombre o razón social del cliente." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(200, "El nombre no puede superar los 200 caracteres."),
  taxId: optionalTaxId,
  email: optionalEmail,
  phone: optionalPhone,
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
    taxId: optionalTaxId,
    email: optionalEmail,
    phone: optionalPhone,
    address: optionalText(300, "La dirección"),
    status: z.enum(CLIENT_STATUSES, { error: "Selecciona un estado válido." }).optional(),
    gdprConsent: z.boolean({ error: "Valor de RGPD inválido." }).optional(),
    notes: optionalText(2000, "Las notas"),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Indica al menos un campo para actualizar.",
  });

export type ValidatedClientField = "fullName" | "taxId" | "email" | "phone" | "address" | "notes";

/**
 * Valida un único campo del formulario para mostrar errores al salir o dejar de escribir.
 */
export function validateClientField(field: ValidatedClientField, value: string): string | null {
  const shape = clientInputSchema.shape[field];
  const result = shape.safeParse(value);
  if (result.success) return null;
  return result.error.issues[0]?.message ?? "Valor no válido.";
}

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
