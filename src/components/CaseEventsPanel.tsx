import { Loader2, MessageSquareText, Send } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "../lib/api";
import type { CaseEventRecord } from "../lib/validation/deadlines";

interface CaseEventsPanelProps {
  caseId: string;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function CaseEventsPanel({ caseId }: CaseEventsPanelProps) {
  const [events, setEvents] = useState<CaseEventRecord[]>([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ events: CaseEventRecord[] }>(
        `/api/expedientes/${caseId}/eventos`,
      );
      setEvents(data.events);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar la bitácora.");
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = body.trim();
    if (trimmed.length < 2) {
      setError("Describe brevemente la actuación antes de guardarla.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const data = await apiRequest<{ event: CaseEventRecord }>(
        `/api/expedientes/${caseId}/eventos`,
        {
          method: "POST",
          body: JSON.stringify({ body: trimmed }),
        },
      );
      setEvents((prev) => [data.event, ...prev]);
      setBody("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar la actuación.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="print-card rounded-xl border border-stone-200 bg-white p-6 shadow-xs print:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-navy-950">
          <MessageSquareText className="h-4 w-4 text-gold-600" />
          <h2 className="font-serif text-lg">Bitácora de actuaciones</h2>
        </div>
        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          {events.length}
        </span>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-2.5 print:hidden">
        <label htmlFor="case-event-body" className="sr-only">
          Nueva actuación
        </label>
        <textarea
          id="case-event-body"
          rows={3}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Ej. Llamada con el cliente, presentación de escrito o notificación recibida..."
          className="w-full rounded-lg border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:bg-white focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
        />
        {error && (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || body.trim().length < 2}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-950 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-navy-800 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Registrar actuación
          </button>
        </div>
      </form>

      <div className="mt-5 border-t border-stone-100 pt-5 print:mt-3 print:pt-3">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-gold-600" />
            Cargando actuaciones...
          </div>
        ) : events.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            Todavía no hay actuaciones registradas en este expediente.
          </p>
        ) : (
          <ol className="relative space-y-4 border-l border-stone-200 pl-5">
            {events.map((event) => (
              <li key={event.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full border-2 border-white bg-gold-500 shadow-xs"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="text-xs font-semibold text-navy-950">{event.authorName}</span>
                  <time
                    dateTime={event.createdAt}
                    className="text-[11px] text-slate-400"
                  >
                    {formatDateTime(event.createdAt)}
                  </time>
                </div>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {event.body}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
