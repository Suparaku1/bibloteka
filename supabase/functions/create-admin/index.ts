import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!supabaseUrl || !serviceRoleKey) return json({ error: "Konfigurimi i backend-it mungon." }, 500);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Jo i autorizuar" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller } } = await admin.auth.getUser(token);
    if (!caller) return json({ error: "Jo i autorizuar" }, 401);

    // Vetëm super_admin
    const { data: callerRoles } = await admin.from("user_roles").select("role").eq("user_id", caller.id);
    const isSuper = callerRoles?.some((r) => r.role === "super_admin");
    if (!isSuper) return json({ error: "Vetëm super-admini mund të kryejë këtë veprim" }, 403);

    const body = await req.json();
    const { action, email, password, emri, mbiemri, school_name, userId } = body;
    const adminName = `${emri ?? ""} ${mbiemri ?? ""}`.trim() || null;

    if (action === "list") {
      const { data: roles } = await admin
        .from("user_roles")
        .select("user_id, tenant_id, created_at")
        .eq("role", "admin");

      const out = [];
      for (const r of roles ?? []) {
        const { data: { user: u } } = await admin.auth.admin.getUserById(r.user_id);
        const { data: t } = r.tenant_id
          ? await admin.from("tenants").select("school_name, is_blocked").eq("id", r.tenant_id).maybeSingle()
          : { data: null };
        out.push({
          user_id: r.user_id,
          email: u?.email || "—",
          emri: u?.user_metadata?.emri || "—",
          mbiemri: u?.user_metadata?.mbiemri || "—",
          school_name: t?.school_name ?? "—",
          tenant_id: r.tenant_id,
          is_blocked: t?.is_blocked ?? false,
          created_at: r.created_at,
        });
      }
      return json({ admins: out });
    }

    if (action === "delete") {
      if (!userId) return json({ error: "userId i nevojshëm" }, 400);
      if (userId === caller.id) return json({ error: "Nuk mund të fshini veten tuaj" }, 400);

      // Gjej tenant-in e admin-it dhe fshije me cascade
      const { data: r } = await admin.from("user_roles").select("tenant_id").eq("user_id", userId).maybeSingle();
      if (r?.tenant_id) {
        await admin.from("tenants").delete().eq("id", r.tenant_id);
      }
      await admin.from("user_roles").delete().eq("user_id", userId);
      const { error: e } = await admin.auth.admin.deleteUser(userId);
      if (e) throw e;
      return json({ success: true });
    }

    if (action === "toggle-block") {
      if (!userId) return json({ error: "userId i nevojshëm" }, 400);
      const { data: r } = await admin.from("user_roles").select("tenant_id").eq("user_id", userId).maybeSingle();
      if (!r?.tenant_id) return json({ error: "Tenant nuk u gjet" }, 404);
      const { data: t } = await admin.from("tenants").select("is_blocked").eq("id", r.tenant_id).maybeSingle();
      const { error } = await admin.from("tenants").update({ is_blocked: !t?.is_blocked }).eq("id", r.tenant_id);
      if (error) throw error;
      return json({ success: true, is_blocked: !t?.is_blocked });
    }

    if (action === "update") {
      if (!userId) return json({ error: "userId i nevojshëm" }, 400);
      if (!email || !school_name) return json({ error: "Email dhe emri i shkollës janë të nevojshëm" }, 400);
      const { data: roleRow } = await admin.from("user_roles").select("tenant_id").eq("user_id", userId).eq("role", "admin").maybeSingle();
      if (!roleRow?.tenant_id) return json({ error: "Admini ose biblioteka nuk u gjet" }, 404);

      const updateUser: Record<string, unknown> = { email, user_metadata: { emri, mbiemri } };
      if (password) updateUser.password = password;
      const { error: userErr } = await admin.auth.admin.updateUserById(userId, updateUser);
      if (userErr) throw userErr;

      const { error: tenantErr } = await admin
        .from("tenants")
        .update({ school_name, admin_name: adminName })
        .eq("id", roleRow.tenant_id);
      if (tenantErr) throw tenantErr;
      return json({ success: true });
    }

    // Default: create
    if (!email || !password || !school_name) {
      return json({ error: "Email, fjalëkalimi dhe emri i shkollës janë të nevojshëm" }, 400);
    }

    const { data: existing } = await admin.auth.admin.listUsers();
    if (existing?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())) {
      return json({ error: "Ky email ekziston tashmë" }, 400);
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { emri, mbiemri },
    });
    if (createErr) throw createErr;

    // Krijo tenant
    const { data: tenant, error: tErr } = await admin
      .from("tenants")
      .insert({
        school_name,
        admin_name: adminName,
        owner_user_id: created.user.id,
      })
      .select()
      .single();
    if (tErr) throw tErr;

    // Cakto rol admin për këtë tenant
    const { error: rErr } = await admin
      .from("user_roles")
      .insert({ user_id: created.user.id, role: "admin", tenant_id: tenant.id });
    if (rErr) throw rErr;

    return json({ success: true, userId: created.user.id, tenant });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gabim i panjohur";
    return json({ error: message }, 500);
  }
});
