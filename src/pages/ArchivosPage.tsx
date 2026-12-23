import {
  Briefcase,
  Download,
  Eye,
  FileText,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AiAnalysisModal } from "../components/AiAnalysisModal";
import { BulkSelectionBar } from "../components/BulkSelectionBar";
import { ConfirmDeleteModal } from "../components/ConfirmDeleteModal";
import { DocumentPreviewModal } from "../components/DocumentPreviewModal";
import { ApiError, apiRequest } from "../lib/api";
import { bulkDeleteByEndpoint } from "../lib/bulk-delete";
import { formatDate } from "../lib/format";
import { useBulkSelection } from "../lib/use-bulk-selection";
import type { CaseRecord } from "../lib/validation/cases";
import type { ClientRecord } from "../lib/validation/clients";
import {
  ALLOWED_ACCEPT_ATTR,
  ALLOWED_EXTENSIONS_LABEL,
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_TYPES,
  formatFileSize,
  isPreviewableMime,
  validateDocumentFileMeta,
  type DocumentRecord,
  type DocumentType,
} from "../lib/validation/documents";

export function ArchivosPage() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());
  const [docTypeFilter, setDocTypeFilter] = useState<DocumentType | "">("");
  const [clientFilter, setClientFilter] = useState(searchParams.get("clientId") ?? "");
  const [caseFilter, setCaseFilter] = useState(searchParams.get("caseId") ?? "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadClientId, setUploadClientId] = useState(searchParams.get("clientId") ?? "");
  const [uploadCaseId, setUploadCaseId] = useState(searchParams.get("caseId") ?? "");
  const [uploadDocType, setUploadDocType] = useState<DocumentType>("otro");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [aiDoc, setAiDoc] = useState<DocumentRecord | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<DocumentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const selection = useBulkSelection(documents);

  async function handleBulkDeleteConfirmed() {
    setBulkDeleting(true);
    setError(null);
    try {
      const { failedCount } = await bulkDeleteByEndpoint("/api/archivos", selection.selectedIds);
      setConfirmBulkDelete(false);
      selection.clear();
      await fetchDocuments();
      if (failedCount > 0) {
        setError(`No se pudieron eliminar ${failedCount} archivos. Inténtalo de nuevo.`);
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  useEffect(() => {
    const paramQ = searchParams.get("q") ?? "";
    const paramClient = searchParams.get("clientId") ?? "";
    const paramCase = searchParams.get("caseId") ?? "";
    if (paramQ) {
      setQuery(paramQ);
      setDebouncedQuery(paramQ.trim());
    }
    if (paramClient) setClientFilter(paramClient);
    if (paramCase) setCaseFilter(paramCase);
  }, [searchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ clients: ClientRecord[] }>("/api/clientes"),
      apiRequest<{ cases: CaseRecord[] }>("/api/expedientes"),
    ])
      .then(([cData, kData]) => {
        setClients(cData.clients);
        setCases(kData.cases);
      })
      .catch(() => {
        // Los selectores se rellenarán cuando haya datos disponibles
      });
  }, []);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (docTypeFilter) params.set("docType", docTypeFilter);
      if (clientFilter) params.set("clientId", clientFilter);
      if (caseFilter) params.set("caseId", caseFilter);
      const qs = params.toString();
      const data = await apiRequest<{ documents: DocumentRecord[] }>(
        `/api/archivos${qs ? `?${qs}` : ""}`,
      );
      setDocuments(data.documents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron cargar los documentos.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, docTypeFilter, clientFilter, caseFilter]);

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  const availableUploadCases = uploadClientId
    ? cases.filter((item) => item.clientId === uploadClientId)
    : cases;

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validation = validateDocumentFileMeta(file.name, file.size);
    if (validation) {
      setSelectedFile(null);
      setUploadError(validation);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setSelectedFile(file);
  }

  async function handleUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError("Selecciona un archivo para subir.");
      return;
    }
    if (!uploadClientId && !uploadCaseId) {
      setUploadError("Asocia el archivo a un cliente o a un expediente.");
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      if (uploadClientId) fd.append("clientId", uploadClientId);
      if (uploadCaseId) fd.append("caseId", uploadCaseId);
      fd.append("docType", uploadDocType);

      await apiRequest<{ document: DocumentRecord }>("/api/archivos", {
        method: "POST",
        body: fd,
      });

      setSelectedFile(null);
      setUploadDocType("otro");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setUploadOpen(false);
      await fetchDocuments();
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : "No se pudo subir el archivo.");
    } finally {
      setUploading(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingDoc) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest<{ ok: boolean }>(`/api/archivos/${deletingDoc.id}`, {
        method: "DELETE",
      });
      setDeletingDoc(null);
      await fetchDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo eliminar el archivo.");
    } finally {
      setDeleting(false);
    }
  }

  const hasFilters = Boolean(debouncedQuery || docTypeFilter || clientFilter || caseFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">
            Gestión documental
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-navy-950">Archivos</h1>
          <p className="mt-1 text-sm text-slate-500">
            Almacenamiento privado en Netlify Blobs con acceso autenticado ({ALLOWED_EXTENSIONS_LABEL}, máx. 4 MB).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setUploadOpen(true);
            setUploadError(null);
          }}
          className="inline-flex items-center justify-center gap-2 self-start rounded-lg bg-navy-950 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-navy-800 sm:self-auto"
        >
          <Upload className="h-4 w-4" />
          Subir documento
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="archivos-search"
              name="q"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre de archivo, cliente, expediente o resumen IA..."
              aria-label="Buscar archivos"
              className="w-full rounded-lg border border-stone-300 bg-stone-50/60 py-2 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-gold-500 focus:bg-white focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            id="archivos-client-filter"
            name="clientId"
            value={clientFilter}
            onChange={(e) => {
              setClientFilter(e.target.value);
              setCaseFilter("");
            }}
            aria-label="Filtrar por cliente"
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none md:w-56"
          >
            <option value="">Todos los clientes</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName}
              </option>
            ))}
          </select>

          <select
            id="archivos-case-filter"
            name="caseId"
            value={caseFilter}
            onChange={(e) => setCaseFilter(e.target.value)}
            aria-label="Filtrar por expediente"
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none md:w-56"
          >
            <option value="">Todos los expedientes</option>
            {(clientFilter ? cases.filter((k) => k.clientId === clientFilter) : cases).map((k) => (
              <option key={k.id} value={k.id}>
                {k.referenceCode} · {k.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por tipo">
          <button
            type="button"
            onClick={() => setDocTypeFilter("")}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              docTypeFilter === ""
                ? "bg-navy-950 text-white"
                : "bg-stone-100 text-slate-600 hover:bg-stone-200"
            }`}
          >
            Todos
          </button>
          {DOCUMENT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setDocTypeFilter(t)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                docTypeFilter === t
                  ? "bg-navy-950 text-white"
                  : "bg-stone-100 text-slate-600 hover:bg-stone-200"
              }`}
            >
              {DOCUMENT_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchDocuments()}
            className="self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 sm:self-auto"
          >
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-stone-200 bg-white p-10 text-center shadow-xs">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-gold-600" />
          <p className="mt-3 text-sm text-slate-500">Cargando documentos...</p>
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
            <FileText className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-serif text-xl text-navy-950">
            {hasFilters ? "Sin documentos coincidentes" : "Todavía no hay archivos"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            {hasFilters
              ? "Prueba con otra búsqueda o limpia los filtros activos."
              : "Sube demandas, notificaciones, contratos o pruebas vinculadas a tus clientes."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setDocTypeFilter("");
                  setClientFilter("");
                  setCaseFilter("");
                }}
                className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-stone-50"
              >
                Limpiar filtros
              </button>
            )}
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-950 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800"
            >
              <Upload className="h-4 w-4" />
              Subir documento
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-xs font-medium text-slate-500">
            {documents.length} {documents.length === 1 ? "archivo" : "archivos"}
          </p>

          <BulkSelectionBar
            selectedCount={selection.selectedCount}
            totalCount={documents.length}
            singularLabel="archivo"
            pluralLabel="archivos"
            busy={bulkDeleting}
            onSelectAll={selection.selectAll}
            onClear={selection.clear}
            onDelete={() => setConfirmBulkDelete(true)}
          />

          <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50/80 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-10 py-3 pl-5 pr-2">
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todos los archivos"
                        checked={selection.allSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = selection.someSelected;
                        }}
                        onChange={selection.toggleAll}
                        className="h-4 w-4 rounded border-stone-300 text-navy-950 focus:ring-gold-500"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Archivo</th>
                    <th className="px-4 py-3 font-medium">Cliente / Expediente</th>
                    <th className="px-4 py-3 font-medium">Tipo</th>
                    <th className="px-4 py-3 font-medium">Tamaño / Fecha</th>
                    <th className="px-5 py-3 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {documents.map((doc) => {
                    const isChecked = selection.isSelected(doc.id);
                    return (
                    <tr
                      key={doc.id}
                      className={`transition-colors ${
                        isChecked ? "bg-gold-100/25" : "hover:bg-stone-50/60"
                      }`}
                    >
                      <td className="py-4 pl-5 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${doc.filename}`}
                          checked={isChecked}
                          onChange={() => selection.toggle(doc.id)}
                          className="h-4 w-4 rounded border-stone-300 text-navy-950 focus:ring-gold-500"
                        />
                      </td>
                      <td className="px-4 py-4">
                        <p className="max-w-xs truncate font-medium text-navy-950" title={doc.filename}>
                          {doc.filename}
                        </p>
                        {doc.aiSummary && (
                          <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500">
                            IA: {doc.aiSummary}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/clientes/${doc.clientId}`}
                            className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-gold-600"
                          >
                            <User className="h-3.5 w-3.5 text-slate-400" />
                            <span>{doc.clientName ?? "Cliente"}</span>
                          </Link>
                          {doc.clientGdprConsent === false && (
                            <span
                              title="Consentimiento RGPD pendiente"
                              className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-500/30"
                            >
                              Sin RGPD
                            </span>
                          )}
                        </div>
                        {doc.caseId && (
                          <p className="mt-1">
                            <Link
                              to={`/expedientes/${doc.caseId}`}
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-gold-600"
                            >
                              <Briefcase className="h-3 w-3 text-slate-400" />
                              <span>{doc.caseReferenceCode ?? doc.caseTitle}</span>
                            </Link>
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {DOCUMENT_TYPE_LABELS[doc.docType] ?? doc.docType}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-500">
                        <p>{formatFileSize(doc.sizeBytes)}</p>
                        <p className="mt-0.5">{formatDate(doc.uploadedAt)}</p>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setAiDoc(doc)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                              doc.hasAiAnalysis
                                ? "bg-gold-50 text-gold-700 ring-1 ring-gold-500/25 hover:bg-gold-100"
                                : "border border-stone-200 bg-white text-navy-950 hover:border-gold-400 hover:bg-gold-50/50"
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{doc.hasAiAnalysis ? "Ver IA" : "Analizar IA"}</span>
                          </button>
                          {isPreviewableMime(doc.mimeType) && (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              title="Vista previa"
                              aria-label={`Previsualizar ${doc.filename}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 hover:text-navy-950"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          )}
                          <a
                            href={`/api/archivos/${doc.id}?download=1`}
                            title="Descargar"
                            aria-label={`Descargar ${doc.filename}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 hover:text-navy-950"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setDeletingDoc(doc)}
                            title="Eliminar"
                            aria-label={`Eliminar ${doc.filename}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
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
          </div>
        </>
      )}

      {/* Upload modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-doc-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
              <h2 id="upload-doc-title" className="font-serif text-xl text-navy-950">
                Subir documento
              </h2>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                disabled={uploading}
                aria-label="Cerrar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleUpload(e)} className="space-y-4 p-6">
              {uploadError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                >
                  {uploadError}
                </div>
              )}

              <div>
                <label htmlFor="upload-client" className="block text-sm font-medium text-slate-700">
                  Cliente <span className="text-red-600">*</span>
                </label>
                <select
                  id="upload-client"
                  value={uploadClientId}
                  onChange={(e) => {
                    setUploadClientId(e.target.value);
                    setUploadCaseId("");
                  }}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                >
                  <option value="">Selecciona un cliente</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="upload-case" className="block text-sm font-medium text-slate-700">
                  Expediente (opcional)
                </label>
                <select
                  id="upload-case"
                  value={uploadCaseId}
                  onChange={(e) => {
                    const nextCaseId = e.target.value;
                    setUploadCaseId(nextCaseId);
                    if (nextCaseId && !uploadClientId) {
                      const found = cases.find((k) => k.id === nextCaseId);
                      if (found) setUploadClientId(found.clientId);
                    }
                  }}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                >
                  <option value="">Sin expediente concreto</option>
                  {availableUploadCases.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.referenceCode} · {k.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="upload-type" className="block text-sm font-medium text-slate-700">
                  Tipo de documento
                </label>
                <select
                  id="upload-type"
                  value={uploadDocType}
                  onChange={(e) => setUploadDocType(e.target.value as DocumentType)}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20 focus:outline-none"
                >
                  {DOCUMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {DOCUMENT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="upload-file" className="block text-sm font-medium text-slate-700">
                  Archivo <span className="text-red-600">*</span>
                </label>
                <input
                  id="upload-file"
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_ACCEPT_ATTR}
                  onChange={handleFileChange}
                  className="mt-1.5 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-950 file:px-3 file:py-2 file:text-xs file:font-medium file:text-white hover:file:bg-navy-800"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Formatos permitidos: {ALLOWED_EXTENSIONS_LABEL}. Tamaño máximo: 4 MB.
                </p>
              </div>

              <div className="flex justify-end gap-2 border-t border-stone-100 pt-4">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  disabled={uploading}
                  className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 rounded-lg bg-navy-950 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {uploading ? "Subiendo..." : "Subir archivo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AiAnalysisModal
        open={Boolean(aiDoc)}
        documentId={aiDoc?.id ?? null}
        caseId={aiDoc?.caseId ?? null}
        filename={aiDoc?.filename ?? ""}
        clientGdprConsent={aiDoc?.clientGdprConsent ?? null}
        hasAiAnalysis={Boolean(aiDoc?.hasAiAnalysis)}
        onClose={() => setAiDoc(null)}
        onAnalyzed={(docId, summary) => {
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === docId ? { ...d, hasAiAnalysis: true, aiSummary: summary } : d,
            ),
          );
        }}
      />

      <DocumentPreviewModal document={previewDoc} onClose={() => setPreviewDoc(null)} />

      <ConfirmDeleteModal
        open={Boolean(deletingDoc)}
        titleId="delete-doc-title"
        title="Eliminar archivo"
        busy={deleting}
        onCancel={() => setDeletingDoc(null)}
        onConfirm={() => void handleConfirmDelete()}
        description={
          <>
            ¿Seguro que deseas eliminar{" "}
            <span className="font-semibold text-navy-950">{deletingDoc?.filename}</span>? Esta
            acción elimina el fichero de Netlify Blobs y su registro.
          </>
        }
      />
      <ConfirmDeleteModal
        open={confirmBulkDelete}
        titleId="bulk-delete-docs-title"
        title="Eliminar archivos seleccionados"
        busy={bulkDeleting}
        onCancel={() => setConfirmBulkDelete(false)}
        onConfirm={() => void handleBulkDeleteConfirmed()}
        description={
          <>
            ¿Seguro que deseas eliminar{" "}
            <span className="font-semibold text-navy-950">
              {selection.selectedCount}{" "}
              {selection.selectedCount === 1 ? "archivo" : "archivos"}
            </span>
            ? Se eliminarán de Netlify Blobs y de la base de datos.
          </>
        }
      />
    </div>
  );
}
