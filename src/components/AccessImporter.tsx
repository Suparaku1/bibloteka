import { useState } from "react";
import { Buffer } from "buffer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { FileUp, Loader2, Database } from "lucide-react";
import { toast } from "sonner";

interface Props {
  onImported: () => void;
}

const COLUMN_OPTIONS = ["titulli", "autori_emer_mbiemer", "cmimi", "sasia", "data_regjistrimit", "data_inventarizimit", "zhaneri"];

const AccessImporter = ({ onImported }: Props) => {
  const [open, setOpen] = useState(false);
  const [reader, setReader] = useState<any | null>(null);
  const [tableName, setTableName] = useState<string>("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<any[]>([]);
  const [importing, setImporting] = useState(false);

  const reset = () => {
    setReader(null); setTableName(""); setMapping({}); setPreview([]);
  };

  const handleFile = async (file: File) => {
    try {
      (globalThis as any).Buffer = (globalThis as any).Buffer ?? Buffer;
      (globalThis as any).process = (globalThis as any).process ?? {
        browser: true,
        env: {},
        version: "v18.0.0",
        nextTick: (fn: (...args: any[]) => void, ...args: any[]) => queueMicrotask(() => fn(...args)),
        stdout: null,
        stderr: null,
      };
      const { default: MDBReader } = await import("mdb-reader");
      const buf = await file.arrayBuffer();
      const r = new MDBReader(new Uint8Array(buf) as any);
      setReader(r);
      const first = r.getTableNames()[0];
      if (first) selectTable(r, first);
    } catch (e: any) {
      toast.error("Nuk u lexua skedari Access: " + e.message);
    }
  };

  const selectTable = (r: any, name: string) => {
    setTableName(name);
    const t = r.getTable(name);
    const rows = t.getData({ rowLimit: 5 });
    setPreview(rows);
    // Auto-map: kolonat me emër të ngjashëm
    const cols = t.getColumnNames();
    const m: Record<string, string> = {};
    for (const target of COLUMN_OPTIONS) {
      const found = cols.find((c) => c.toLowerCase().replace(/[_\s]/g, "").includes(target.split("_")[0]));
      if (found) m[target] = found;
    }
    setMapping(m);
  };

  const doImport = async () => {
    if (!reader || !tableName) return;
    setImporting(true);
    try {
      const table = reader.getTable(tableName);
      const rows = table.getData();
      const payload = rows
        .map((row: any) => {
          const titulli = mapping.titulli ? row[mapping.titulli] : null;
          if (!titulli) return null;
          const autori = mapping.autori_emer_mbiemer ? row[mapping.autori_emer_mbiemer] : "—";
          const item: any = {
            titulli: String(titulli),
            autori_emer_mbiemer: String(autori ?? "—"),
            sasia: mapping.sasia ? Number(row[mapping.sasia]) || 1 : 1,
          };
          if (mapping.cmimi) {
            const v = Number(row[mapping.cmimi]);
            if (!Number.isNaN(v)) item.cmimi = v;
          }
          if (mapping.zhaneri) item.zhaneri = String(row[mapping.zhaneri] ?? "") || null;
          if (mapping.data_regjistrimit && row[mapping.data_regjistrimit]) {
            const d = new Date(row[mapping.data_regjistrimit]);
            if (!isNaN(d.getTime())) item.data_regjistrimit = d.toISOString();
          }
          if (mapping.data_inventarizimit && row[mapping.data_inventarizimit]) {
            const d = new Date(row[mapping.data_inventarizimit]);
            if (!isNaN(d.getTime())) item.data_inventarizimit = d.toISOString();
          }
          return item;
        })
        .filter(Boolean) as any[];

      if (payload.length === 0) {
        toast.error("Nuk u gjet asnjë rresht i vlefshëm");
        setImporting(false);
        return;
      }

      // Insert në batch nga 200
      for (let i = 0; i < payload.length; i += 200) {
        const chunk = payload.slice(i, i + 200);
        const { error } = await supabase.from("librat").insert(chunk);
        if (error) throw error;
      }
      toast.success(`U importuan ${payload.length} libra në bibliotekën tuaj`);
      onImported();
      setOpen(false);
      reset();
    } catch (e: any) {
      toast.error("Gabim: " + e.message);
    } finally {
      setImporting(false);
    }
  };

  const columns = reader && tableName ? reader.getTable(tableName).getColumnNames() : [];

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Database className="w-4 h-4 mr-2" />Importo Access
      </Button>
      <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Importim nga Microsoft Access</DialogTitle></DialogHeader>

          {!reader ? (
            <label className="block cursor-pointer border-2 border-dashed border-border rounded-xl p-8 text-center hover:bg-muted/30">
              <FileUp className="w-8 h-8 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm font-medium">Klikoni për të zgjedhur skedarin .mdb ose .accdb</p>
              <p className="text-xs text-muted-foreground mt-1">Të dhënat do të importohen vetëm në bibliotekën tuaj</p>
              <input
                type="file"
                accept=".mdb,.accdb"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              />
            </label>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Tabela në Access</Label>
                <Select value={tableName} onValueChange={(v) => selectTable(reader, v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {reader.getTableNames().map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                <Label className="text-sm font-bold">Përshtatja e kolonave</Label>
                {COLUMN_OPTIONS.map((target) => (
                  <div key={target} className="grid grid-cols-2 gap-3 items-center">
                    <span className="text-sm font-medium">{target}</span>
                    <Select value={mapping[target] || "__none__"} onValueChange={(v) => setMapping({ ...mapping, [target]: v === "__none__" ? "" : v })}>
                      <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">— (anashkalo) —</SelectItem>
                        {columns.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>

              {preview.length > 0 && (
                <div className="rounded-lg border bg-muted/20 p-3 max-h-40 overflow-auto">
                  <p className="text-xs font-semibold mb-2">Pamje paraprake ({preview.length} rreshtat e parë)</p>
                  <pre className="text-[10px] text-muted-foreground">{JSON.stringify(preview[0], null, 2)}</pre>
                </div>
              )}

              <div className="flex gap-3 justify-end pt-2">
                <Button variant="outline" onClick={reset}>Zgjidh skedar tjetër</Button>
                <Button onClick={doImport} disabled={importing || !mapping.titulli}>
                  {importing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Duke importuar...</> : "Importo"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default AccessImporter;
