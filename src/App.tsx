import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./lib/auth-context";
import { DashboardPage } from "./pages/DashboardPage";
import { ArchivosPage } from "./pages/ArchivosPage";
import { AsistentePage } from "./pages/AsistentePage";
import { ClienteDetailPage } from "./pages/ClienteDetailPage";
import { ClientesPage } from "./pages/ClientesPage";
import { ExpedienteDetailPage } from "./pages/ExpedienteDetailPage";
import { ExpedientesPage } from "./pages/ExpedientesPage";
import { LoginPage } from "./pages/LoginPage";

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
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
      </AuthProvider>
    </BrowserRouter>
  );
}
export default App;
