import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { BookOpen, FileText, Search, Eye, Clock, CheckCircle, XCircle } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

const statusMap: Record<string, { label: string; color: string; icon: any }> = {
  ne_pritje: { label: "Në pritje", color: "bg-amber-500/15 text-amber-700 dark:text-amber-400", icon: Clock },
  aprovuar: { label: "Aprovuar", color: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400", icon: CheckCircle },
  refuzuar: { label: "Refuzuar", color: "bg-red-500/15 text-red-700 dark:text-red-400", icon: XCircle },
  marre: { label: "Marrë", color: "bg-blue-500/15 text-blue-700 dark:text-blue-400", icon: BookOpen },
  kthyer: { label: "Kthyer", color: "bg-muted text-muted-foreground", icon: CheckCircle },
  demtuar: { label: "Dëmtuar", color: "bg-red-500/15 text-red-700 dark:text-red-400", icon: XCircle },
};

const Portali = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [dateForm, setDateForm] = useState({ marrje: "", kthim: "" });

  const { data: librat } = useQuery({
    queryKey: ["portali-librat", search],
    queryFn: async () => {
      let q = supabase.from("librat").select("*").order("titulli");
      if (search) q = q.or(`titulli.ilike.%${search}%,autori_emer_mbiemer.ilike.%${search}%`);
      const { data } = await q;
      return data ?? [];
    },
  });

  const { data: kerkesat } = useQuery({
    queryKey: ["portali-kerkesat", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("huazim_kerkesat")
        .select("*, librat(titulli, lloji)")
        .eq("student_user_id", user!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!user,
  });

  const requestMut = useMutation({
    mutationFn: async () => {
      if (!selected || !dateForm.marrje || !dateForm.kthim) throw new Error("Plotësoni datat");
      if (dateForm.marrje >= dateForm.kthim) throw new Error("Data e kthimit duhet pas datës së marrjes");
      const { data: nxen } = await supabase.from("nxenesit").select("id").eq("user_id", user!.id).maybeSingle();
      const { error } = await supabase.from("huazim_kerkesat").insert({
        liber_id: selected.id,
        student_user_id: user!.id,
        nxenes_id: nxen?.id ?? null,
        data_kerkese_marrjes: dateForm.marrje,
        data_kerkese_kthimit: dateForm.kthim,
      } as any);
      if (error) throw error;
      // Njoftim Brevo (best-effort)
      supabase.functions.invoke("send-notification", { body: {
        to: user!.email, subject: "Kërkesa juaj u regjistrua",
        html: `<p>Kërkesa për librin <b>${selected.titulli}</b> është regjistruar dhe pret aprovim.</p>`,
      }}).catch(() => {});
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["portali-kerkesat"] });
      toast.success("Kërkesa u dërgua");
      setSelected(null); setDateForm({ marrje: "", kthim: "" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Librat e Bibliotekës</h2>
        <p className="text-sm text-muted-foreground mt-1">Kërkoni hua për librat fizikë ose dixhitalë të shkollës suaj</p>
      </div>

      <div className="relative w-full sm:w-96">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Kërko libra..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {librat?.map((l: any) => (
          <div key={l.id} className="rounded-xl bg-card shadow-smooth p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-base truncate">{l.titulli}</h3>
                <p className="text-xs text-muted-foreground truncate">{l.autori_emer_mbiemer}</p>
              </div>
              <Badge variant={l.lloji === "dixhital" ? "default" : "secondary"} className="shrink-0">
                {l.lloji === "dixhital" ? <><FileText className="w-3 h-3 mr-1" />PDF</> : <><BookOpen className="w-3 h-3 mr-1" />Fizik</>}
              </Badge>
            </div>
            {l.zhaneri && <p className="text-xs text-muted-foreground">{l.zhaneri}</p>}
            <Dialog open={selected?.id === l.id} onOpenChange={(o) => { if (!o) setSelected(null); }}>
              <DialogTrigger asChild>
                <Button size="sm" className="w-full" onClick={() => setSelected(l)}>Kërko Hua</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Kërkesë për: {l.titulli}</DialogTitle></DialogHeader>
                <form onSubmit={(e) => { e.preventDefault(); requestMut.mutate(); }} className="space-y-4">
                  <div className="space-y-2"><Label>Data e marrjes *</Label>
                    <Input type="date" required value={dateForm.marrje} min={new Date().toISOString().slice(0,10)} onChange={(e) => setDateForm({ ...dateForm, marrje: e.target.value })} /></div>
                  <div className="space-y-2"><Label>Data e kthimit *</Label>
                    <Input type="date" required value={dateForm.kthim} onChange={(e) => setDateForm({ ...dateForm, kthim: e.target.value })} /></div>
                  <div className="flex gap-2 justify-end">
                    <Button type="button" variant="outline" onClick={() => setSelected(null)}>Anulo</Button>
                    <Button type="submit" disabled={requestMut.isPending}>Dërgo Kërkesën</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        ))}
      </div>

    </div>
  );
};

export default Portali;
