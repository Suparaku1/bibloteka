import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Upload, Image as ImageIcon, Settings as SettingsIcon } from "lucide-react";
import { toast } from "sonner";

const Cilesimet = () => {
  const { tenant, refresh } = useTenant();
  const queryClient = useQueryClient();
  const [schoolName, setSchoolName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [faviconUrl, setFaviconUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState<"logo" | "favicon" | null>(null);

  useEffect(() => {
    if (tenant) {
      setSchoolName(tenant.school_name);
      setAdminName(tenant.admin_name ?? "");
      setLogoUrl(tenant.logo_url);
      setFaviconUrl(tenant.favicon_url);
    }
  }, [tenant]);

  const uploadFile = async (file: File, kind: "logo" | "favicon") => {
    if (!tenant) return;
    setUploading(kind);
    try {
      const ext = file.name.split(".").pop();
      const path = `${tenant.id}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("tenant-branding").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("tenant-branding").getPublicUrl(path);
      if (kind === "logo") setLogoUrl(data.publicUrl);
      else setFaviconUrl(data.publicUrl);
      toast.success(`${kind === "logo" ? "Logo" : "Favicon"} u ngarkua`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setUploading(null);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!tenant) return;
      const { error } = await supabase
        .from("tenants")
        .update({
          school_name: schoolName,
          admin_name: adminName || null,
          logo_url: logoUrl,
          favicon_url: faviconUrl,
        })
        .eq("id", tenant.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Cilësimet u ruajtën");
      await refresh();
      queryClient.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!tenant) {
    return <div className="text-sm text-muted-foreground">Nuk u gjet biblioteka juaj.</div>;
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <SettingsIcon className="w-6 h-6" /> Cilësimet e Bibliotekës
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Personalizoni emrin, logon dhe favicon-in e bibliotekës suaj.
        </p>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); saveMutation.mutate(); }}
        className="space-y-5 p-6 rounded-xl shadow-smooth bg-card"
      >
        <div className="space-y-2">
          <Label>Emri i Bibliotekës / Shkollës *</Label>
          <Input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} required />
        </div>

        <div className="space-y-2">
          <Label>Emri i Administratorit</Label>
          <Input value={adminName} onChange={(e) => setAdminName(e.target.value)} />
        </div>

        <div className="grid sm:grid-cols-2 gap-5">
          <div className="space-y-2">
            <Label>Logo</Label>
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-lg border bg-muted/30 flex items-center justify-center overflow-hidden">
                {logoUrl ? <img src={logoUrl} alt="" className="w-full h-full object-cover" /> : <ImageIcon className="w-6 h-6 text-muted-foreground" />}
              </div>
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0], "logo")}
                />
                <Button type="button" variant="outline" size="sm" disabled={uploading === "logo"} asChild>
                  <span>{uploading === "logo" ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Upload className="w-3 h-3 mr-1" />}Ngarko</span>
                </Button>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Favicon</Label>
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-lg border bg-muted/30 flex items-center justify-center overflow-hidden">
                {faviconUrl ? <img src={faviconUrl} alt="" className="w-full h-full object-contain" /> : <ImageIcon className="w-6 h-6 text-muted-foreground" />}
              </div>
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept="image/png,image/x-icon,image/svg+xml,image/jpeg"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0], "favicon")}
                />
                <Button type="button" variant="outline" size="sm" disabled={uploading === "favicon"} asChild>
                  <span>{uploading === "favicon" ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Upload className="w-3 h-3 mr-1" />}Ngarko</span>
                </Button>
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? "Duke ruajtur..." : "Ruaj Cilësimet"}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default Cilesimet;
