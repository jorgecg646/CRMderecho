import type { DeadlinePriority } from "./validation/deadlines";

/**
 * Formateadores compartidos con instancias Intl cacheadas para evitar
 * recrear objetos de localización en cada render de tablas o tarjetas.
 */
const DATE_MEDIUM_FMT = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium" });
const DATE_TIME_FMT = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "medium",
  timeStyle: "short",
});
const SHORT_DATE_WITH_YEAR_FMT = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});
const SHORT_DATE_NO_YEAR_FMT = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
});
const TODAY_LABEL_FMT = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** Estilos compartidos para las insignias de prioridad de plazos. */
export const DEADLINE_PRIORITY_STYLES: Record<DeadlinePriority, string> = {
  baja: "bg-stone-100 text-stone-600",
  media: "bg-sky-50 text-sky-700",
  alta: "bg-amber-50 text-amber-800",
  urgente: "bg-red-50 text-red-700",
};

/** Formatea una fecha ISO (timestamp) en estilo medio español (ej. 23 dic 2026). */
export function formatDate(iso: string): string {
  try {
    return DATE_MEDIUM_FMT.format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Formatea una fecha ISO con hora corta para historiales y bitácoras. */
export function formatDateTime(iso: string): string {
  try {
    return DATE_TIME_FMT.format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * Formatea una fecha de calendario YYYY-MM-DD en hora local para evitar
 * desfases de un día provocados por conversiones UTC.
 */
export function formatShortDate(dateStr: string, includeYear = true): string {
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
    return includeYear
      ? SHORT_DATE_WITH_YEAR_FMT.format(dt)
      : SHORT_DATE_NO_YEAR_FMT.format(dt);
  } catch {
    return dateStr;
  }
}

/** Etiqueta legible de la fecha actual para la cabecera del panel principal. */
export function formatTodayLabel(): string {
  return TODAY_LABEL_FMT.format(new Date());
}
