// Regjistron një nxënës: krijon llogarinë auth, rolin student me tenant_id, dhe profilin te nxenesit.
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

    const { email, password, emri, mbiemri, klasa, tenant_id } = await req.json();
    if (!email || !password || !emri || !mbiemri || !tenant_id) {
      return json({ error: "Mungojnë fushat e detyrueshme" }, 400);
    }
    if (password.length < 6) return json({ error: "Fjalëkalimi duhet të ketë të paktën 6 karaktere" }, 400);

    // Kontrollo që shkolla ekziston dhe nuk është e bllokuar
    const { data: t } = await admin.from("tenants").select("id, is_blocked, school_name").eq("id", tenant_id).maybeSingle();
    if (!t || t.is_blocked) return json({ error: "Shkolla nuk është e disponueshme" }, 400);

    // Kontrollo email ekzistues
    const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
    if (list?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())) {
      return json({ error: "Ky email është i regjistruar tashmë" }, 400);
    }

    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { emri, mbiemri },
    });
    if (cErr) throw cErr;
    const uid = created.user.id;

    // Insert rol student
    const { error: rErr } = await admin.from("user_roles").insert({ user_id: uid, role: "student", tenant_id });
    if (rErr) { await admin.auth.admin.deleteUser(uid); throw rErr; }

    // Krijo profil nxenesit
    const { error: nErr } = await admin.from("nxenesit").insert({
      emri, mbiemri, klasa: klasa || null, user_id: uid, tenant_id,
    });
    if (nErr) {
      await admin.from("user_roles").delete().eq("user_id", uid);
      await admin.auth.admin.deleteUser(uid);
      throw nErr;
    }

    return json({ success: true });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Gabim" }, 500);
  }
});
