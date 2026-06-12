// Kthen një URL të nënshkruar afatshkurtër për librin dixhital + ruan log auditi.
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

  const url = Deno.env.get("SUPABASE_URL")!;
  const srk = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, srk, { auth: { autoRefreshToken: false, persistSession: false } });

  let userId: string | null = null;
  let userEmail: string | null = null;
  let kerkesaId: string | null = null;
  let tenantId: string | null = null;
  let titulli: string | null = null;

  const logAttempt = async (rezultati: string, arsyeja: string) => {
    try {
      await admin.from("digital_access_log").insert({
        tenant_id: tenantId, user_id: userId, user_email: userEmail,
        kerkesa_id: kerkesaId, liber_titulli: titulli, rezultati, arsyeja,
      });
    } catch (_) { /* ignore */ }
  };

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Jo i autorizuar" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "Jo i autorizuar" }, 401);
    userId = user.id; userEmail = user.email ?? null;

    const body = await req.json();
    kerkesaId = body?.kerkesa_id ?? null;
    if (!kerkesaId) return json({ error: "kerkesa_id mungon" }, 400);

    const { data: k } = await admin.from("huazim_kerkesat")
      .select("*, librat(pdf_path, lloji, titulli)")
      .eq("id", kerkesaId).maybeSingle();
    if (!k) {
      await logAttempt("refuzuar", "Kërkesa nuk u gjet");
      return json({ error: "Kërkesa nuk u gjet" }, 404);
    }
    tenantId = k.tenant_id; titulli = k.librat?.titulli ?? null;

    if (k.student_user_id !== user.id) {
      await logAttempt("refuzuar", "Përdorues i palidhur me kërkesën");
      return json({ error: "Jo kërkesa juaj" }, 403);
    }
    if (k.librat?.lloji !== "dixhital" || !k.librat?.pdf_path) {
      await logAttempt("refuzuar", "Libri nuk është dixhital");
      return json({ error: "Libri nuk është dixhital" }, 400);
    }
    if (!["aprovuar", "marre"].includes(k.statusi)) {
      await logAttempt("refuzuar_skadim", `Status: ${k.statusi}`);
      return json({ error: "Kërkesa nuk është aprovuar ose ka skaduar" }, 403);
    }

    const today = new Date().toISOString().slice(0, 10);
    if (today < k.data_kerkese_marrjes || today > k.data_kerkese_kthimit) {
      await logAttempt("refuzuar_skadim", `Jashtë intervalit ${k.data_kerkese_marrjes} → ${k.data_kerkese_kthimit}`);
      return json({ error: "Afati i huazimit ka skaduar ose ende s'ka filluar" }, 403);
    }

    const { data: signed, error } = await admin.storage.from("digital-books")
      .createSignedUrl(k.librat.pdf_path, 300);
    if (error) throw error;

    await logAttempt("aprovuar", null as any);
    return json({ url: signed.signedUrl, titulli: k.librat.titulli });
  } catch (e) {
    await logAttempt("gabim", e instanceof Error ? e.message : "Gabim");
    return json({ error: e instanceof Error ? e.message : "Gabim" }, 500);
  }
});
