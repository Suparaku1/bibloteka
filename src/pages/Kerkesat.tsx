import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, XCircle, FileText, Inbox } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import jsPDF from "jspdf";
import EmptyState from "@/components/EmptyState";

import { useState } from "react";

const Kerkesat = () => {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("ne_pritje");
  const [actionDlg, setActionDlg] = useState<{ kerkesa: any; type: "marre" | "kthyer" | "demtuar" } | null>(null);
  const [reviewDlg, setReviewDlg] = useState<{ kerkesa: any; decision: "aprovuar" | "refuzuar" } | null>(null);
  const [comment, setComment] = useState("");
  const [cmim, setCmim] = useState("");

  useEffect(() => {
    supabase.rpc("expire_digital_kerkesat").then(() => qc.invalidateQueries({ queryKey: ["kerkesat"] }));
  }, [qc]);

  const { data: kerkesat, isLoading } = useQuery({
    queryKey: ["kerkesat", filter],
    queryFn: async () => {
      let q = supabase.from("huazim_kerkesat")
        .select("*, librat(titulli, lloji), nxenesit(emri, mbiemri, klasa)")
        .order("created_at", { ascending: false });
      if (filter !== "te-gjitha") q = q.eq("statusi", filter as any);
      const { data } = await q;
      return data ?? [];
    },
  });

  const decideMut = useMutation({
    mutationFn: async () => {
      if (!reviewDlg) return;
      const { error } = await supabase.from("huazim_kerkesat")
        .update({ statusi: reviewDlg.decision, koment_admin: comment || null })
        .eq("id", reviewDlg.kerkesa.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kerkesat"] });
      toast.success(reviewDlg?.decision === "aprovuar" ? "Kërkesa u aprovua" : "Kërkesa u refuzua");
      setReviewDlg(null); setComment("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const extensionMut = useMutation({
    mutationFn: async ({ kerkesa, approve }: { kerkesa: any; approve: boolean }) => {
      const update: any = approve
        ? { statusi: "aprovuar", data_kerkese_kthimit: kerkesa.data_zgjatje_kerkuar, data_zgjatje_kerkuar: null }
        : { statusi: "kthyer", data_zgjatje_kerkuar: null, koment_admin: "Zgjatja u refuzua" };
      const { error } = await supabase.from("huazim_kerkesat").update(update).eq("id", kerkesa.id);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["kerkesat"] });
      toast.success(vars.approve ? "Zgjatja u aprovua" : "Zgjatja u refuzua");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const actionMut = useMutation({
    mutationFn: async () => {
      if (!actionDlg) return;
      const update: any = { statusi: actionDlg.type, koment_demtimi: comment || null };
      if (actionDlg.type === "demtuar") update.cmim_demtimi = cmim ? Number(cmim) : null;
      const { error } = await supabase.from("huazim_kerkesat").update(update).eq("id", actionDlg.kerkesa.id);
      if (error) throw error;
      if (actionDlg.type === "demtuar" && cmim) {
        // Gjenero faturë PDF
        const k = actionDlg.kerkesa;
        const doc = new jsPDF();
        doc.setFontSize(18); doc.text("Faturë Dëmtimi Libri", 20, 25);
        doc.setFontSize(11);
        doc.text(`Nxënësi: ${k.nxenesit?.emri ?? ""} ${k.nxenesit?.mbiemri ?? ""}`, 20, 45);
        doc.text(`Klasa: ${k.nxenesit?.klasa ?? "—"}`, 20, 55);
        doc.text(`Libri: ${k.librat?.titulli}`, 20, 65);
        doc.text(`Data: ${format(new Date(), "dd.MM.yyyy")}`, 20, 75);
        doc.text(`Koment: ${comment || "—"}`, 20, 85);
        doc.setFontSize(14);
        doc.text(`Shuma për pagesë: ${Number(cmim).toLocaleString("sq-AL")} Lekë`, 20, 110);
        doc.save(`fature-${k.id.slice(0, 8)}.pdf`);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kerkesat"] });
      toast.success("Veprimi u regjistrua");
      setActionDlg(null); setComment(""); setCmim("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Kërkesat e Huazimit</h2>
        <p className="text-sm text-muted-foreground mt-1">Menaxhoni kërkesat e nxënësve për libra fizikë dhe dixhitalë</p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {[
          { v: "ne_pritje", l: "Në pritje" },
          { v: "aprovuar", l: "Aprovuara" },
          { v: "marre", l: "Marrë" },
          { v: "kerkohet_zgjatje", l: "Kërkesa zgjatjeje" },
          { v: "kthyer", l: "Kthyer" },
          { v: "demtuar", l: "Dëmtuar" },
          { v: "refuzuar", l: "Refuzuar" },
          { v: "te-gjitha", l: "Të gjitha" },
        ].map((f) => (
          <Button key={f.v} variant={filter === f.v ? "default" : "outline"} size="sm" onClick={() => setFilter(f.v)}>{f.l}</Button>
        ))}
      </div>

      {isLoading ? <p>Duke u ngarkuar...</p> : !kerkesat || kerkesat.length === 0 ? (
        <div className="rounded-xl bg-card shadow-smooth">
          <EmptyState icon={Inbox} title="Asnjë kërkesë" description="Nuk ka kërkesa në këtë kategori." />
        </div>
      ) : (
        <div className="space-y-2">
          {kerkesat.map((k: any) => (
            <div key={k.id} className="rounded-lg bg-card shadow-smooth p-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium">{k.librat?.titulli}</span>
                  <Badge variant={k.librat?.lloji === "dixhital" ? "default" : "secondary"} className="text-[10px]">
                    {k.librat?.lloji === "dixhital" ? <><FileText className="w-3 h-3 mr-1" />PDF</> : "Fizik"}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground">
                  {k.nxenesit?.emri} {k.nxenesit?.mbiemri} {k.nxenesit?.klasa && `(${k.nxenesit.klasa})`} ·
                  {" "}{format(new Date(k.data_kerkese_marrjes), "dd.MM.yy")} → {format(new Date(k.data_kerkese_kthimit), "dd.MM.yy")}
                </div>
                {k.koment_admin && <div className="text-xs italic mt-1">Admin: "{k.koment_admin}"</div>}
                {k.koment_demtimi && <div className="text-xs italic">Dëmtim: "{k.koment_demtimi}" {k.cmim_demtimi && `— ${k.cmim_demtimi} Lekë`}</div>}
                {k.statusi === "kerkohet_zgjatje" && k.data_zgjatje_kerkuar && (
                  <div className="text-xs text-purple-700 dark:text-purple-400 mt-1">
                    Kërkesë për zgjatje deri më {format(new Date(k.data_zgjatje_kerkuar), "dd.MM.yyyy")}
                  </div>
                )}
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {k.statusi === "ne_pritje" && (<>
                  <Button size="sm" onClick={() => { setReviewDlg({ kerkesa: k, decision: "aprovuar" }); setComment(""); }}>
                    <CheckCircle className="w-4 h-4 mr-1" />Aprovo
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => { setReviewDlg({ kerkesa: k, decision: "refuzuar" }); setComment(""); }}>
                    <XCircle className="w-4 h-4 mr-1" />Refuzo
                  </Button>
                </>)}
                {k.statusi === "aprovuar" && k.librat?.lloji === "fizik" && (
                  <Button size="sm" variant="outline" onClick={() => { setActionDlg({ kerkesa: k, type: "marre" }); setComment(""); }}>E mori</Button>
                )}
                {(k.statusi === "marre" || k.statusi === "aprovuar") && k.librat?.lloji === "fizik" && (<>
                  <Button size="sm" variant="outline" onClick={() => { setActionDlg({ kerkesa: k, type: "kthyer" }); setComment(""); }}>E ktheu</Button>
                  <Button size="sm" variant="destructive" onClick={() => { setActionDlg({ kerkesa: k, type: "demtuar" }); setComment(""); setCmim(""); }}>E dëmtoi</Button>
                </>)}
                {k.statusi === "kerkohet_zgjatje" && (<>
                  <Button size="sm" onClick={() => extensionMut.mutate({ kerkesa: k, approve: true })} disabled={extensionMut.isPending}>
                    <CheckCircle className="w-4 h-4 mr-1" />Aprovo zgjatjen
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => extensionMut.mutate({ kerkesa: k, approve: false })} disabled={extensionMut.isPending}>
                    <XCircle className="w-4 h-4 mr-1" />Refuzo
                  </Button>
                </>)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Aprovo / Refuzo dialog */}
      <Dialog open={!!reviewDlg} onOpenChange={(o) => { if (!o) setReviewDlg(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{reviewDlg?.decision === "aprovuar" ? "Aprovo Kërkesën" : "Refuzo Kërkesën"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2"><Label>Koment (opsional)</Label>
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} /></div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setReviewDlg(null)}>Anulo</Button>
              <Button onClick={() => decideMut.mutate()} disabled={decideMut.isPending}>Konfirmo</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* E mori/ktheu/demtoi dialog */}
      <Dialog open={!!actionDlg} onOpenChange={(o) => { if (!o) setActionDlg(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>
            {actionDlg?.type === "marre" && "Shëno: E Mori"}
            {actionDlg?.type === "kthyer" && "Shëno: E Ktheu"}
            {actionDlg?.type === "demtuar" && "Shëno: E Dëmtoi"}
          </DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2"><Label>Koment</Label>
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} /></div>
            {actionDlg?.type === "demtuar" && (
              <div className="space-y-2"><Label>Çmimi për pagesë (Lekë) *</Label>
                <Input type="number" min="0" value={cmim} onChange={(e) => setCmim(e.target.value)} required /></div>
            )}
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setActionDlg(null)}>Anulo</Button>
              <Button onClick={() => actionMut.mutate()} disabled={actionMut.isPending || (actionDlg?.type === "demtuar" && !cmim)}>
                Konfirmo {actionDlg?.type === "demtuar" && "& Gjenero Faturën"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Kerkesat;
