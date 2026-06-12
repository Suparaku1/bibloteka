import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthContext";

export type AppRole = "super_admin" | "admin" | "moderator" | "user" | "student";

export interface Tenant {
  id: string;
  school_name: string;
  admin_name: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  owner_user_id: string | null;
  is_blocked: boolean;
}

interface TenantContextType {
  tenant: Tenant | null;
  role: AppRole | null;
  isSuperAdmin: boolean;
  isStudent: boolean;
  isAdmin: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

export const TenantProvider = ({ children }: { children: ReactNode }) => {
  const { user, loading: authLoading } = useAuth();
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) {
      setTenant(null); setRole(null); setLoading(false); return;
    }
    setLoading(true);
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role, tenant_id")
      .eq("user_id", user.id);

    const superRow = roles?.find((r) => r.role === "super_admin");
    const adminRow = roles?.find((r) => r.role === "admin");
    const studentRow = roles?.find((r) => r.role === "student");

    if (superRow) {
      setRole("super_admin");
      const { data: ownTenant } = await supabase.from("tenants").select("*").eq("owner_user_id", user.id).maybeSingle();
      if (ownTenant) setTenant(ownTenant as Tenant);
      else {
        const { data: first } = await supabase.from("tenants").select("*").limit(1).maybeSingle();
        setTenant((first as Tenant) ?? null);
      }
    } else if (adminRow?.tenant_id) {
      setRole("admin");
      const { data: t } = await supabase.from("tenants").select("*").eq("id", adminRow.tenant_id).maybeSingle();
      setTenant((t as Tenant) ?? null);
    } else if (studentRow?.tenant_id) {
      setRole("student");
      const { data: t } = await supabase.from("tenants").select("*").eq("id", studentRow.tenant_id).maybeSingle();
      setTenant((t as Tenant) ?? null);
    } else {
      setRole(null); setTenant(null);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => { if (!authLoading) load(); }, [authLoading, load]);

  const title = tenant?.school_name ? `${tenant.school_name} — Biblioteka` : "Biblioteka";

  return (
    <TenantContext.Provider value={{
      tenant, role,
      isSuperAdmin: role === "super_admin",
      isAdmin: role === "admin" || role === "super_admin",
      isStudent: role === "student",
      loading, refresh: load,
    }}>
      <Helmet>
        <title>{title}</title>
        {tenant?.favicon_url && <link rel="icon" href={tenant.favicon_url} />}
      </Helmet>
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = () => {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant duhet të përdoret brenda TenantProvider");
  return ctx;
};
