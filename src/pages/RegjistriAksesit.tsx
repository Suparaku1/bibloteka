import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShieldAlert, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import EmptyState from "@/components/EmptyState";

const iconMap: Record<string, any> = {
  aprovuar: { icon: CheckCircle2, color: "text-emerald-600" },
  refuzuar: { icon: XCircle, color: "text-red-600" },
  refuzuar_skadim: { icon: ShieldAlert, color: "text-red-700" },
  gabim: { icon: AlertTriangle, color: "text-amber-600" },
};

const RegjistriAksesit = () => {
  const [filter, setFilter] = useState<"te-gjitha" | "refuzuar_skadim" | "aprovuar">("te-gjitha");

  const { data, isLoading } = useQuery({
    queryKey: ["digital-access-log", filter],
    queryFn: async () => {
      let q = supabase.from("digital_access_log").select("*").order("created_at", { ascending: false }).limit(500);
      if (filter !== "te-gjitha") q = q.eq("rezultati", filter);
      const { data } = await q;
      return data ?? [];
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Regjistri i Aksesit Dixhital</h2>
        <p className="text-sm text-muted-foreground mt-1">Të gjitha përpjekjet për të hapur librat dixhitalë, përfshirë ato pas skadimit të afatit.</p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {[
          { v: "te-gjitha", l: "Të gjitha" },
          { v: "refuzuar_skadim", l: "Pas skadimit" },
          { v: "aprovuar", l: "Të lejuara" },
        ].map((f) => (
          <Button key={f.v} variant={filter === f.v ? "default" : "outline"} size="sm" onClick={() => setFilter(f.v as any)}>{f.l}</Button>
        ))}
      </div>

      {isLoading ? <p className="text-sm text-muted-foreground">Duke u ngarkuar...</p> : !data || data.length === 0 ? (
        <div className="rounded-xl bg-card shadow-smooth">
          <EmptyState icon={ShieldAlert} title="Asnjë regjistrim" description="Nuk ka përpjekje të regjistruara në këtë kategori." />
        </div>
      ) : (
        <div className="rounded-xl bg-card shadow-smooth divide-y">
          {data.map((row: any) => {
            const meta = iconMap[row.rezultati] ?? iconMap.gabim;
            const Icon = meta.icon;
            return (
              <div key={row.id} className="p-3 flex items-start gap-3">
                <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${meta.color}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{row.user_email ?? row.user_id}</span>
                    <Badge variant={row.rezultati === "aprovuar" ? "secondary" : "destructive"} className="text-[10px]">
                      {row.rezultati.replace("_", " ")}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {row.liber_titulli ?? "—"} · {format(new Date(row.created_at), "dd.MM.yyyy HH:mm:ss")}
                  </div>
                  {row.arsyeja && <div className="text-xs italic mt-0.5">{row.arsyeja}</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default RegjistriAksesit;
