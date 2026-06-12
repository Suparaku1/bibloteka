// Admin krijon llogari nxënësi për bibliotekën e vet.
// Kërkon JWT të një admin/super_admin; krijon auth user + rol 'student' me tenant_id-në e adminit, dhe profilin te nxenesit.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const srk = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, srk, { auth: { autoRefreshToken: false, persistSession: false } });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Jo i autorizuar" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller } } = await admin.auth.getUser(token);
    if (!caller) return json({ error: "Jo i autorizuar" }, 401);

    // Gjej tenantin e adminit
    const { data: roles } = await admin.from("user_roles").select("role, tenant_id").eq("user_id", caller.id);
    const isSuper = roles?.some((r) => r.role === "super_admin");
    const adminRow = roles?.find((r) => r.role === "admin" && r.tenant_id);

    let tenant_id: string | null = adminRow?.tenant_id ?? null;
    if (isSuper && !tenant_id) {
      const { data: own } = await admin.from("tenants").select("id").eq("owner_user_id", caller.id).maybeSingle();
      tenant_id = own?.id ?? null;
    }
    if (!tenant_id) return json({ error: "Nuk u gjet biblioteka juaj" }, 403);

    const body = await req.json();
    const { email, password, emri, mbiemri, klasa, nr_amzes, nr_telefoni } = body ?? {};
    if (!email || !password || !emri || !mbiemri) return json({ error: "Mungojnë fushat e detyrueshme (emri, mbiemri, email, password)" }, 400);
    if (String(password).length < 6) return json({ error: "Fjalëkalimi duhet të ketë të paktën 6 karaktere" }, 400);

    // Kontrollo email ekzistues
    const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
    if (list?.users?.find((u) => u.email?.toLowerCase() === String(email).toLowerCase())) {
      return json({ error: "Ky email është i regjistruar tashmë" }, 400);
    }

    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { emri, mbiemri },
    });
    if (cErr) throw cErr;
    const uid = created.user.id;

    const { error: rErr } = await admin.from("user_roles").insert({ user_id: uid, role: "student", tenant_id });
    if (rErr) { await admin.auth.admin.deleteUser(uid); throw rErr; }

    const { error: nErr } = await admin.from("nxenesit").insert({
      emri, mbiemri,
      klasa: klasa || null,
      nr_amzes: nr_amzes || null,
      email,
      nr_telefoni: nr_telefoni || null,
      user_id: uid,
      tenant_id,
    });
    if (nErr) {
      await admin.from("user_roles").delete().eq("user_id", uid);
      await admin.auth.admin.deleteUser(uid);
      throw nErr;
    }

    return json({ success: true, user_id: uid });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Gabim" }, 500);
  }
});
