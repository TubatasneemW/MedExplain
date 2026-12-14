import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import { ChevronLeft, ChevronRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { api } from "../api/client";
import type { HighlightRect } from "../api/types";
import { CATEGORY_STYLE } from "./ui";
import { useI18n } from "../i18n";

// Worker served from /public (copied by postinstall script)
pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

interface PlacedHighlight {
  highlight: HighlightRect;
  style: React.CSSProperties;
}

export default function PdfViewer({
  docId,
  pageCount,
  highlights,
  page,
  onPageChange,
  selectedId,
  onSelect,
  filters,
  onFilterToggle,
}: {
  docId: string;
  pageCount: number;
  highlights: HighlightRect[];
  page: number;
  onPageChange: (p: number) => void;
  selectedId: number | null;
  onSelect: (h: HighlightRect) => void;
  filters: Record<string, boolean>;
  onFilterToggle: (cat: string) => void;
}) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<pdfjs.PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedHighlight[]>([]);
  const [renderedPage, setRenderedPage] = useState(0);

  // Fetch PDF bytes through the authenticated axios client, then hand to pdfjs.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    docRef.current?.destroy();
    docRef.current = null;

    (async () => {
      try {
        const resp = await api.get(`/documents/${docId}/file`, {
          responseType: "arraybuffer",
        });
        if (cancelled) return;
        const data = new Uint8Array(resp.data as ArrayBuffer);
        const task = pdfjs.getDocument({ data });
        const doc = await task.promise;
        if (cancelled) { doc.destroy(); return; }
        docRef.current = doc;
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = (err as { message?: string })?.message ?? "Unknown error";
          setError(`PDF could not be rendered: ${msg}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      docRef.current?.destroy();
      docRef.current = null;
    };
  }, [docId]);

  const render = useCallback(async () => {
    const doc = docRef.current;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!doc || !canvas || !wrap) return;
    const pageNum = Math.min(Math.max(1, page), doc.numPages);
    const pdfPage = await doc.getPage(pageNum);
    const cssWidth = Math.max(260, wrap.clientWidth - 16);
    const baseVp = pdfPage.getViewport({ scale: 1 });
    const scale = cssWidth / baseVp.width;
    const viewport = pdfPage.getViewport({ scale });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    await pdfPage.render({
      canvasContext: ctx,
      viewport,
      transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
    }).promise;

    const pageHighlights = highlights.filter(
      (h) => h.page === pageNum - 1 && filters[h.category] !== false
    );
    const boxes: PlacedHighlight[] = [];
    for (const h of pageHighlights) {
      for (const rect of h.rects) {
        const [x1, y1, x2, y2] = rect;
        const p1 = viewport.convertToViewportPoint(x1, y1);
        const p2 = viewport.convertToViewportPoint(x2, y2);
        const left = Math.min(p1[0], p2[0]);
        const top = Math.min(p1[1], p2[1]);
        const width = Math.abs(p2[0] - p1[0]);
        const height = Math.abs(p2[1] - p1[1]);
        if (width < 2 || height < 2) continue;
        boxes.push({ highlight: h, style: { position: "absolute", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` } });
      }
    }
    setPlaced(boxes);
    setRenderedPage(pageNum);
  }, [page, highlights, filters]);

  useEffect(() => {
    if (loading || error) return;
    render();
    const onResize = () => render();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [render, loading, error]);

  const FILTER_LABEL: Record<string, string> = {
    abnormal: t("doc.legendAbnormal"),
    finding: t("doc.legendFinding"),
    term: t("doc.legendTerm"),
    normal: t("doc.legendNormal"),
  };
  const FILTER_COLOR: Record<string, string> = {
    abnormal: "bg-red-400",
    finding: "bg-amber-400",
    term: "bg-blue-400",
    normal: "bg-emerald-400",
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {/* toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
        {/* page nav */}
        <div className="flex items-center gap-1">
          <button
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            aria-label={t("common.previous")}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[80px] text-center text-xs font-medium tabular-nums text-slate-600">
            {renderedPage || page} / {Math.max(pageCount, 1)}
          </span>
          <button
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
            disabled={page >= pageCount}
            onClick={() => onPageChange(Math.min(pageCount, page + 1))}
            aria-label={t("common.next")}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {/* filter toggles */}
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(FILTER_LABEL).map(([key, label]) => {
            const on = filters[key] !== false;
            return (
              <button
                key={key}
                onClick={() => onFilterToggle(key)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium transition-all ${
                  on
                    ? "border-slate-200 bg-white text-slate-600 shadow-sm"
                    : "border-slate-100 bg-slate-50 text-slate-400"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${on ? FILTER_COLOR[key] : "bg-slate-300"}`} />
                {label}
                {on ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 opacity-50" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* canvas area */}
      <div
        ref={wrapRef}
        className="relative min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-2"
      >
        {loading ? (
          <div className="grid h-64 place-items-center text-slate-400">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-teal-500" />
              <p className="text-sm">{t("pdf.loading")}</p>
            </div>
          </div>
        ) : error ? (
          <div className="grid h-64 place-items-center px-6 text-center">
            <p className="text-sm text-red-500">{t("pdf.error")}: {error}</p>
          </div>
        ) : (
          <div className="relative mx-auto w-fit">
            <canvas
              ref={canvasRef}
              className="block rounded-lg shadow-md ring-1 ring-slate-200"
            />
            <div className="absolute inset-0 pointer-events-none">
              {placed.map((box, i) => {
                const HlColor: Record<string, string> = {
                  abnormal: "bg-red-400/30 ring-1 ring-red-400/60",
                  finding: "bg-amber-300/35 ring-1 ring-amber-400/60",
                  term: "bg-blue-300/30 ring-1 ring-blue-400/60",
                  normal: "bg-emerald-300/30 ring-1 ring-emerald-400/60",
                };
                const isSelected = selectedId === box.highlight.id;
                return (
                  <button
                    key={`${box.highlight.id}-${i}`}
                    title={box.highlight.title}
                    onClick={() => onSelect(box.highlight)}
                    style={box.style}
                    className={`pointer-events-auto cursor-pointer rounded-sm transition-all duration-150 hover:brightness-110 ${HlColor[box.highlight.category] ?? HlColor.term} ${isSelected ? "ring-2 ring-slate-700" : ""}`}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
