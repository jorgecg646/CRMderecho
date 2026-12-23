import {
  Briefcase,
  CalendarClock,
  FileText,
  Loader2,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiRequest } from "../lib/api";
import type { CaseRecord } from "../lib/validation/cases";

interface ReferenceItem {
  tipo: "cliente" | "expediente" | "plazo" | "documento";
  etiqueta: string;
  id: string | null;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  referencias?: ReferenceItem[];
  sinDatosSuficientes?: boolean;
  error?: boolean;
}

const STARTER_PROMPTS = [
  "¿Qué plazos vencen próximamente o están vencidos?",
  "¿Qué clientes no tienen consentimiento RGPD firmado?",
  "¿Qué asuntos tenemos abiertos de Laura Serrano?",
  "Resume la situación del expediente EXP-2026-101",
];

function getRefLink(ref: ReferenceItem): string | null {
  if (!ref.id) return null;
  if (ref.tipo === "cliente") return `/clientes/${ref.id}`;
  if (ref.tipo === "expediente" || ref.tipo === "plazo") return `/expedientes/${ref.id}`;
  if (ref.tipo === "documento") return "/archivos";
  return null;
}

function RefIcon({ tipo }: { tipo: ReferenceItem["tipo"] }) {
  if (tipo === "cliente") return <User className="h-3 w-3" />;
  if (tipo === "expediente") return <Briefcase className="h-3 w-3" />;
  if (tipo === "plazo") return <CalendarClock className="h-3 w-3" />;
  return <FileText className="h-3 w-3" />;
}

export function AsistentePage() {
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    apiRequest<{ cases: CaseRecord[] }>("/api/expedientes")
      .then((data) => setCases(data.cases))
      .catch(() => undefined);
  }, []);

  async function sendQuestion(text: string) {
    const question = text.trim();
    if (question.length < 2 || sending) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: question }]);
    setSending(true);

    try {
      const data = await apiRequest<{
        respuesta: string;
        referencias: ReferenceItem[];
        sinDatosSuficientes: boolean;
      }>("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: question,
          caseId: selectedCaseId || undefined,
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.respuesta,
          referencias: data.referencias,
          sinDatosSuficientes: data.sinDatosSuficientes,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            err instanceof ApiError
              ? err.message
              : "No se pudo consultar al asistente en este momento.",
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendQuestion(input);
  }

  return (
    <div className="flex h-[calc(100vh-8rem)] min-h-[540px] flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">
            Solo lectura · Datos reales
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-navy-950">Asistente IA</h1>
          <p className="mt-1 text-sm text-slate-500">
            Consulta plazos, expedientes y clientes usando exclusivamente la base de datos del
            despacho.
          </p>
        </div>

        <div className="sm:w-72">
          <label htmlFor="assistant-case-scope" className="sr-only">
            Ámbito de consulta
          </label>
          <select
            id="assistant-case-scope"
            name="caseId"
            value={selectedCaseId}
            onChange={(e) => setSelectedCaseId(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
          >
            <option value="">Todo el despacho</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.referenceCode} · {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Chat container */}
      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-serif text-2xl text-navy-950">
                ¿Qué necesitas consultar hoy?
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                El asistente cita siempre la fuente (cliente o expediente) y te avisa si un dato no
                consta en el CRM.
              </p>

              <div className="mt-6 grid gap-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendQuestion(prompt)}
                    className="rounded-xl border border-stone-200 bg-stone-50/70 px-4 py-3 text-left text-xs font-medium text-navy-950 transition-colors hover:border-gold-400 hover:bg-gold-50/40"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-navy-950 text-white"
                      : msg.error
                        ? "border border-red-200 bg-red-50 text-red-700"
                        : "border border-stone-200 bg-stone-50/80 text-slate-800"
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.content}</p>

                  {msg.sinDatosSuficientes && (
                    <p className="mt-2 text-[11px] font-medium text-amber-700">
                      Nota: no había datos suficientes en el CRM para completar toda la consulta.
                    </p>
                  )}

                  {msg.referencias && msg.referencias.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-stone-200/80 pt-2.5">
                      {msg.referencias.map((ref, rIdx) => {
                        const href = getRefLink(ref);
                        const badgeClass =
                          "inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-navy-950 ring-1 ring-stone-200";
                        return href ? (
                          <Link
                            key={`${ref.etiqueta}-${rIdx}`}
                            to={href}
                            className={`${badgeClass} hover:ring-gold-500`}
                          >
                            <RefIcon tipo={ref.tipo} />
                            <span>{ref.etiqueta}</span>
                          </Link>
                        ) : (
                          <span key={`${ref.etiqueta}-${rIdx}`} className={badgeClass}>
                            <RefIcon tipo={ref.tipo} />
                            <span>{ref.etiqueta}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-gold-600" />
                Consultando datos reales del despacho...
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-stone-200 bg-stone-50/60 p-3"
        >
          <label htmlFor="assistant-question" className="sr-only">
            Pregunta para el asistente
          </label>
          <input
            id="assistant-question"
            name="question"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pregunta sobre vencimientos, expedientes o clientes..."
            className="flex-1 rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || input.trim().length < 2}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-950 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </form>
      </div>
    </div>
  );
}
