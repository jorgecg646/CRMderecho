import { Loader2 } from "lucide-react";
import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./lib/auth-context";
import { LoginPage } from "./pages/LoginPage";

// Carga diferida por ruta (code-splitting): reduce el bundle inicial y mantiene
// transiciones fluidas al descargar solo la vista que el usuario abre.
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const ClientesPage = lazy(() =>
  import("./pages/ClientesPage").then((m) => ({ default: m.ClientesPage })),
);
const ClienteDetailPage = lazy(() =>
  import("./pages/ClienteDetailPage").then((m) => ({ default: m.ClienteDetailPage })),
);
const ExpedientesPage = lazy(() =>
  import("./pages/ExpedientesPage").then((m) => ({ default: m.ExpedientesPage })),
);
const ExpedienteDetailPage = lazy(() =>
  import("./pages/ExpedienteDetailPage").then((m) => ({ default: m.ExpedienteDetailPage })),
);
const ArchivosPage = lazy(() =>
  import("./pages/ArchivosPage").then((m) => ({ default: m.ArchivosPage })),
);
const AsistentePage = lazy(() =>
  import("./pages/AsistentePage").then((m) => ({ default: m.AsistentePage })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-[240px] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-gold-600" aria-label="Cargando sección" />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="/clientes" element={<ClientesPage />} />
                <Route path="/clientes/:id" element={<ClienteDetailPage />} />
                <Route path="/expedientes" element={<ExpedientesPage />} />
                <Route path="/expedientes/:id" element={<ExpedienteDetailPage />} />
                <Route path="/archivos" element={<ArchivosPage />} />
                <Route path="/asistente" element={<AsistentePage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
