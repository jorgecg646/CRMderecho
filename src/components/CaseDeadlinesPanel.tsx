import { CalendarClock, Check, Loader2, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "../lib/api";
import { notifyDeadlinesChanged } from "../lib/deadlines-events";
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
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<DeadlinePriority>("media");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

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

  const pendingCount = deadlines.filter((d) => d.status === "pendiente").length;

  return (
    <div className="print-card rounded-xl border border-stone-200 bg-white p-6 shadow-xs print:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-navy-950">
          <CalendarClock className="h-4 w-4 text-gold-600" />
          <h2 className="font-serif text-lg">Plazos ({pendingCount})</h2>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-950 hover:bg-stone-50 print:hidden"
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? "Cerrar" : "Añadir"}
        </button>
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

                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      disabled={busyId === item.id}
                      aria-label={`Eliminar plazo ${item.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 print:hidden"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
