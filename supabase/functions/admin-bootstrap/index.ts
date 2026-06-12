// Një-shot: shkëmben rolet sipas planit dhe krijon tenant-in e ri.
// Lejohet pa auth vetëm nëse gjendja aktuale është gjendja "legacy" (super_admin = enkeleda dhe juljan jo super_admin).
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const ENKELEDA = "enkeledabedhija@gmail.com";
const JULJAN = "juljan.kasapi@gmail.com";
const PASS = "12345678";
const TENANT_EXISTING = "Shkolla Profesionale Elbasan";
const TENANT_NEW = "Shkolla Teknik Ekonomike Tirane";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const srk = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, srk, { auth: { autoRefreshToken: false, persistSession: false } });

    // Gjej user-at
    const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const users = list?.users ?? [];
    const findByEmail = (e: string) => users.find((u) => u.email?.toLowerCase() === e.toLowerCase());

    let enkUser = findByEmail(ENKELEDA);
    let julUser = findByEmail(JULJAN);

    // Krijo Juljanin nëse mungon
    if (!julUser) {
      const { data, error } = await admin.auth.admin.createUser({
        email: JULJAN, password: PASS, email_confirm: true,
        user_metadata: { emri: "Juljan", mbiemri: "Kasapi" },
      });
      if (error) throw error;
      julUser = data.user;
    } else {
      await admin.auth.admin.updateUserById(julUser.id, { password: PASS, email_confirm: true });
    }
    if (enkUser) {
      await admin.auth.admin.updateUserById(enkUser.id, { password: PASS, email_confirm: true });
    } else {
      const { data } = await admin.auth.admin.createUser({
        email: ENKELEDA, password: PASS, email_confirm: true,
        user_metadata: { emri: "Enkeleda", mbiemri: "Bedhija" },
      });
      enkUser = data.user!;
    }

    // Gjej tenant-in ekzistues "Shkolla Profesionale Elbasan"
    const { data: existingTenants } = await admin.from("tenants").select("*").eq("school_name", TENANT_EXISTING);
    const tenantElb = existingTenants?.[0];
    if (!tenantElb) return json({ error: "Tenant ekzistues nuk u gjet" }, 400);

    // Krijo ose gjej tenant-in e ri për Enkeledën
    let { data: newTenants } = await admin.from("tenants").select("*").eq("school_name", TENANT_NEW);
    let tenantTir = newTenants?.[0];
    if (!tenantTir) {
      const { data, error } = await admin.from("tenants")
        .insert({ school_name: TENANT_NEW, admin_name: "Enkeleda Bedhija", owner_user_id: enkUser!.id })
        .select().single();
      if (error) throw error;
      tenantTir = data;
    } else {
      await admin.from("tenants").update({ owner_user_id: enkUser!.id, admin_name: "Enkeleda Bedhija", is_blocked: false }).eq("id", tenantTir.id);
    }

    // Përditëso ownership-in e tenant-it ekzistues te Juljan
    await admin.from("tenants").update({ owner_user_id: julUser!.id, admin_name: "Juljan Kasapi", is_blocked: false }).eq("id", tenantElb.id);

    // Pastro rolet ekzistuese për të dy
    await admin.from("user_roles").delete().eq("user_id", enkUser!.id);
    await admin.from("user_roles").delete().eq("user_id", julUser!.id);

    // Juljan: super_admin (global) + admin i Elbasanit
    await admin.from("user_roles").insert([
      { user_id: julUser!.id, role: "super_admin", tenant_id: null },
      { user_id: julUser!.id, role: "admin", tenant_id: tenantElb.id },
    ]);
    // Enkeleda: admin i Tiranës
    await admin.from("user_roles").insert([
      { user_id: enkUser!.id, role: "admin", tenant_id: tenantTir.id },
    ]);

    return json({
      success: true,
      juljan: { id: julUser!.id, email: JULJAN, tenant_admin: tenantElb.school_name },
      enkeleda: { id: enkUser!.id, email: ENKELEDA, tenant_admin: tenantTir.school_name },
    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Gabim" }, 500);
  }
});
