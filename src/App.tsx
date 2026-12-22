import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./lib/auth-context";
import { DashboardPage } from "./pages/DashboardPage";
import { ClienteDetailPage } from "./pages/ClienteDetailPage";
import { ClientesPage } from "./pages/ClientesPage";
import { LoginPage } from "./pages/LoginPage";
import { SectionPlaceholderPage } from "./pages/SectionPlaceholderPage";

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
              <Route
                path="/expedientes"
                element={
                  <SectionPlaceholderPage
                    title="Expedientes"
                    description="Aquí gestionarás los asuntos vinculados a cada cliente, su fase procesal, parte contraria, bitácora de actuaciones y plazos."
                  />
                }
              />
              <Route
                path="/archivos"
                element={
                  <SectionPlaceholderPage
                    title="Archivos"
                    description="Aquí subirás, buscarás y descargarás documentación autenticada asociada a clientes o expedientes, con análisis por IA."
                  />
                }
              />
              <Route
                path="/asistente"
                element={
                  <SectionPlaceholderPage
                    title="Asistente IA"
                    description="Aquí consultarás próximos vencimientos y resúmenes de expedientes basándote únicamente en los datos reales del despacho."
                  />
                }
              />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
export default App;
