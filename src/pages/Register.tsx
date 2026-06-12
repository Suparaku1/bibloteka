import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BookOpen, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface School { id: string; school_name: string; }

const Register = () => {
  const nav = useNavigate();
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(false);
  const [f, setF] = useState({
    emri: "", mbiemri: "", email: "", password: "", klasa: "", tenant_id: "",
  });

  useEffect(() => {
    supabase.from("tenants").select("id, school_name").eq("is_blocked", false).order("school_name")
      .then(({ data }) => setSchools((data as School[]) ?? []));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.tenant_id) { toast.error("Zgjidhni shkollën"); return; }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("register-student", { body: f });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast.success("Llogaria u krijua. Hyni tani.");
      nav("/login");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gabim gjatë regjistrimit");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-6">
          <div className="w-14 h-14 rounded-xl bg-primary flex items-center justify-center mb-3">
            <BookOpen className="w-7 h-7 text-primary-foreground" />
          </div>
          <h1 className="font-display text-2xl">Regjistrim Nxënësi</h1>
          <p className="text-sm text-muted-foreground mt-1">Krijoni llogarinë tuaj për bibliotekën e shkollës</p>
        </div>
        <form onSubmit={submit} className="space-y-4 p-6 rounded-xl shadow-elevated bg-card">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Emri *</Label><Input value={f.emri} onChange={(e) => setF({ ...f, emri: e.target.value })} required /></div>
            <div className="space-y-1.5"><Label>Mbiemri *</Label><Input value={f.mbiemri} onChange={(e) => setF({ ...f, mbiemri: e.target.value })} required /></div>
          </div>
          <div className="space-y-1.5"><Label>Email *</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
          <div className="space-y-1.5"><Label>Fjalëkalimi *</Label><Input type="password" minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></div>
          <div className="space-y-1.5"><Label>Klasa</Label><Input value={f.klasa} onChange={(e) => setF({ ...f, klasa: e.target.value })} placeholder="p.sh. XI-A" /></div>
          <div className="space-y-1.5">
            <Label>Shkolla *</Label>
            <Select value={f.tenant_id} onValueChange={(v) => setF({ ...f, tenant_id: v })}>
              <SelectTrigger><SelectValue placeholder="Zgjidhni shkollën" /></SelectTrigger>
              <SelectContent>
                {schools.map((s) => <SelectItem key={s.id} value={s.id}>{s.school_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Duke regjistruar...</> : "Regjistrohu"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Keni llogari? <Link to="/login" className="text-primary underline">Hyni</Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default Register;
