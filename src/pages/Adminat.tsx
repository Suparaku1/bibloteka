import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Plus, Trash2, ShieldCheck, Ban, CheckCircle2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import EmptyState from "@/components/EmptyState";
import TableSkeleton from "@/components/TableSkeleton";

const Adminat = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<any | null>(null);
  const [form, setForm] = useState({ emri: "", mbiemri: "", email: "", password: "", school_name: "" });

  const { data: adminList, isLoading } = useQuery({
    queryKey: ["admin-details"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("create-admin", { body: { action: "list" } });
      if (error) return [];
      return data?.admins || [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("create-admin", {
        body: { action: editingAdmin ? "update" : "create", userId: editingAdmin?.user_id, ...form },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-details"] });
      toast.success(editingAdmin ? "Admini u përditësua" : "Admini dhe biblioteka e re u krijuan");
      resetForm();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.functions.invoke("create-admin", { body: { action: "delete", userId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-details"] });
      toast.success("Admini u fshi");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const blockMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.functions.invoke("create-admin", { body: { action: "toggle-block", userId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["admin-details"] });
      toast.success(data?.is_blocked ? "Admini u bllokua" : "Admini u zhblokua");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const resetForm = () => {
    setEditingAdmin(null);
    setForm({ emri: "", mbiemri: "", email: "", password: "", school_name: "" });
    setOpen(false);
  };

  const startEdit = (admin: any) => {
    setEditingAdmin(admin);
    setForm({ emri: admin.emri === "—" ? "" : admin.emri, mbiemri: admin.mbiemri === "—" ? "" : admin.mbiemri, email: admin.email === "—" ? "" : admin.email, password: "", school_name: admin.school_name === "—" ? "" : admin.school_name });
    setOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Administratorët</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Krijoni dhe menaxhoni administratorë; çdo admin merr bibliotekën e vet të izoluar
            {adminList && <span className="ml-2 font-semibold text-foreground">({adminList.length})</span>}
          </p>
        </div>
        <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); setOpen(v); }}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90" onClick={() => setEditingAdmin(null)}><Plus className="w-4 h-4 mr-2" />Shto Admin & Bibliotekë</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{editingAdmin ? "Përditëso Adminin" : "Krijo Admin dhe Bibliotekë të Re"}</DialogTitle></DialogHeader>
            <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }} className="space-y-4">
              <div className="space-y-2">
                <Label>Emri i Bibliotekës / Shkollës *</Label>
                <Input value={form.school_name} onChange={(e) => setForm({ ...form, school_name: e.target.value })} required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Emri *</Label><Input value={form.emri} onChange={(e) => setForm({ ...form, emri: e.target.value })} required /></div>
                <div className="space-y-2"><Label>Mbiemri *</Label><Input value={form.mbiemri} onChange={(e) => setForm({ ...form, mbiemri: e.target.value })} required /></div>
              </div>
              <div className="space-y-2"><Label>Email *</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
              <div className="space-y-2"><Label>{editingAdmin ? "Fjalëkalim i ri" : "Fjalëkalimi *"}</Label><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editingAdmin} minLength={form.password ? 6 : undefined} placeholder={editingAdmin ? "Lëreni bosh për të mos e ndryshuar" : undefined} /></div>
              <div className="flex gap-3 justify-end">
                <Button type="button" variant="outline" onClick={resetForm}>Anulo</Button>
                <Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? "Duke ruajtur..." : editingAdmin ? "Ruaj" : "Krijo"}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <TableSkeleton columns={5} rows={3} />
      ) : !adminList || adminList.length === 0 ? (
        <div className="rounded-xl shadow-smooth bg-card">
          <EmptyState icon={ShieldCheck} title="Nuk ka administratorë" />
        </div>
      ) : (
        <div className="rounded-xl shadow-smooth bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Admini</th>
                  <th className="text-left px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Email</th>
                  <th className="text-left px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Biblioteka</th>
                  <th className="text-left px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Statusi</th>
                  <th className="text-right px-4 py-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Veprime</th>
                </tr>
              </thead>
              <tbody>
                {adminList.map((admin: any) => (
                  <tr key={admin.user_id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium">{admin.emri} {admin.mbiemri}</div>
                      <div className="text-xs text-muted-foreground sm:hidden">{admin.email}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell">{admin.email}</td>
                    <td className="px-4 py-3">{admin.school_name}</td>
                    <td className="px-4 py-3">
                      {admin.is_blocked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-destructive/10 text-destructive text-xs font-medium">
                          <Ban className="w-3 h-3" /> I bllokuar
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success text-xs font-medium">
                          <CheckCircle2 className="w-3 h-3" /> Aktiv
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {admin.user_id !== user?.id ? (
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => startEdit(admin)}><Pencil className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => blockMutation.mutate(admin.user_id)}>
                            {admin.is_blocked ? "Zhblloko" : "Blloko"}
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon"><Trash2 className="w-4 h-4 text-destructive" /></Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Fshi Administratorin dhe Bibliotekën?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Do të fshihen përgjithmonë llogaria e {admin.email}, biblioteka "{admin.school_name}" dhe të gjitha të dhënat e saj (libra, nxënës, huazime). Nuk mund të zhbëhet.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Anulo</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteMutation.mutate(admin.user_id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Fshi</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">Ti</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default Adminat;
