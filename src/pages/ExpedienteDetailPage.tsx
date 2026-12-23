import {
  ArrowLeft,
  Building2,
  Hash,
  Loader2,
  Mail,
  Pencil,
  Printer,
  Scale,
  Trash2,
  User,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CaseAiMemoryPanel } from "../components/CaseAiMemoryPanel";
import { CaseJurisdictionBadge, CasePhaseBadge } from "../components/CaseBadges";
import { CaseDeadlinesPanel } from "../components/CaseDeadlinesPanel";
import { CaseEventsPanel } from "../components/CaseEventsPanel";
import { CaseFormModal } from "../components/CaseFormModal";
import { DocumentsPanel } from "../components/DocumentsPanel";
import { EmailDraftModal } from "../components/EmailDraftModal";
import { ApiError, apiRequest } from "../lib/api";
import type { CaseRecord } from "../lib/validation/cases";

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      dateStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ExpedienteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [caseItem, setCaseItem] = useState<CaseRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [emailDraftOpen, setEmailDraftOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadCase = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ case: CaseRecord }>(`/api/expedientes/${id}`);
      setCaseItem(data.case);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo cargar la ficha del expediente.");
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadCase();
  }, [loadCase]);

  async function handleDelete() {
    if (!caseItem) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest<{ ok: boolean }>(`/api/expedientes/${caseItem.id}`, {
        method: "DELETE",
      });
      navigate("/expedientes", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo eliminar el expediente.");
      }
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-12 text-center shadow-xs">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-gold-600" />
        <p className="mt-3 text-sm text-slate-500">Cargando expediente...</p>
      </div>
    );
  }

  if (error || !caseItem) {
    return (
      <div className="space-y-4">
        <Link
          to="/expedientes"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a expedientes
        </Link>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error ?? "No se encontró el expediente solicitado."}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Cabecera exclusiva de impresión (EXT-05) */}
      <div className="hidden border-b-2 border-navy-950 pb-4 print:block">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-950 text-gold-400">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-xl font-semibold text-navy-950">LexDespacho</p>
              <p className="text-[11px] uppercase tracking-[0.16em] text-gold-600">
                CRM Jurídico · Resumen de expediente
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-mono font-semibold text-navy-950">{caseItem.referenceCode}</p>
            <p className="mt-0.5">
              Emitido el{" "}
              {new Intl.DateTimeFormat("es-ES", {
                dateStyle: "long",
              }).format(new Date())}
            </p>
          </div>
        </div>
      </div>

      <Link
        to="/expedientes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-950 print:hidden"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver a expedientes
      </Link>

      {/* Header */}
      <div className="print-card flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-6 shadow-xs sm:flex-row sm:items-start sm:justify-between print:p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
              {caseItem.referenceCode}
            </span>
            <CasePhaseBadge phase={caseItem.phase} />
            <CaseJurisdictionBadge jurisdiction={caseItem.jurisdiction} />
          </div>
          <h1 className="mt-2 font-serif text-3xl font-normal text-navy-950 print:text-2xl">
            {caseItem.title}
          </h1>
          <p className="mt-2 text-xs text-slate-500">
            Cliente:{" "}
            <Link
              to={`/clientes/${caseItem.clientId}`}
              className="font-medium text-navy-950 underline decoration-gold-500/50 underline-offset-2 hover:text-gold-600"
            >
              {caseItem.clientName ?? "Ver ficha"}
            </Link>
            {" · "}Alta: {formatDate(caseItem.createdAt)} · Última actualización:{" "}
            {formatDate(caseItem.updatedAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-stone-50"
          >
            <Printer className="h-4 w-4 text-slate-600" />
            Imprimir / Guardar PDF
          </button>
          <button
            type="button"
            onClick={() => setEmailDraftOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-navy-950 px-3.5 py-2 text-sm font-medium text-white hover:bg-navy-800"
          >
            <Mail className="h-4 w-4 text-gold-400" />
            Redactar actualización
          </button>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-stone-50"
          >
            <Pencil className="h-4 w-4" />
            Editar
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            Eliminar
          </button>
        </div>
      </div>

      {/* Main grid */}
      <div className="grid gap-6 lg:grid-cols-3 print:block print:space-y-4">
        <div className="space-y-6 lg:col-span-2 print:space-y-4">
          <div className="print-card rounded-xl border border-stone-200 bg-white p-6 shadow-xs print:p-4">
            <h2 className="font-serif text-lg text-navy-950">Datos procesales</h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <Building2 className="h-3.5 w-3.5" />
                  Juzgado u órgano judicial
                </dt>
                <dd className="mt-1 text-slate-800">{caseItem.courtName ?? "No indicado"}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <Hash className="h-3.5 w-3.5" />
                  Número de autos
                </dt>
                <dd className="mt-1 font-mono text-slate-800">
                  {caseItem.courtNumber ?? "No indicado"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <Scale className="h-3.5 w-3.5" />
                  Parte contraria
                </dt>
                <dd className="mt-1 text-slate-800">{caseItem.oppositeParty ?? "No indicada"}</dd>
              </div>
            </dl>

            <div className="mt-6 border-t border-stone-100 pt-5">
              <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Descripción del asunto
              </h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {caseItem.description ?? "Sin descripción registrada para este expediente."}
              </p>
            </div>
          </div>

          <CaseAiMemoryPanel
            caseId={caseItem.id}
            initialMemory={caseItem.aiMemory}
            onSaved={(memory) =>
              setCaseItem((prev) => (prev ? { ...prev, aiMemory: memory } : prev))
            }
          />

          <CaseEventsPanel caseId={caseItem.id} />
        </div>

        <div className="space-y-4">
          <div className="print-card rounded-xl border border-stone-200 bg-white p-6 shadow-xs print:p-4">
            <div className="flex items-center gap-2 text-navy-950">
              <User className="h-4 w-4 text-gold-600" />
              <h2 className="font-serif text-lg">Cliente vinculado</h2>
            </div>
            <Link
              to={`/clientes/${caseItem.clientId}`}
              className="mt-3 block font-medium text-navy-950 hover:text-gold-600"
            >
              {caseItem.clientName ?? "Ver ficha de cliente"}
            </Link>
            {caseItem.clientTaxId && (
              <p className="mt-0.5 font-mono text-xs text-slate-500">{caseItem.clientTaxId}</p>
            )}
            {caseItem.clientEmail && (
              <p className="mt-1 text-xs text-slate-600">{caseItem.clientEmail}</p>
            )}
            <Link
              to={`/clientes/${caseItem.clientId}`}
              className="mt-4 inline-flex items-center text-xs font-medium text-gold-700 hover:text-gold-600 print:hidden"
            >
              Abrir ficha del cliente →
            </Link>
          </div>

          <CaseDeadlinesPanel caseId={caseItem.id} />

          <DocumentsPanel
            clientId={caseItem.clientId}
            caseId={caseItem.id}
            title="Documentación"
          />
        </div>
      </div>

      <CaseFormModal
        open={editOpen}
        caseItem={caseItem}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          void loadCase();
        }}
      />

      <EmailDraftModal
        open={emailDraftOpen}
        caseId={caseItem.id}
        referenceCode={caseItem.referenceCode}
        onClose={() => setEmailDraftOpen(false)}
      />

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-case-detail-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
            <h2 id="delete-case-detail-title" className="font-serif text-xl text-navy-950">
              Eliminar expediente
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              ¿Seguro que deseas eliminar{" "}
              <span className="font-semibold text-navy-950">{caseItem.referenceCode}</span>? Se
              eliminarán también sus plazos y actuaciones asociadas.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-stone-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
