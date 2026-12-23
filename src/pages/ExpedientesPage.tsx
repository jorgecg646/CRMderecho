import {
  Briefcase,
  Building2,
  CalendarClock,
  FileText,
  KanbanSquare,
  List,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BulkSelectionBar } from "../components/BulkSelectionBar";
import { CaseJurisdictionBadge, CasePhaseBadge } from "../components/CaseBadges";
import { CaseFormModal } from "../components/CaseFormModal";
import { CasesKanbanBoard } from "../components/CasesKanbanBoard";
import { ConfirmDeleteModal } from "../components/ConfirmDeleteModal";
import { ApiError, apiRequest } from "../lib/api";
import { bulkDeleteByEndpoint } from "../lib/bulk-delete";
import { useBulkSelection } from "../lib/use-bulk-selection";
import {
  CASE_PHASE_LABELS,
  CASE_PHASES,
  type CasePhase,
  type CaseRecord,
} from "../lib/validation/cases";
import type { ClientRecord } from "../lib/validation/clients";

export function ExpedientesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClientId = searchParams.get("clientId") ?? "";

  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [phaseFilter, setPhaseFilter] = useState<CasePhase | "">("");
  const [clientFilter, setClientFilter] = useState(initialClientId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState<CaseRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CaseRecord | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const selection = useBulkSelection(cases);

  async function handleBulkDeleteConfirmed() {
    setBulkDeleting(true);
    setError(null);
    try {
      const { failedCount } = await bulkDeleteByEndpoint(
        "/api/expedientes",
        selection.selectedIds,
      );
      setConfirmBulkDelete(false);
      selection.clear();
      await fetchCases();
      if (failedCount > 0) {
        setError(`No se pudieron eliminar ${failedCount} expedientes. Inténtalo de nuevo.`);
      }
    } finally {
      setBulkDeleting(false);
    }
  }
  const [viewMode, setViewMode] = useState<"lista" | "kanban">(() => {
    try {
      return window.localStorage.getItem("lexdespacho_cases_view") === "kanban"
        ? "kanban"
        : "lista";
    } catch {
      return "lista";
    }
  });
  const [movingCaseId, setMovingCaseId] = useState<string | null>(null);

  function changeViewMode(next: "lista" | "kanban") {
    setViewMode(next);
    try {
      window.localStorage.setItem("lexdespacho_cases_view", next);
    } catch {
      // Sin almacenamiento local disponible
    }
  }

  async function handleMovePhase(item: CaseRecord, nextPhase: CasePhase) {
    if (item.phase === nextPhase) return;
    const prevPhase = item.phase;
    setMovingCaseId(item.id);
    setError(null);
    setCases((prev) =>
      prev.map((c) => (c.id === item.id ? { ...c, phase: nextPhase } : c)),
    );
    try {
      const data = await apiRequest<{ case: CaseRecord }>(`/api/expedientes/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ phase: nextPhase }),
      });
      setCases((prev) =>
        prev.map((c) => (c.id === item.id ? data.case : c)),
      );
      if (phaseFilter && phaseFilter !== nextPhase) {
        setCases((prev) => prev.filter((c) => c.id !== item.id));
      }
    } catch (err) {
      setCases((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, phase: prevPhase } : c)),
      );
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo cambiar la fase del expediente.",
      );
    } finally {
      setMovingCaseId(null);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    apiRequest<{ clients: ClientRecord[] }>("/api/clientes")
      .then((data) => setClients(data.clients))
      .catch(() => {
        // El filtro por cliente es opcional; no bloqueamos el listado de expedientes
      });
  }, []);

  const fetchCases = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (phaseFilter) params.set("estado", phaseFilter);
      if (clientFilter) params.set("clientId", clientFilter);
      const qs = params.toString();
      const data = await apiRequest<{ cases: CaseRecord[] }>(
        `/api/expedientes${qs ? `?${qs}` : ""}`,
      );
      setCases(data.cases);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo cargar el listado de expedientes.");
      }
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, phaseFilter, clientFilter]);

  useEffect(() => {
    void fetchCases();
  }, [fetchCases]);

  function handleClientFilterChange(nextClientId: string) {
    setClientFilter(nextClientId);
    const next = new URLSearchParams(searchParams);
    if (nextClientId) {
      next.set("clientId", nextClientId);
    } else {
      next.delete("clientId");
    }
    setSearchParams(next, { replace: true });
  }

  function openCreate() {
    setEditingCase(null);
    setModalOpen(true);
  }

  function openEdit(item: CaseRecord) {
    setEditingCase(item);
    setModalOpen(true);
  }

  function handleSaved() {
    setModalOpen(false);
    setEditingCase(null);
    void fetchCases();
  }

  async function handleDeleteConfirmed() {
    if (!confirmDelete) return;
    setDeletingId(confirmDelete.id);
    setError(null);
    try {
      await apiRequest<{ ok: boolean }>(`/api/expedientes/${confirmDelete.id}`, {
        method: "DELETE",
      });
      setConfirmDelete(null);
      await fetchCases();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo eliminar el expediente.");
      }
    } finally {
      setDeletingId(null);
    }
  }

  const hasFilters = Boolean(debouncedQuery || phaseFilter || clientFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">
            Asuntos jurídicos
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-navy-950">Expedientes</h1>
          <p className="mt-1 text-sm text-slate-500">
            Controla cada asunto vinculado a su cliente, fase procesal, órgano judicial y parte
            contraria.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div
            className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5 shadow-xs"
            role="group"
            aria-label="Modo de vista de expedientes"
          >
            <button
              type="button"
              onClick={() => changeViewMode("lista")}
              aria-pressed={viewMode === "lista"}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === "lista"
                  ? "bg-navy-950 text-white"
                  : "text-slate-600 hover:bg-stone-100 hover:text-navy-950"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Lista
            </button>
            <button
              type="button"
              onClick={() => changeViewMode("kanban")}
              aria-pressed={viewMode === "kanban"}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === "kanban"
                  ? "bg-navy-950 text-white"
                  : "text-slate-600 hover:bg-stone-100 hover:text-navy-950"
              }`}
            >
              <KanbanSquare className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy-950 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-navy-800"
          >
            <Plus className="h-4 w-4" />
            Nuevo expediente
          </button>
        </div>
      </div>

      {/* Search & filters */}
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="expedientes-search"
              name="q"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por referencia, título, cliente, nº autos, juzgado o parte contraria..."
              aria-label="Buscar expedientes"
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

          <select
            id="expedientes-client-filter"
            name="clientId"
            value={clientFilter}
            onChange={(e) => handleClientFilterChange(e.target.value)}
            aria-label="Filtrar por cliente"
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none md:w-64"
          >
            <option value="">Todos los clientes</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por fase procesal">
          <button
            type="button"
            onClick={() => setPhaseFilter("")}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              phaseFilter === ""
                ? "bg-navy-950 text-white"
                : "bg-stone-100 text-slate-600 hover:bg-stone-200"
            }`}
          >
            Todas las fases
          </button>
          {CASE_PHASES.map((phase) => (
            <button
              key={phase}
              type="button"
              onClick={() => setPhaseFilter(phase)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                phaseFilter === phase
                  ? "bg-navy-950 text-white"
                  : "bg-stone-100 text-slate-600 hover:bg-stone-200"
              }`}
            >
              {CASE_PHASE_LABELS[phase]}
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
            onClick={() => void fetchCases()}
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
          <p className="mt-3 text-sm text-slate-500">Cargando expedientes...</p>
        </div>
      ) : cases.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
            <Briefcase className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-serif text-xl text-navy-950">
            {hasFilters ? "Sin expedientes coincidentes" : "Todavía no hay expedientes"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            {hasFilters
              ? "Prueba con otra búsqueda o limpia los filtros activos."
              : "Abre el primer asunto y vincúlalo a un cliente para seguir sus fases, plazos y documentos."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPhaseFilter("");
                  handleClientFilterChange("");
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
              Crear expediente
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              {cases.length} {cases.length === 1 ? "expediente encontrado" : "expedientes encontrados"}
            </p>
            {viewMode === "kanban" && (
              <p className="text-xs text-slate-400">
                Arrastra una tarjeta o usa su selector para cambiarla de fase
              </p>
            )}
          </div>

          {viewMode === "kanban" ? (
            <CasesKanbanBoard
              cases={cases}
              movingCaseId={movingCaseId}
              onMovePhase={handleMovePhase}
              onEdit={openEdit}
            />
          ) : (
            <>
              <BulkSelectionBar
                selectedCount={selection.selectedCount}
                totalCount={cases.length}
                singularLabel="expediente"
                pluralLabel="expedientes"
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
                      aria-label="Seleccionar todos los expedientes"
                      checked={selection.allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = selection.someSelected;
                      }}
                      onChange={selection.toggleAll}
                      className="h-4 w-4 rounded border-stone-300 text-navy-950 focus:ring-gold-500"
                    />
                  </th>
                  <th className="px-4 py-3 font-medium">Expediente</th>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Órgano / Autos</th>
                  <th className="px-4 py-3 font-medium">Fase / Jurisdicción</th>
                  <th className="px-4 py-3 text-center font-medium">Resumen</th>
                  <th className="px-5 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {cases.map((item) => {
                  const isChecked = selection.isSelected(item.id);
                  return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      isChecked ? "bg-gold-100/25" : "hover:bg-stone-50/60"
                    }`}
                  >
                    <td className="py-4 pl-5 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${item.referenceCode}`}
                        checked={isChecked}
                        onChange={() => selection.toggle(item.id)}
                        className="h-4 w-4 rounded border-stone-300 text-navy-950 focus:ring-gold-500"
                      />
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        to={`/expedientes/${item.id}`}
                        className="font-medium text-navy-950 hover:text-gold-600"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {item.referenceCode}
                        {item.oppositeParty ? ` · vs. ${item.oppositeParty}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        to={`/clientes/${item.clientId}`}
                        className="inline-flex items-center gap-1.5 text-sm text-slate-700 hover:text-gold-600"
                      >
                        <User className="h-3.5 w-3.5 text-slate-400" />
                        <span>{item.clientName ?? "Cliente"}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {item.courtName ? (
                        <p className="flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{item.courtName}</span>
                        </p>
                      ) : null}
                      {item.courtNumber ? (
                        <p className="mt-0.5 font-mono text-slate-500">{item.courtNumber}</p>
                      ) : null}
                      {!item.courtName && !item.courtNumber && (
                        <span className="text-slate-400">Sin asignar</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CasePhaseBadge phase={item.phase} />
                        <CaseJurisdictionBadge jurisdiction={item.jurisdiction} />
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <div className="inline-flex items-center gap-2 text-xs text-slate-600">
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5"
                          title="Plazos pendientes"
                        >
                          <CalendarClock className="h-3 w-3 text-slate-400" />
                          {item.pendingDeadlinesCount ?? 0}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5"
                          title="Documentos"
                        >
                          <FileText className="h-3 w-3 text-slate-400" />
                          {item.documentsCount ?? 0}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 hover:text-navy-950"
                          title="Editar expediente"
                          aria-label={`Editar ${item.referenceCode}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          title="Eliminar expediente"
                          aria-label={`Eliminar ${item.referenceCode}`}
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
            {cases.map((item) => {
              const isChecked = selection.isSelected(item.id);
              return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 shadow-xs transition-colors ${
                  isChecked ? "border-gold-400 bg-gold-100/20" : "border-stone-200 bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${item.referenceCode}`}
                      checked={isChecked}
                      onChange={() => selection.toggle(item.id)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-stone-300 text-navy-950 focus:ring-gold-500"
                    />
                    <div className="min-w-0">
                    <Link
                      to={`/expedientes/${item.id}`}
                      className="block font-medium text-navy-950 hover:text-gold-600"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-0.5 font-mono text-xs text-slate-500">{item.referenceCode}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100"
                      aria-label={`Editar ${item.referenceCode}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Eliminar ${item.referenceCode}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <CasePhaseBadge phase={item.phase} />
                  <CaseJurisdictionBadge jurisdiction={item.jurisdiction} />
                </div>

                <div className="mt-3 space-y-1 border-t border-stone-100 pt-2.5 text-xs text-slate-600">
                  <p>
                    <Link
                      to={`/clientes/${item.clientId}`}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-gold-600"
                    >
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      <span>{item.clientName ?? "Cliente"}</span>
                    </Link>
                  </p>
                  {item.oppositeParty && (
                    <p className="text-slate-500">Parte contraria: {item.oppositeParty}</p>
                  )}
                  {item.courtName && <p className="text-slate-500">{item.courtName}</p>}
                </div>
              </div>
              );
            })}
          </div>
            </>
          )}
        </>
      )}

      <CaseFormModal
        open={modalOpen}
        caseItem={editingCase}
        defaultClientId={clientFilter || undefined}
        onClose={() => {
          setModalOpen(false);
          setEditingCase(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDeleteModal
        open={Boolean(confirmDelete)}
        titleId="delete-case-title"
        title="Eliminar expediente"
        busy={Boolean(deletingId)}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleDeleteConfirmed()}
        description={
          <>
            ¿Seguro que deseas eliminar{" "}
            <span className="font-semibold text-navy-950">{confirmDelete?.referenceCode}</span> (
            {confirmDelete?.title})? Se eliminarán también sus plazos y actuaciones asociadas.
          </>
        }
      />
      <ConfirmDeleteModal
        open={confirmBulkDelete}
        titleId="bulk-delete-cases-title"
        title="Eliminar expedientes seleccionados"
        busy={bulkDeleting}
        onCancel={() => setConfirmBulkDelete(false)}
        onConfirm={() => void handleBulkDeleteConfirmed()}
        description={
          <>
            ¿Seguro que deseas eliminar{" "}
            <span className="font-semibold text-navy-950">
              {selection.selectedCount}{" "}
              {selection.selectedCount === 1 ? "expediente" : "expedientes"}
            </span>
            ? Se eliminarán también sus plazos y actuaciones asociadas.
          </>
        }
      />
    </div>
  );
}
