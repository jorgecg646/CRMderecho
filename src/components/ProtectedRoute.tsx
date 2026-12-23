import { Scale } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth-context";

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f7f4] text-slate-600">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-950 text-gold-400 shadow-sm">
          <Scale className="h-6 w-6 animate-pulse" />
        </div>
        <p className="mt-4 text-sm font-medium">Comprobando sesión del despacho...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}
