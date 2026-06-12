import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Eye, Clock, CheckCircle, XCircle, BookOpen, Inbox, CalendarPlus } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import EmptyState from "@/components/EmptyState";

const statusMap: Record<string, { label: string; color: string; icon: any }> = {
  ne_pritje: { label: "Në pritje", color: "bg-amber-500/15 text-amber-700 dark:text-amber-400", icon: Clock },
  aprovuar: { label: "Aprovuar", color: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400", icon: CheckCircle },
  refuzuar: { label: "Refuzuar", color: "bg-red-500/15 text-red-700 dark:text-red-400", icon: XCircle },
  marre: { label: "Marrë", color: "bg-blue-500/15 text-blue-700 dark:text-blue-400", icon: BookOpen },
  kthyer: { label: "Kthyer", color: "bg-muted text-muted-foreground", icon: CheckCircle },
  demtuar: { label: "Dëmtuar", color: "bg-red-500/15 text-red-700 dark:text-red-400", icon: XCircle },
  kerkohet_zgjatje: { label: "Zgjatje në pritje", color: "bg-purple-500/15 text-purple-700 dark:text-purple-400", icon: CalendarPlus },
};

const KerkesatEMia = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [extDlg, setExtDlg] = useState<any>(null);
  const [extDate, setExtDate] = useState("");

  useEffect(() => {
    supabase.rpc("expire_digital_kerkesat" as any).then(() => {
      qc.invalidateQueries({ queryKey: ["kerkesat-e-mia"] });
    });
  }, [qc]);

  const { data: kerkesat, isLoading } = useQuery({
    queryKey: ["kerkesat-e-mia", user?.id],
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

  const extMut = useMutation({
    mutationFn: async () => {
      if (!extDlg || !extDate) throw new Error("Plotësoni datën e re");
      if (extDate <= extDlg.data_kerkese_kthimit) throw new Error("Data duhet të jetë pas datës aktuale të kthimit");
      const { error } = await supabase
        .from("huazim_kerkesat")
        .update({
          statusi: "kerkohet_zgjatje" as any,
          data_zgjatje_kerkuar: extDate,
        })
        .eq("id", extDlg.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kerkesat-e-mia"] });
      toast.success("Kërkesa për zgjatje u dërgua");
      setExtDlg(null); setExtDate("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Kërkesat e Mia</h2>
        <p className="text-sm text-muted-foreground mt-1">Ndiqni statusin e kërkesave, lexoni librat e aprovuar dhe kërkoni zgjatje afati nëse keni nevojë.</p>
      </div>

      {isLoading ? <p className="text-sm text-muted-foreground">Duke u ngarkuar...</p> : !kerkesat || kerkesat.length === 0 ? (
        <div className="rounded-xl bg-card shadow-smooth">
          <EmptyState icon={Inbox} title="Asnjë kërkesë" description="Nuk keni bërë ende asnjë kërkesë huazimi." />
        </div>
      ) : (
        <div className="space-y-2">
          {kerkesat.map((k: any) => {
            const st = statusMap[k.statusi] ?? statusMap.ne_pritje;
            const Icon = st.icon;
            const today = new Date().toISOString().slice(0, 10);
            const inRange = today >= k.data_kerkese_marrjes && today <= k.data_kerkese_kthimit;
            const canRead = k.librat?.lloji === "dixhital" && (k.statusi === "aprovuar" || k.statusi === "marre") && inRange;
            const canRequestExt = k.librat?.lloji === "dixhital" && k.statusi === "kthyer";
            return (
              <div key={k.id} className="rounded-lg bg-card shadow-smooth p-4 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{k.librat?.titulli}</div>
                  <div className="text-xs text-muted-foreground">
                    {format(new Date(k.data_kerkese_marrjes), "dd.MM.yyyy")} → {format(new Date(k.data_kerkese_kthimit), "dd.MM.yyyy")}
                    {" · "}{k.librat?.lloji === "dixhital" ? "Dixhital" : "Fizik"}
                  </div>
                  {k.data_zgjatje_kerkuar && k.statusi === "kerkohet_zgjatje" && (
                    <div className="text-xs text-purple-700 dark:text-purple-400 mt-1">
                      Kërkesa për zgjatje deri më {format(new Date(k.data_zgjatje_kerkuar), "dd.MM.yyyy")}
                    </div>
                  )}
                  {k.koment_admin && <div className="text-xs italic mt-1">"{k.koment_admin}"</div>}
                </div>
                <span className={`px-2 py-1 rounded-md text-xs inline-flex items-center gap-1 ${st.color}`}><Icon className="w-3 h-3" />{st.label}</span>
                {canRead && (
                  <Link to={`/lexo/${k.id}`}>
                    <Button size="sm" variant="outline"><Eye className="w-4 h-4 mr-1" />Lexo</Button>
                  </Link>
                )}
                {canRequestExt && (
                  <Button size="sm" variant="outline" onClick={() => {
                    setExtDlg(k);
                    const next = new Date(); next.setDate(next.getDate() + 7);
                    setExtDate(next.toISOString().slice(0, 10));
                  }}>
                    <CalendarPlus className="w-4 h-4 mr-1" />Kërko zgjatje
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!extDlg} onOpenChange={(o) => { if (!o) { setExtDlg(null); setExtDate(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Kërko zgjatje afati</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); extMut.mutate(); }} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Libri: <b>{extDlg?.librat?.titulli}</b><br />
              Afati i mëparshëm: {extDlg && format(new Date(extDlg.data_kerkese_kthimit), "dd.MM.yyyy")}
            </p>
            <div className="space-y-2">
              <Label>Data e re e kthimit *</Label>
              <Input type="date" required value={extDate} min={new Date().toISOString().slice(0,10)} onChange={(e) => setExtDate(e.target.value)} />
            </div>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" onClick={() => { setExtDlg(null); setExtDate(""); }}>Anulo</Button>
              <Button type="submit" disabled={extMut.isPending}>Dërgo kërkesën</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default KerkesatEMia;
