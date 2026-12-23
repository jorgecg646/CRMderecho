import {
  Briefcase,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BulkSelectionBar } from "../components/BulkSelectionBar";
import { ClientFormModal } from "../components/ClientFormModal";
import { ClientStatusBadge, GdprBadge } from "../components/ClientStatusBadge";
import { ConfirmDeleteModal } from "../components/ConfirmDeleteModal";
import { ApiError, apiRequest } from "../lib/api";
import { bulkDeleteByEndpoint } from "../lib/bulk-delete";
import { useBulkSelection } from "../lib/use-bulk-selection";
import {
  CLIENT_STATUS_LABELS,
  CLIENT_STATUSES,
  type ClientRecord,
  type ClientStatus,
} from "../lib/validation/clients";

export function ClientesPage() {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ClientStatus | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ClientRecord | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const selection = useBulkSelection(clients);

  async function handleBulkDeleteConfirmed() {
    setBulkDeleting(true);
    setError(null);
    try {
      const { failedCount } = await bulkDeleteByEndpoint("/api/clientes", selection.selectedIds);
      setConfirmBulkDelete(false);
      selection.clear();
      await fetchClients();
      if (failedCount > 0) {
        setError(`No se pudieron eliminar ${failedCount} clientes. Inténtalo de nuevo.`);
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const fetchClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (statusFilter) params.set("status", statusFilter);
      const qs = params.toString();
      const data = await apiRequest<{ clients: ClientRecord[] }>(
        `/api/clientes${qs ? `?${qs}` : ""}`,
      );
      setClients(data.clients);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo cargar el listado de clientes.");
      }
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, statusFilter]);

  useEffect(() => {
    void fetchClients();
  }, [fetchClients]);

  function openCreate() {
    setEditingClient(null);
    setModalOpen(true);
  }

  function openEdit(client: ClientRecord) {
    setEditingClient(client);
    setModalOpen(true);
  }

  function handleSaved() {
    setModalOpen(false);
    setEditingClient(null);
    void fetchClients();
  }

  async function handleDeleteConfirmed() {
    if (!confirmDelete) return;
    setDeletingId(confirmDelete.id);
    setError(null);
    try {
      await apiRequest<{ ok: boolean }>(`/api/clientes/${confirmDelete.id}`, {
        method: "DELETE",
      });
      setConfirmDelete(null);
      await fetchClients();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo eliminar el cliente.");
      }
    } finally {
      setDeletingId(null);
    }
  }

  const hasFilters = Boolean(debouncedQuery || statusFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">
            Directorio
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-navy-950">Clientes</h1>
          <p className="mt-1 text-sm text-slate-500">
            Gestiona fichas fiscales, datos de contacto, consentimiento RGPD y asuntos vinculados.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 self-start rounded-lg bg-navy-950 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-navy-800 sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Nuevo cliente
        </button>
      </div>

      {/* Search & filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-xs md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="clientes-search"
            name="q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, NIF/CIF, correo o teléfono..."
            aria-label="Buscar clientes"
            className="w-full rounded-lg border border-stone-300 bg-stone-50/60 py-2 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:bg-white focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
              aria-label="Limpiar búsqueda"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por estado">
          <button
            type="button"
            onClick={() => setStatusFilter("")}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              statusFilter === ""
                ? "bg-navy-950 text-white"
                : "bg-stone-100 text-slate-600 hover:bg-stone-200"
            }`}
          >
            Todos
          </button>
          {CLIENT_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === status
                  ? "bg-navy-950 text-white"
                  : "bg-stone-100 text-slate-600 hover:bg-stone-200"
              }`}
            >
              {CLIENT_STATUS_LABELS[status]}
            </button>
          ))}
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchClients()}
            className="self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 sm:self-auto"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Loading state */}
      {loading ? (
        <div className="rounded-xl border border-stone-200 bg-white p-10 text-center shadow-xs">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-gold-600" />
          <p className="mt-3 text-sm text-slate-500">Cargando clientes...</p>
        </div>
      ) : clients.length === 0 ? (
        /* Empty state */
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-serif text-xl text-navy-950">
            {hasFilters ? "Sin coincidencias" : "Todavía no hay clientes"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            {hasFilters
              ? "Prueba con otro término de búsqueda o limpia los filtros activos."
              : "Añade tu primer cliente para empezar a vincular expedientes, plazos y documentación."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("");
                }}
                className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-stone-50"
              >
                Limpiar filtros
              </button>
            )}
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-950 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800"
            >
              <Plus className="h-4 w-4" />
              Crear cliente
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-xs font-medium text-slate-500">
            {clients.length} {clients.length === 1 ? "cliente encontrado" : "clientes encontrados"}
          </p>

          <BulkSelectionBar
            selectedCount={selection.selectedCount}
            totalCount={clients.length}
            singularLabel="cliente"
            pluralLabel="clientes"
            busy={bulkDeleting}
            onSelectAll={selection.selectAll}
            onClear={selection.clear}
            onDelete={() => setConfirmBulkDelete(true)}
          />

          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50/80 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-10 py-3 pl-5 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos los clientes"
                      checked={selection.allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = selection.someSelected;
                      }}
                      onChange={selection.toggleAll}
                      className="h-4 w-4 rounded border-stone-300 text-navy-950 focus:ring-gold-500"
                    />
                  </th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Contacto</th>
                  <th className="px-4 py-3 font-medium">Estado / RGPD</th>
                  <th className="px-4 py-3 font-medium text-center">Expedientes</th>
                  <th className="px-5 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {clients.map((client) => {
                  const isChecked = selection.isSelected(client.id);
                  return (
                  <tr
                    key={client.id}
                    className={`transition-colors ${
                      isChecked ? "bg-gold-100/25" : "hover:bg-stone-50/60"
                    }`}
                  >
                    <td className="py-4 pl-5 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${client.fullName}`}
                        checked={isChecked}
                        onChange={() => selection.toggle(client.id)}
                        className="h-4 w-4 rounded border-stone-300 text-navy-950 focus:ring-gold-500"
                      />
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        to={`/clientes/${client.id}`}
                        className="font-medium text-navy-950 hover:text-gold-600"
                      >
                        {client.fullName}
                      </Link>
                      {client.taxId && (
                        <p className="mt-0.5 font-mono text-xs text-slate-500">{client.taxId}</p>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {client.email && (
                        <p className="flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-slate-400" />
                          <span>{client.email}</span>
                        </p>
                      )}
                      {client.phone && (
                        <p className="mt-1 flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          <span>{client.phone}</span>
                        </p>
                      )}
                      {!client.email && !client.phone && (
                        <span className="text-slate-400">Sin contacto</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ClientStatusBadge status={client.status} />
                        <GdprBadge consent={client.gdprConsent} />
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        <Briefcase className="h-3 w-3 text-slate-400" />
                        {client.casesCount ?? 0}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(client)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 hover:text-navy-950"
                          title="Editar cliente"
                          aria-label={`Editar ${client.fullName}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(client)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          title="Eliminar cliente"
                          aria-label={`Eliminar ${client.fullName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {clients.map((client) => {
              const isChecked = selection.isSelected(client.id);
              return (
              <div
                key={client.id}
                className={`rounded-xl border p-4 shadow-xs transition-colors ${
                  isChecked ? "border-gold-400 bg-gold-100/20" : "border-stone-200 bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${client.fullName}`}
                      checked={isChecked}
                      onChange={() => selection.toggle(client.id)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-stone-300 text-navy-950 focus:ring-gold-500"
                    />
                    <div className="min-w-0">
                    <Link
                      to={`/clientes/${client.id}`}
                      className="block truncate font-medium text-navy-950 hover:text-gold-600"
                    >
                      {client.fullName}
                    </Link>
                    {client.taxId && (
                      <p className="mt-0.5 font-mono text-xs text-slate-500">{client.taxId}</p>
                    )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(client)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100"
                      aria-label={`Editar ${client.fullName}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(client)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Eliminar ${client.fullName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <ClientStatusBadge status={client.status} />
                  <GdprBadge consent={client.gdprConsent} />
                  <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-slate-700">
                    <Briefcase className="h-3 w-3 text-slate-400" />
                    {client.casesCount ?? 0} expedientes
                  </span>
                </div>

                {(client.email || client.phone) && (
                  <div className="mt-3 space-y-1 border-t border-stone-100 pt-2.5 text-xs text-slate-600">
                    {client.email && (
                      <p className="flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        <span>{client.email}</span>
                      </p>
                    )}
                    {client.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        <span>{client.phone}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        </>
      )}

      {/* Create/Edit modal */}
      <ClientFormModal
        open={modalOpen}
        client={editingClient}
        onClose={() => {
          setModalOpen(false);
          setEditingClient(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDeleteModal
        open={Boolean(confirmDelete)}
        titleId="delete-client-title"
        title="Eliminar cliente"
        busy={Boolean(deletingId)}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleDeleteConfirmed()}
        description={
          <>
            ¿Seguro que deseas eliminar a{" "}
            <span className="font-semibold text-navy-950">{confirmDelete?.fullName}</span>? Se
            eliminarán también sus expedientes y documentos asociados.
          </>
        }
      />
      <ConfirmDeleteModal
        open={confirmBulkDelete}
        titleId="bulk-delete-clients-title"
        title="Eliminar clientes seleccionados"
        busy={bulkDeleting}
        onCancel={() => setConfirmBulkDelete(false)}
        onConfirm={() => void handleBulkDeleteConfirmed()}
        description={
          <>
            ¿Seguro que deseas eliminar{" "}
            <span className="font-semibold text-navy-950">
              {selection.selectedCount}{" "}
              {selection.selectedCount === 1 ? "cliente" : "clientes"}
            </span>
            ? Se eliminarán también sus expedientes y documentos asociados.
          </>
        }
      />
    </div>
  );
}
