import {
  Calculator,
  CalendarClock,
  CalendarPlus,
  Check,
  Download,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "../lib/api";
import { notifyDeadlinesChanged } from "../lib/deadlines-events";
import {
  calculateLecDeadline,
  downloadIcsFile,
  formatIsoDateLocal,
} from "../lib/legal-calendar";
import {
  DEADLINE_PRIORITIES,
  DEADLINE_PRIORITY_LABELS,
  daysUntilDate,
  type DeadlinePriority,
  type DeadlineRecord,
} from "../lib/validation/deadlines";

interface CaseDeadlinesPanelProps {
  caseId: string;
}

const PRIORITY_STYLES: Record<DeadlinePriority, string> = {
  baja: "bg-stone-100 text-stone-600",
  media: "bg-sky-50 text-sky-700",
  alta: "bg-amber-50 text-amber-800",
  urgente: "bg-red-50 text-red-700",
};

function formatShortDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Intl.DateTimeFormat("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(y, (m ?? 1) - 1, d ?? 1));
  } catch {
    return dateStr;
  }
}

export function CaseDeadlinesPanel({ caseId }: CaseDeadlinesPanelProps) {
  const [deadlines, setDeadlines] = useState<DeadlineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [showLecCalc, setShowLecCalc] = useState(false);
  const [notifDate, setNotifDate] = useState(() => formatIsoDateLocal(new Date()));
  const [businessDays, setBusinessDays] = useState(20);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<DeadlinePriority>("media");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const lecResult = useMemo(
    () => (showLecCalc ? calculateLecDeadline(notifDate, businessDays) : null),
    [showLecCalc, notifDate, businessDays],
  );

  const loadDeadlines = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ deadlines: DeadlineRecord[] }>(
        `/api/plazos?caseId=${caseId}`,
      );
      setDeadlines(data.deadlines);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron cargar los plazos.");
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    void loadDeadlines();
  }, [loadDeadlines]);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (title.trim().length < 3 || !dueDate) {
      setError("Indica el concepto (mín. 3 caracteres) y la fecha límite.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await apiRequest<{ deadline: DeadlineRecord }>("/api/plazos", {
        method: "POST",
        body: JSON.stringify({
          caseId,
          title: title.trim(),
          dueDate,
          priority,
        }),
      });
      setTitle("");
      setDueDate("");
      setPriority("media");
      setShowForm(false);
      await loadDeadlines();
      notifyDeadlinesChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar el plazo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item: DeadlineRecord) {
    setBusyId(item.id);
    setError(null);
    const nextStatus = item.status === "pendiente" ? "hecha" : "pendiente";
    try {
      await apiRequest<{ deadline: DeadlineRecord }>(`/api/plazos/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadDeadlines();
      notifyDeadlinesChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo actualizar el plazo.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: DeadlineRecord) {
    setBusyId(item.id);
    setError(null);
    try {
      await apiRequest<{ ok: boolean }>(`/api/plazos/${item.id}`, {
        method: "DELETE",
      });
      setDeadlines((prev) => prev.filter((d) => d.id !== item.id));
      notifyDeadlinesChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo eliminar el plazo.");
    } finally {
      setBusyId(null);
    }
  }

  const pendingDeadlines = deadlines.filter((d) => d.status === "pendiente");
  const pendingCount = pendingDeadlines.length;

  function handleExportSingleIcs(item: DeadlineRecord) {
    const safeTitle = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    downloadIcsFile(`plazo-${safeTitle || "expediente"}.ics`, [
      {
        uid: item.id,
        title: item.caseReferenceCode ? `[${item.caseReferenceCode}] ${item.title}` : item.title,
        dueDate: item.dueDate,
        description: `Prioridad: ${DEADLINE_PRIORITY_LABELS[item.priority]}. Exportado desde LexDespacho.`,
      },
    ]);
  }

  function handleExportAllPendingIcs() {
    downloadIcsFile(
      `plazos-${caseId.slice(0, 8)}.ics`,
      pendingDeadlines.map((item) => ({
        uid: item.id,
        title: item.caseReferenceCode ? `[${item.caseReferenceCode}] ${item.title}` : item.title,
        dueDate: item.dueDate,
        description: `Prioridad: ${DEADLINE_PRIORITY_LABELS[item.priority]}. Exportado desde LexDespacho.`,
      })),
    );
  }

  return (
    <div className="print-card rounded-xl border border-stone-200 bg-white p-6 shadow-xs print:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-navy-950">
          <CalendarClock className="h-4 w-4 text-gold-600" />
          <h2 className="font-serif text-lg">Plazos ({pendingCount})</h2>
        </div>
        <div className="flex items-center gap-1.5 print:hidden">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={handleExportAllPendingIcs}
              title="Exportar plazos pendientes a Google Calendar / Outlook (.ics)"
              aria-label="Exportar plazos pendientes en formato ICS"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-stone-50 hover:text-navy-950"
            >
              <Download className="h-3.5 w-3.5" />
              .ics
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-950 hover:bg-stone-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {showForm ? "Cerrar" : "Añadir"}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="mt-4 space-y-2.5 rounded-lg border border-stone-200 bg-stone-50/70 p-3"
        >
          <input
            id="case-deadline-title"
            name="deadlineTitle"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Contestación a la demanda"
            aria-label="Título del plazo"
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              id="case-deadline-date"
              name="deadlineDueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label="Fecha límite"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
            />
            <select
              id="case-deadline-priority"
              name="deadlinePriority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as DeadlinePriority)}
              aria-label="Prioridad del plazo"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
            >
              {DEADLINE_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {DEADLINE_PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => setShowLecCalc((v) => !v)}
            aria-expanded={showLecCalc}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gold-600 hover:text-navy-950"
          >
            <Calculator className="h-3.5 w-3.5" />
            {showLecCalc ? "Ocultar calculadora LEC" : "Calcular días hábiles (LEC)"}
          </button>

          {showLecCalc && (
            <div className="space-y-2 rounded-lg border border-gold-400/40 bg-gold-100/35 p-2.5 text-[11px]">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="lec-notif-date" className="block font-medium text-slate-700">
                    Notificación
                  </label>
                  <input
                    id="lec-notif-date"
                    name="lecNotificationDate"
                    type="date"
                    value={notifDate}
                    onChange={(e) => setNotifDate(e.target.value)}
                    className="mt-1 w-full rounded border border-stone-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-gold-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="lec-business-days" className="block font-medium text-slate-700">
                    Días hábiles
                  </label>
                  <input
                    id="lec-business-days"
                    name="lecBusinessDays"
                    type="number"
                    min={1}
                    max={365}
                    value={businessDays}
                    onChange={(e) => setBusinessDays(Number(e.target.value) || 1)}
                    className="mt-1 w-full rounded border border-stone-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-gold-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {[5, 10, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBusinessDays(preset)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      businessDays === preset
                        ? "bg-navy-950 text-white"
                        : "border border-stone-300 bg-white text-slate-600 hover:bg-stone-50"
                    }`}
                  >
                    {preset} días
                  </button>
                ))}
              </div>

              {lecResult && (
                <div className="space-y-1 rounded-md border border-stone-200 bg-white p-2 text-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      Vence:{" "}
                      <strong className="font-mono text-navy-950">
                        {formatShortDate(lecResult.dueDate)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDueDate(lecResult.dueDate)}
                      className="rounded bg-navy-950 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-navy-800"
                    >
                      Usar fecha
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Día de gracia (art. 135.5 LEC, hasta 15:00):{" "}
                    <span className="font-mono font-medium text-slate-700">
                      {formatShortDate(lecResult.graceDate)}
                    </span>{" "}
                    · {lecResult.skippedDays} inhábiles descontados
                    {lecResult.skippedAugustOrChristmas ? " (incl. agosto/Navidad)" : ""}.
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Verifica festivos autonómicos y locales de tu partido judicial.
                  </p>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-navy-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-navy-800 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Guardar plazo
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 text-xs text-red-600">
          {error}
        </p>
      )}

      <div className="mt-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-gold-600" />
            Cargando plazos...
          </div>
        ) : deadlines.length === 0 ? (
          <p className="text-xs text-slate-500">Sin plazos registrados en este expediente.</p>
        ) : (
          <ul className="space-y-2">
            {deadlines.map((item) => {
              const isDone = item.status === "hecha";
              const diff = daysUntilDate(item.dueDate);
              const isOverdue = !isDone && diff < 0;
              const isSoon = !isDone && diff >= 0 && diff <= 3;

              return (
                <li
                  key={item.id}
                  className={`rounded-lg border p-2.5 text-xs transition-colors ${
                    isDone
                      ? "border-stone-200 bg-stone-50/70 opacity-75"
                      : isOverdue
                        ? "border-red-300 bg-red-50/60"
                        : isSoon
                          ? "border-amber-300 bg-amber-50/60"
                          : "border-stone-200 bg-white"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggle(item)}
                      disabled={busyId === item.id}
                      title={isDone ? "Marcar como pendiente" : "Marcar como hecho"}
                      aria-label={
                        isDone
                          ? `Marcar ${item.title} como pendiente`
                          : `Marcar ${item.title} como hecho`
                      }
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        isDone
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-stone-300 bg-white hover:border-navy-950"
                      }`}
                    >
                      {isDone && <Check className="h-3 w-3" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`font-medium ${
                          isDone ? "text-slate-500 line-through" : "text-navy-950"
                        }`}
                      >
                        {item.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={
                            isOverdue
                              ? "font-semibold text-red-700"
                              : isSoon
                                ? "font-semibold text-amber-800"
                                : "text-slate-500"
                          }
                        >
                          {formatShortDate(item.dueDate)}
                          {isOverdue
                            ? ` (vencido hace ${Math.abs(diff)} d)`
                            : isSoon
                              ? diff === 0
                                ? " (hoy)"
                                : ` (en ${diff} d)`
                              : ""}
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${PRIORITY_STYLES[item.priority]}`}
                        >
                          {DEADLINE_PRIORITY_LABELS[item.priority]}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5 print:hidden">
                      <button
                        type="button"
                        onClick={() => handleExportSingleIcs(item)}
                        title="Añadir al calendario (.ics)"
                        aria-label={`Descargar calendario ICS para ${item.title}`}
                        className="rounded p-1 text-slate-400 hover:bg-stone-100 hover:text-navy-950"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        disabled={busyId === item.id}
                        aria-label={`Eliminar plazo ${item.title}`}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
