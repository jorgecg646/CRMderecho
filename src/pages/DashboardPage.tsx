import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  Check,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CaseJurisdictionBadge, CasePhaseBadge } from "../components/CaseBadges";
import { ApiError, apiRequest } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { notifyDeadlinesChanged } from "../lib/deadlines-events";
import { downloadIcsFile } from "../lib/legal-calendar";
import type { CaseJurisdiction, CasePhase } from "../lib/validation/cases";
import {
  DEADLINE_PRIORITY_LABELS,
  daysUntilDate,
  type DeadlinePriority,
} from "../lib/validation/deadlines";
import { DOCUMENT_TYPE_LABELS, type DocumentType } from "../lib/validation/documents";

interface DashboardData {
  kpis: {
    clientsTotal: number;
    clientsActive: number;
    casesTotal: number;
    casesActive: number;
    documentsTotal: number;
    documentsAnalyzed: number;
    deadlinesPending: number;
    deadlinesCritical: number;
  };
  upcomingDeadlines: Array<{
    id: string;
    caseId: string;
    caseTitle: string;
    caseReferenceCode: string;
    clientName: string;
    title: string;
    dueDate: string;
    priority: DeadlinePriority;
    status: "pendiente" | "hecha";
  }>;
  recentCases: Array<{
    id: string;
    referenceCode: string;
    title: string;
    clientId: string;
    clientName: string;
    jurisdiction: CaseJurisdiction;
    phase: CasePhase;
    updatedAt: string;
  }>;
  recentDocuments: Array<{
    id: string;
    filename: string;
    docType: DocumentType;
    clientName: string;
    caseId: string | null;
    caseReferenceCode: string | null;
    hasAiAnalysis: boolean;
    uploadedAt: string;
  }>;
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
    }).format(new Date(y, (m ?? 1) - 1, d ?? 1));
  } catch {
    return dateStr;
  }
}

