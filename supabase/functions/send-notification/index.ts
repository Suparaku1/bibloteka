// Dërgon email përmes konektorit Brevo. Nuk dështon nëse Brevo nuk është lidhur.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const { to, subject, html, fromName } = await req.json();
    if (!to || !subject || !html) return json({ error: "Mungojnë fushat" }, 400);

    const LOVABLE = Deno.env.get("LOVABLE_API_KEY");
    const BREVO = Deno.env.get("BREVO_API_KEY");
    if (!LOVABLE || !BREVO) {
      return json({ skipped: true, reason: "Brevo not configured" });
    }

    const r = await fetch("https://connector-gateway.lovable.dev/brevo/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${LOVABLE}`,
        "X-Connection-Api-Key": BREVO,
      },
      body: JSON.stringify({
        sender: { name: fromName || "Biblioteka", email: "noreply@bibliotekashpe.lovable.app" },
        to: Array.isArray(to) ? to.map((e: string) => ({ email: e })) : [{ email: to }],
        subject,
        htmlContent: html,
      }),
    });
    const body = await r.text();
    if (!r.ok) return json({ error: `Brevo ${r.status}: ${body}` }, 500);
    return json({ success: true });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Gabim" }, 500);
  }
});
