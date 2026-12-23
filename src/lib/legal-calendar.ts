/**
 * Utilidades de calendario procesal español (LEC) y exportación iCalendar (.ics).
 * Nota: contempla días inhábiles generales estatales (fines de semana, agosto,
 * periodo inhábil navideño del 24 dic al 6 ene y festivos nacionales fijos).
 * Los festivos autonómicos/locales y Semana Santa deben verificarse en cada partido judicial.
 */

const FIXED_NATIONAL_HOLIDAYS = new Set([
  "01-01", // Año Nuevo
  "01-06", // Reyes
  "05-01", // Fiesta del Trabajo
  "08-15", // Asunción
  "10-12", // Fiesta Nacional de España
  "11-01", // Todos los Santos
  "12-06", // Día de la Constitución
  "12-08", // Inmaculada Concepción
  "12-25", // Navidad
]);

function parseLocalDate(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== y ||
    dt.getMonth() !== (m ?? 1) - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function formatIsoDateLocal(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getNonWorkingReason(dt: Date): string | null {
  const dow = dt.getDay();
  if (dow === 0 || dow === 6) return "fin de semana";

  const month = dt.getMonth() + 1;
  const day = dt.getDate();
  if (month === 8) return "agosto inhábil (art. 183 LOPJ)";
  if ((month === 12 && day >= 24) || (month === 1 && day <= 6)) {
    return "periodo inhábil navideño (LOPJ)";
  }

  const mmdd = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (FIXED_NATIONAL_HOLIDAYS.has(mmdd)) return "festivo nacional";

  return null;
}

export function isJudicialWorkingDay(dt: Date): boolean {
  return getNonWorkingReason(dt) === null;
}

export interface LecDeadlineCalculation {
  dueDate: string;
  graceDate: string;
  skippedDays: number;
  skippedAugustOrChristmas: boolean;
}

/**
 * Calcula una fecha límite en días hábiles judiciales a partir de la fecha de notificación.
 * El cómputo comienza el día siguiente a la notificación (art. 133.1 LEC).
 * También calcula el día de gracia hasta las 15:00 h (art. 135.5 LEC).
 */
export function calculateLecDeadline(
  notificationDateStr: string,
  businessDays: number,
): LecDeadlineCalculation | null {
  const start = parseLocalDate(notificationDateStr);
  const days = Math.floor(businessDays);
  if (!start || !Number.isFinite(days) || days < 1 || days > 365) return null;

  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  let counted = 0;
  let skippedDays = 0;
  let skippedAugustOrChristmas = false;

  while (counted < days) {
    cursor.setDate(cursor.getDate() + 1);
    const reason = getNonWorkingReason(cursor);
    if (reason === null) {
      counted += 1;
    } else {
      skippedDays += 1;
      if (reason.includes("agosto") || reason.includes("navideño")) {
        skippedAugustOrChristmas = true;
      }
    }
  }

  const dueDate = formatIsoDateLocal(cursor);

  const graceCursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
  do {
    graceCursor.setDate(graceCursor.getDate() + 1);
  } while (!isJudicialWorkingDay(graceCursor));

  return {
    dueDate,
    graceDate: formatIsoDateLocal(graceCursor),
    skippedDays,
    skippedAugustOrChristmas,
  };
}

export interface IcsDeadlineEvent {
  uid: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  description?: string;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function toIcsDateCompact(dateStr: string): string {
  return dateStr.replace(/-/g, "");
}

function nextDayIso(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  if (!dt) return dateStr;
  dt.setDate(dt.getDate() + 1);
  return formatIsoDateLocal(dt);
}

function formatUtcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function buildIcsContent(events: IcsDeadlineEvent[]): string {
  const dtStamp = formatUtcStamp(new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LexDespacho//CRM Juridico//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const ev of events) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ev.dueDate)) continue;
    const dtStart = toIcsDateCompact(ev.dueDate);
    const dtEnd = toIcsDateCompact(nextDayIso(ev.dueDate));
    const safeUid = ev.uid.replace(/[^A-Za-z0-9@._-]/g, "");

    lines.push(
      "BEGIN:VEVENT",
      `UID:${safeUid}@lexdespacho.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(ev.title)}`,
    );

    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    }

    lines.push(
      "BEGIN:VALARM",
      "TRIGGER:-P1D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(`Recordatorio de plazo: ${ev.title}`)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function downloadIcsFile(filename: string, events: IcsDeadlineEvent[]): void {
  if (events.length === 0) return;
  const content = buildIcsContent(events);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
