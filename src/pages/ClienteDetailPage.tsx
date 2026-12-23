import {
  ArrowLeft,
  Briefcase,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CasePhaseBadge } from "../components/CaseBadges";
import { CaseFormModal } from "../components/CaseFormModal";
import { ClientFormModal } from "../components/ClientFormModal";
import { ClientStatusBadge, GdprBadge } from "../components/ClientStatusBadge";
import { ApiError, apiRequest } from "../lib/api";
import type { CaseRecord } from "../lib/validation/cases";
import type { ClientRecord } from "../lib/validation/clients";

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      dateStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ClienteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [client, setClient] = useState<ClientRecord | null>(null);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadClient = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [clientData, casesData] = await Promise.all([
        apiRequest<{ client: ClientRecord }>(`/api/clientes/${id}`),
        apiRequest<{ cases: CaseRecord[] }>(`/api/expedientes?clientId=${id}`),
      ]);
      setClient(clientData.client);
      setCases(casesData.cases);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo cargar la ficha del cliente.");
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadClient();
  }, [loadClient]);

  async function handleDelete() {
    if (!client) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest<{ ok: boolean }>(`/api/clientes/${client.id}`, {
        method: "DELETE",
      });
      navigate("/clientes", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo eliminar el cliente.");
      }
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-12 text-center shadow-xs">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-gold-600" />
        <p className="mt-3 text-sm text-slate-500">Cargando ficha del cliente...</p>
      </div>
    );
  }

  if (error || !client) {
    return (
      <div className="space-y-4">
        <Link
          to="/clientes"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a clientes
        </Link>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error ?? "No se encontró el cliente solicitado."}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/clientes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-950"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver a clientes
      </Link>

      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-6 shadow-xs sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-3xl font-normal text-navy-950">{client.fullName}</h1>
            <ClientStatusBadge status={client.status} />
            <GdprBadge consent={client.gdprConsent} />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {client.taxId ? (
              <>
                NIF/CIF: <span className="font-mono font-medium text-slate-700">{client.taxId}</span>{" "}
                ·{" "}
              </>
            ) : null}
            Alta: {formatDate(client.createdAt)} · Última actualización:{" "}
            {formatDate(client.updatedAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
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

      {/* Info cards */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-2">
          <h2 className="font-serif text-lg text-navy-950">Datos de contacto</h2>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                <Mail className="h-3.5 w-3.5" />
                Correo electrónico
              </dt>
              <dd className="mt-1 text-slate-800">{client.email ?? "No indicado"}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                <Phone className="h-3.5 w-3.5" />
                Teléfono
              </dt>
              <dd className="mt-1 text-slate-800">{client.phone ?? "No indicado"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                Dirección postal
              </dt>
              <dd className="mt-1 text-slate-800">{client.address ?? "No indicada"}</dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-stone-100 pt-5">
            <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Notas internas
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {client.notes ?? "Sin notas registradas para este cliente."}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-navy-950">
                <Briefcase className="h-4 w-4 text-gold-600" />
                <h2 className="font-serif text-lg">Expedientes ({cases.length})</h2>
              </div>
              <button
                type="button"
                onClick={() => setNewCaseOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-950 hover:bg-stone-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo
              </button>
            </div>

            {cases.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Este cliente aún no tiene expedientes vinculados.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-stone-100">
                {cases.map((item) => (
                  <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link
                      to={`/expedientes/${item.id}`}
                      className="block rounded-lg transition-colors hover:bg-stone-50/80"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-navy-950 hover:text-gold-600">
                          {item.title}
                        </span>
                        <CasePhaseBadge phase={item.phase} />
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {item.referenceCode}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <Link
              to={`/expedientes?clientId=${client.id}`}
              className="mt-4 inline-flex items-center text-xs font-medium text-gold-700 hover:text-gold-600"
            >
              Ver en listado de expedientes →
            </Link>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-navy-950">
              <FileText className="h-4 w-4 text-gold-600" />
              <h2 className="font-serif text-lg">Documentación</h2>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Los archivos asociados a este cliente estarán disponibles al completar el gestor
              documental.
            </p>
          </div>
        </div>
      </div>

      <ClientFormModal
        open={editOpen}
        client={client}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          void loadClient();
        }}
      />

      <CaseFormModal
        open={newCaseOpen}
        defaultClientId={client.id}
        defaultClientName={client.fullName}
        onClose={() => setNewCaseOpen(false)}
        onSaved={() => {
          setNewCaseOpen(false);
          void loadClient();
        }}
      />

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-detail-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
            <h2 id="delete-detail-title" className="font-serif text-xl text-navy-950">
              Eliminar cliente
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              ¿Seguro que deseas eliminar la ficha de{" "}
              <span className="font-semibold text-navy-950">{client.fullName}</span>? Se eliminarán
              también sus expedientes y documentos asociados.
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