function formatTodayLabel(): string {
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
}

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyDeadlineId, setBusyDeadlineId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest<DashboardData>("/api/dashboard");
      setData(payload);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el panel del despacho.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function markDeadlineDone(id: string) {
    setBusyDeadlineId(id);
    try {
      await apiRequest(`/api/plazos/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "hecha" }),
      });
      await loadDashboard();
      notifyDeadlinesChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo actualizar el plazo.");
    } finally {
      setBusyDeadlineId(null);
    }
  }

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">
            {formatTodayLabel()}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-navy-950">
            Hoy en el despacho
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Bienvenido/a, <span className="font-medium text-slate-700">{user?.name}</span>. Aquí
            tienes tus prioridades, vencimientos y asuntos recientes.
          </p>
        </div>

        <Link
          to="/asistente"
          className="inline-flex items-center gap-2 self-start rounded-lg bg-navy-950 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-navy-800 sm:self-auto"
        >
          <Sparkles className="h-4 w-4 text-gold-400" />
          Consultar al asistente IA
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 sm:self-auto"
          >
            Reintentar
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-xl border border-stone-200 bg-white p-12 text-center shadow-xs">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-gold-600" />
          <p className="mt-3 text-sm text-slate-500">Cargando resumen del despacho...</p>
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/clientes"
              className="group rounded-xl border border-stone-200 bg-white p-5 shadow-xs transition-colors hover:border-gold-400"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-600">Clientes</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-100 text-gold-600">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 font-serif text-3xl text-navy-950">{kpis?.clientsTotal ?? 0}</p>
              <p className="mt-1 text-xs text-slate-500">
                {kpis?.clientsActive ?? 0} activos en cartera
              </p>
            </Link>

            <Link
              to="/expedientes"
              className="group rounded-xl border border-stone-200 bg-white p-5 shadow-xs transition-colors hover:border-gold-400"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-600">Expedientes activos</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-100 text-gold-600">
                  <Briefcase className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 font-serif text-3xl text-navy-950">{kpis?.casesActive ?? 0}</p>
              <p className="mt-1 text-xs text-slate-500">
                {kpis?.casesTotal ?? 0} asuntos totales
              </p>
            </Link>

            <div
              className={`rounded-xl border p-5 shadow-xs ${
                (kpis?.deadlinesCritical ?? 0) > 0
                  ? "border-red-200 bg-red-50/40"
                  : "border-stone-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-700">Plazos críticos</p>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                    (kpis?.deadlinesCritical ?? 0) > 0
                      ? "bg-red-100 text-red-600"
                      : "bg-gold-100 text-gold-600"
                  }`}
                >
                  {(kpis?.deadlinesCritical ?? 0) > 0 ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : (
                    <CalendarClock className="h-4 w-4" />
                  )}
                </div>
              </div>
              <p
                className={`mt-3 font-serif text-3xl ${
                  (kpis?.deadlinesCritical ?? 0) > 0 ? "text-red-700" : "text-navy-950"
                }`}
              >
                {kpis?.deadlinesCritical ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {kpis?.deadlinesPending ?? 0} pendientes en total (vencidos o ≤ 3 días)
              </p>
            </div>

            <Link
              to="/archivos"
              className="group rounded-xl border border-stone-200 bg-white p-5 shadow-xs transition-colors hover:border-gold-400"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-600">Documentos</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-100 text-gold-600">
                  <FileText className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 font-serif text-3xl text-navy-950">{kpis?.documentsTotal ?? 0}</p>
              <p className="mt-1 text-xs text-slate-500">
                {kpis?.documentsAnalyzed ?? 0} analizados con IA
              </p>
            </Link>
          </div>

          {/* Main grid */}
          <div className="grid gap-6 lg:grid-cols-5">
            {/* Upcoming deadlines */}
            <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-navy-950">
                  <CalendarClock className="h-4 w-4 text-gold-600" />
                  <h2 className="font-serif text-xl">Próximos vencimientos</h2>
                </div>
                <div className="flex items-center gap-3">
                  {Boolean(data?.upcomingDeadlines.length) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!data?.upcomingDeadlines.length) return;
                        downloadIcsFile(
                          "agenda-plazos-lexdespacho.ics",
                          data.upcomingDeadlines.map((dl) => ({
                            uid: dl.id,
                            title: `[${dl.caseReferenceCode}] ${dl.title}`,
                            dueDate: dl.dueDate,
                            description: `Cliente: ${dl.clientName}. Prioridad: ${DEADLINE_PRIORITY_LABELS[dl.priority]}. Exportado desde LexDespacho.`,
                          })),
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-stone-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exportar .ics
                    </button>
                  )}
                  <Link
                    to="/expedientes"
                    className="inline-flex items-center gap-1 text-xs font-medium text-gold-700 hover:text-gold-600"
                  >
                    Ver expedientes
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {!data?.upcomingDeadlines.length ? (
                <p className="mt-6 rounded-lg border border-dashed border-stone-200 bg-stone-50/50 py-8 text-center text-sm text-slate-500">
                  No tienes plazos pendientes. ¡Todo al día en el despacho!
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {data.upcomingDeadlines.map((dl) => {
                    const diff = daysUntilDate(dl.dueDate);
                    const isOverdue = diff < 0;
                    const isSoon = diff >= 0 && diff <= 3;

                    return (
                      <li
                        key={dl.id}
                        className={`flex items-start gap-3 rounded-lg border p-3 transition-colors ${
                          isOverdue
                            ? "border-red-300 bg-red-50/60"
                            : isSoon
                              ? "border-amber-300 bg-amber-50/60"
                              : "border-stone-200 bg-white"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void markDeadlineDone(dl.id)}
                          disabled={busyDeadlineId === dl.id}
                          aria-label={`Marcar ${dl.title} como hecho`}
                          title="Marcar como hecho"
                          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-stone-300 bg-white text-transparent transition-colors hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-600"
                        >
                          {busyDeadlineId === dl.id ? (
                            <Loader2 className="h-3 w-3 animate-spin text-slate-500" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Link
                              to={`/expedientes/${dl.caseId}`}
                              className="text-sm font-medium text-navy-950 hover:text-gold-600"
                            >
                              {dl.title}
                            </Link>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                isOverdue
                                  ? "bg-red-100 text-red-700"
                                  : isSoon
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-stone-100 text-slate-600"
                              }`}
                            >
                              {formatShortDate(dl.dueDate)}
                              {isOverdue
                                ? ` · Vencido (${Math.abs(diff)} d)`
                                : diff === 0
                                  ? " · Hoy"
                                  : isSoon
                                    ? ` · En ${diff} d`
                                    : ""}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono text-slate-600">{dl.caseReferenceCode}</span>
                            <span>·</span>
                            <span className="truncate">{dl.clientName}</span>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${PRIORITY_STYLES[dl.priority]}`}
                            >
                              {DEADLINE_PRIORITY_LABELS[dl.priority]}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Recent cases + docs */}
            <div className="space-y-6 lg:col-span-2">
              <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-navy-950">
                    <Briefcase className="h-4 w-4 text-gold-600" />
                    <h2 className="font-serif text-xl">Últimos asuntos</h2>
                  </div>
                  <Link
                    to="/expedientes"
                    className="text-xs font-medium text-gold-700 hover:text-gold-600"
                  >
                    Ver todos →
                  </Link>
                </div>

                {!data?.recentCases.length ? (
                  <p className="mt-4 text-sm text-slate-500">No hay expedientes activos todavía.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-stone-100">
                    {data.recentCases.map((c) => (
                      <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                        <Link
                          to={`/expedientes/${c.id}`}
                          className="block font-medium text-navy-950 hover:text-gold-600"
                        >
                          {c.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono">{c.referenceCode}</span>
                          <span>·</span>
                          <Link
                            to={`/clientes/${c.clientId}`}
                            className="hover:text-gold-600 hover:underline"
                          >
                            {c.clientName}
                          </Link>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <CasePhaseBadge phase={c.phase} />
                          <CaseJurisdictionBadge jurisdiction={c.jurisdiction} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-navy-950">
                    <FileText className="h-4 w-4 text-gold-600" />
                    <h2 className="font-serif text-lg">Documentos recientes</h2>
                  </div>
                  <Link
                    to="/archivos"
                    className="text-xs font-medium text-gold-700 hover:text-gold-600"
                  >
                    Ver todos →
                  </Link>
                </div>

                {!data?.recentDocuments.length ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Aún no se han subido archivos al despacho.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-stone-100">
                    {data.recentDocuments.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-navy-950">
                            {doc.filename}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {DOCUMENT_TYPE_LABELS[doc.docType] ?? doc.docType} · {doc.clientName}
                          </p>
                        </div>
                        {doc.hasAiAnalysis && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold-50 px-2 py-0.5 text-[10px] font-medium text-gold-700 ring-1 ring-gold-500/25">
                            <Sparkles className="h-2.5 w-2.5" />
                            IA
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
