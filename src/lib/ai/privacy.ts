export interface MaskPersonalDataResult {
  maskedText: string;
  counts: {
    taxIds: number;
    emails: number;
    phones: number;
    total: number;
  };
}

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const SPANISH_TAX_ID_RE = /\b(?:[XYZ]\d{7}[A-Z]|\d{8}[A-Z]|[ABCDEFGHJKLMNPQRSUVW]\d{7}[0-9A-J])\b/gi;
const PHONE_RE = /(?:\+34[\s.-]?)?(?:\b[6789]\d{2}[\s.-]?\d{3}[\s.-]?\d{3}\b|\b[6789]\d{2}[\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{2}\b)/g;

/**
 * Enmascara NIF/NIE/CIF españoles, correos electrónicos y teléfonos en texto plano
 * antes de enviarlo al modelo de IA.
 */
export function maskPersonalData(input: string): MaskPersonalDataResult {
  let emails = 0;
  let taxIds = 0;
  let phones = 0;

  let maskedText = input.replace(EMAIL_RE, () => {
    emails += 1;
    return "[CORREO OCULTO]";
  });

  maskedText = maskedText.replace(SPANISH_TAX_ID_RE, () => {
    taxIds += 1;
    return "[NIF/CIF OCULTO]";
  });

  maskedText = maskedText.replace(PHONE_RE, () => {
    phones += 1;
    return "[TELÉFONO OCULTO]";
  });

  return {
    maskedText,
    counts: {
      taxIds,
      emails,
      phones,
      total: taxIds + emails + phones,
    },
  };
}
