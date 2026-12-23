import {
  Briefcase,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { GlobalSearchModal } from "./GlobalSearchModal";
import { apiRequest } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { DEADLINES_CHANGED_EVENT } from "../lib/deadlines-events";

const NAV_ITEMS = [
  { to: "/", label: "Hoy en el despacho", icon: LayoutDashboard, end: true },
  { to: "/clientes", label: "Clientes", icon: Users, end: false },
  { to: "/expedientes", label: "Expedientes", icon: Briefcase, end: false },
  { to: "/archivos", label: "Archivos", icon: FileText, end: false },
  { to: "/asistente", label: "Asistente IA", icon: Sparkles, end: false },
] as const;

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [criticalDeadlines, setCriticalDeadlines] = useState(0);

  const loadCriticalDeadlines = useCallback(async () => {
    try {
      const data = await apiRequest<{ critical: number }>("/api/plazos?summary=critical");
      setCriticalDeadlines(typeof data.critical === "number" ? data.critical : 0);
    } catch {
      // No bloquear la navegación si falla el contador secundario
    }
  }, []);

  useEffect(() => {
    void loadCriticalDeadlines();
    function handleDeadlinesChanged() {
      void loadCriticalDeadlines();
    }
    window.addEventListener(DEADLINES_CHANGED_EVENT, handleDeadlinesChanged);
    return () => window.removeEventListener(DEADLINES_CHANGED_EVENT, handleDeadlinesChanged);
  }, [loadCriticalDeadlines]);

  useEffect(() => {
    function handleGlobalKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }

  const initials = user?.name
    ? user.name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? "")
        .join("")
    : "AB";

  const criticalBadgeLabel = criticalDeadlines > 99 ? "99+" : String(criticalDeadlines);

  return (
    <div className="flex min-h-screen bg-[#f8f7f4] text-slate-900 print:block print:bg-white">
      {/* Sidebar desktop */}
      <aside className="hidden w-64 shrink-0 flex-col bg-navy-950 text-slate-100 lg:flex print:hidden">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gold-500/20 text-gold-400 ring-1 ring-gold-500/40">
            <Scale className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-serif text-base font-semibold tracking-tight text-white">
              LexDespacho
            </p>
            <p className="truncate text-[11px] uppercase tracking-[0.16em] text-gold-400">
              CRM Jurídico
            </p>
          </div>
        </div>

        {/* Global search trigger (EXT-02) */}
        <div className="px-3 pt-4">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Abrir búsqueda global (Ctrl + K)"
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300 transition-colors hover:border-gold-500/40 hover:bg-white/10 hover:text-white"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 text-gold-400" />
              <span>Buscar en el despacho...</span>
            </span>
            <kbd className="shrink-0 rounded border border-white/15 bg-navy-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              Ctrl K
            </kbd>
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const showCriticalBadge = item.to === "/" && criticalDeadlines > 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  [
                    "flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-gold-500/15 text-gold-400 ring-1 ring-gold-500/30"
                      : "text-slate-300 hover:bg-white/5 hover:text-white",
                  ].join(" ")
                }
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {showCriticalBadge && (
                  <span
                    data-testid="sidebar-critical-badge"
                    title={`${criticalDeadlines} plazo${criticalDeadlines === 1 ? "" : "s"} crítico${criticalDeadlines === 1 ? "" : "s"} (vencidos o ≤ 3 días)`}
                    className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-xs"
                  >
                    {criticalBadgeLabel}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-500/20 text-xs font-semibold text-gold-400 ring-1 ring-gold-500/40">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user?.name}</p>
              <p className="truncate text-xs text-slate-400">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            {loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden print:hidden">
          <button
            type="button"
            className="fixed inset-0 bg-slate-950/60"
            aria-label="Cerrar menú"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-navy-950 text-slate-100 shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gold-500/20 text-gold-400">
                  <Scale className="h-5 w-5" />
                </div>
                <span className="font-serif text-base font-semibold text-white">LexDespacho</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
                aria-label="Cerrar navegación"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-3 pt-4">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setSearchOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-gold-400" />
                <span>Buscar en el despacho...</span>
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const showCriticalBadge = item.to === "/" && criticalDeadlines > 0;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      [
                        "flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-gold-500/15 text-gold-400 ring-1 ring-gold-500/30"
                          : "text-slate-300 hover:bg-white/5 hover:text-white",
                      ].join(" ")
                    }
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {showCriticalBadge && (
                      <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {criticalBadgeLabel}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4">
              <p className="truncate text-sm font-medium text-white">{user?.name}</p>
              <p className="truncate text-xs text-slate-400">{user?.email}</p>
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" />
                {loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-stone-200 bg-white px-4 lg:hidden print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="relative rounded-lg p-2 text-slate-700 hover:bg-stone-100"
              aria-label="Abrir navegación"
            >
              <Menu className="h-5 w-5" />
              {criticalDeadlines > 0 && (
                <span
                  aria-label={`${criticalDeadlines} plazos críticos`}
                  className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white"
                />
              )}
            </button>
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-gold-600" />
              <span className="font-serif text-base font-semibold text-navy-950">LexDespacho</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Buscar en el despacho"
              className="rounded-lg p-2 text-slate-600 hover:bg-stone-100"
            >
              <Search className="h-4.5 w-4.5" />
            </button>
            <span className="text-xs font-medium text-slate-500">{initials}</span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
