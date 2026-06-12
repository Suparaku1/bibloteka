import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Document, Page, pdfjs } from "react-pdf";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, ChevronLeft, ChevronRight, Lock, Info, Maximize2, Minimize2 } from "lucide-react";
import { toast } from "sonner";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const LexoLiber = () => {
  const { id } = useParams();
  const [url, setUrl] = useState<string | null>(null);
  const [titulli, setTitulli] = useState("");
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("get-digital-book-url", { body: { kerkesa_id: id } });
        if (error) throw error;
        if ((data as any).error) throw new Error((data as any).error);
        setUrl((data as any).url);
        setTitulli((data as any).titulli ?? "");
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Gabim";
        setErr(msg); toast.error(msg);
      }
    })();

    // Blloko shkurtore: Save/Print/Copy/Cut + PrintScreen
    const block = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ["s", "p", "c", "x", "a"].includes(k)) e.preventDefault();
      if (k === "printscreen") e.preventDefault();
    };
    const blockCtx = (e: MouseEvent) => e.preventDefault();
    const blockCopy = (e: ClipboardEvent) => e.preventDefault();
    window.addEventListener("keydown", block);
    window.addEventListener("contextmenu", blockCtx);
    window.addEventListener("copy", blockCopy);
    window.addEventListener("cut", blockCopy);
    return () => {
      window.removeEventListener("keydown", block);
      window.removeEventListener("contextmenu", blockCtx);
      window.removeEventListener("copy", blockCopy);
      window.removeEventListener("cut", blockCopy);
    };
  }, [id]);

  // Arrow key navigation
  useEffect(() => {
    const nav = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && page < numPages) setPage((p) => p + 1);
      if (e.key === "ArrowLeft" && page > 1) setPage((p) => p - 1);
    };
    window.addEventListener("keydown", nav);
    return () => window.removeEventListener("keydown", nav);
  }, [page, numPages]);

  if (err) return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center bg-muted/30">
      <div className="max-w-md space-y-4">
        <Lock className="w-12 h-12 mx-auto text-destructive" />
        <h1 className="text-xl font-display">Nuk mund të hapet libri</h1>
        <p className="text-sm text-muted-foreground">{err}</p>
        <Link to="/kerkesat-e-mia"><Button variant="outline"><ArrowLeft className="w-4 h-4 mr-2" />Kthehu te Kërkesat e Mia</Button></Link>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen bg-muted/30 select-none"
      style={{ userSelect: "none", WebkitUserSelect: "none" }}
    >
      <style>{`
        @media print { body { display: none !important; } }
        .pdf-page canvas { pointer-events: none; }
      `}</style>

      <div className="sticky top-0 z-20 bg-card border-b shadow-sm px-3 py-2.5 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Link to="/kerkesat-e-mia"><Button variant="ghost" size="sm" aria-label="Kthehu"><ArrowLeft className="w-4 h-4" /></Button></Link>
          <h1 className="font-display text-sm sm:text-base truncate">{titulli || "Duke ngarkuar..."}</h1>
        </div>
        <div className="flex items-center gap-1.5">
          {numPages > 0 && (
            <>
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Faqja para"><ChevronLeft className="w-4 h-4" /></Button>
              <span className="text-xs tabular-nums px-1 min-w-[60px] text-center">{page} / {numPages}</span>
              <Button size="sm" variant="outline" disabled={page >= numPages} onClick={() => setPage((p) => p + 1)} aria-label="Faqja pas"><ChevronRight className="w-4 h-4" /></Button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={() => setFullscreen((f) => !f)} aria-label="Ekran i plotë">
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      {hintsOpen && (
        <div className="bg-primary/5 border-b border-primary/20 px-4 py-2.5 text-xs text-foreground/80 flex items-start gap-2">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
          <div className="flex-1">
            <b>Udhëzime leximi:</b> Përdorni shigjetat <kbd className="px-1 border rounded bg-card">←</kbd> <kbd className="px-1 border rounded bg-card">→</kbd> ose butonat lart për të lëvizur. Shkarkimi, printimi, kopjimi dhe klikimi i djathtë janë të bllokuara — libri është i mbrojtur me të drejta autori.
          </div>
          <button onClick={() => setHintsOpen(false)} className="text-muted-foreground hover:text-foreground text-xs">Mbylle</button>
        </div>
      )}

      <div className={`flex justify-center ${fullscreen ? "p-0" : "p-3 sm:p-6"}`}>
        {!url ? (
          <div className="flex items-center gap-2 text-muted-foreground py-24"><Loader2 className="w-5 h-5 animate-spin" />Duke ngarkuar librin...</div>
        ) : (
          <div className="pdf-page bg-card shadow-lg rounded-md overflow-hidden" onDragStart={(e) => e.preventDefault()}>
            <Document file={url} onLoadSuccess={({ numPages }) => setNumPages(numPages)} loading={<div className="p-20"><Loader2 className="w-5 h-5 animate-spin" /></div>}>
              <Page
                pageNumber={page}
                renderAnnotationLayer={false}
                renderTextLayer={false}
                width={Math.min(fullscreen ? window.innerWidth : 900, window.innerWidth - (fullscreen ? 0 : 24))}
              />
            </Document>
          </div>
        )}
      </div>
    </div>
  );
};

export default LexoLiber;
