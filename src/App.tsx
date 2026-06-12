import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { TenantProvider, useTenant } from "@/contexts/TenantContext";
import AppLayout from "@/components/AppLayout";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Dashboard from "@/pages/Dashboard";
import Librat from "@/pages/Librat";
import Nxenesit from "@/pages/Nxenesit";
import Huazimet from "@/pages/Huazimet";
import Kategorite from "@/pages/Kategorite";
import Autoret from "@/pages/Autoret";
import Adminat from "@/pages/Adminat";
import Raportet from "@/pages/Raportet";
import Cilesimet from "@/pages/Cilesimet";
import Portali from "@/pages/Portali";
import KerkesatEMia from "@/pages/KerkesatEMia";
import Kerkesat from "@/pages/Kerkesat";
import RegjistriAksesit from "@/pages/RegjistriAksesit";
import LexoLiber from "@/pages/LexoLiber";
import NotFound from "@/pages/NotFound";

const queryClient = new QueryClient();

const Loading = () => (
  <div className="flex min-h-screen items-center justify-center">
    <div className="text-center space-y-3">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
      <p className="text-sm text-muted-foreground">Duke u ngarkuar...</p>
    </div>
  </div>
);

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const SuperAdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { isSuperAdmin, loading, role } = useTenant();
  if (loading && role === null) return <Loading />;
  if (!isSuperAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
};

const AdminOnlyRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAdmin, loading, role } = useTenant();
  if (loading && role === null) return <Loading />;
  if (!isAdmin) return <Navigate to="/portali" replace />;
  return <>{children}</>;
};

const RoleRouter = () => {
  const { isStudent, loading, role } = useTenant();
  if (loading && role === null) return <Loading />;
  if (isStudent) return <Navigate to="/portali" replace />;
  return <Dashboard />;
};

const AuthRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <TenantProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<AuthRoute><Login /></AuthRoute>} />
              <Route path="/register" element={<AuthRoute><Register /></AuthRoute>} />
              <Route path="/lexo/:id" element={<ProtectedRoute><LexoLiber /></ProtectedRoute>} />
              <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
                <Route path="/" element={<RoleRouter />} />
                <Route path="/portali" element={<Portali />} />
                <Route path="/kerkesat-e-mia" element={<KerkesatEMia />} />
                <Route path="/librat" element={<AdminOnlyRoute><Librat /></AdminOnlyRoute>} />
                <Route path="/nxenesit" element={<AdminOnlyRoute><Nxenesit /></AdminOnlyRoute>} />
                <Route path="/huazimet" element={<AdminOnlyRoute><Huazimet /></AdminOnlyRoute>} />
                <Route path="/kerkesat" element={<AdminOnlyRoute><Kerkesat /></AdminOnlyRoute>} />
                <Route path="/kategorite" element={<AdminOnlyRoute><Kategorite /></AdminOnlyRoute>} />
                <Route path="/autoret" element={<AdminOnlyRoute><Autoret /></AdminOnlyRoute>} />
                <Route path="/raportet" element={<AdminOnlyRoute><Raportet /></AdminOnlyRoute>} />
                <Route path="/regjistri-aksesit" element={<AdminOnlyRoute><RegjistriAksesit /></AdminOnlyRoute>} />
                <Route path="/cilesimet" element={<AdminOnlyRoute><Cilesimet /></AdminOnlyRoute>} />
                <Route path="/adminat" element={<SuperAdminRoute><Adminat /></SuperAdminRoute>} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TenantProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
