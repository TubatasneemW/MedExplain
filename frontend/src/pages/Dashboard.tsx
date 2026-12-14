import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  ClipboardType,
  Download,
  FileText,
  FlaskConical,
  GitCompareArrows,
  MessagesSquare,
  Pill,
  Search,
  Trash2,
  TriangleAlert,
  UploadCloud,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, apiError } from "../api/client";
import type { DocBrief, Stats } from "../api/types";
import AppHeader from "../components/AppHeader";
import { Counter, EmptyState, Spinner, Stagger, StaggerItem, useToast } from "../components/ui";
import { useI18n } from "../i18n";

const KIND_ICON = { report: FlaskConical, prescription: Pill } as const;

export default function Dashboard() {
  const toast = useToast();
  const { t } = useI18n();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [items, setItems] = useState<DocBrief[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [kindFilter, setKindFilter] = useState<"all" | "report" | "prescription">("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [textOpen, setTextOpen] = useState(false);
  const [textValue, setTextValue] = useState("");
  const [textBusy, setTextBusy] = useState(false);
  const pageSize = 9;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        api.get("/documents", {
          params: {
            page,
            page_size: pageSize,
            kind: kindFilter === "all" ? undefined : kindFilter,
            q: query || undefined,
          },
        }),
        api.get("/documents/stats/summary"),
      ]);
      setItems(listRes.data.items);
      setTotal(listRes.data.total);
      setStats(statsRes.data);
    } catch (err) {
      toast("error", apiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, kindFilter, query, toast]);

  useEffect(() => {
    const t = setTimeout(load, query ? 320 : 0);
    return () => clearTimeout(t);
  }, [load, query]);

  const uploadFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (!list.length) return;
      setUploading(list.map((f) => f.name));
      let ok = 0;
      for (const file of list) {
        const form = new FormData();
        form.append("file", file);
        try {
          const res = await api.post<DocBrief>("/documents/upload", form);
          ok += 1;
          toast(
            "success",
            `${res.data.title} analysed as a ${res.data.kind}${res.data.kind === "report" ? ` — ${res.data.abnormal_count} value(s) outside range` : ` — ${res.data.medicine_count} medicine card(s)`}.`
          );
          if (ok === 1) navigate(`/app/documents/${res.data.id}`);
        } catch (err) {
          toast("error", `${file.name}: ${apiError(err)}`);
        }
      }
      setUploading([]);
      load();
    },
    [load, navigate, toast]
  );

  const submitTyped = async () => {
    setTextBusy(true);
    try {
      const res = await api.post<DocBrief>("/documents/prescriptions/text", {
        text: textValue,
        title: "Typed prescription",
      });
      toast("success", `Prescription analysed — ${res.data.medicine_count} medicine card(s).`);
      setTextOpen(false);
      setTextValue("");
      navigate(`/app/documents/${res.data.id}`);
    } catch (err) {
      toast("error", apiError(err));
    } finally {
      setTextBusy(false);
    }
  };

  const removeDoc = async (doc: DocBrief) => {
    try {
      await api.delete(`/documents/${doc.id}`);
      toast("success", `"${doc.title}" removed.`);
      setSelected((s) => s.filter((id) => id !== doc.id));
      load();
    } catch (err) {
      toast("error", apiError(err));
    }
  };

  const toggleSelect = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 4 ? s : [...s, id]));

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const statCards = useMemo(
    () => [
      { label: t("dash.stat.documents"), value: stats?.documents ?? 0, icon: FileText, tint: "text-mint" },
      { label: t("dash.stat.reports"), value: stats?.reports ?? 0, icon: FlaskConical, tint: "text-sky2" },
      { label: t("dash.stat.prescriptions"), value: stats?.prescriptions ?? 0, icon: Pill, tint: "text-amber2" },
      { label: t("dash.stat.abnormal"), value: stats?.abnormal_values ?? 0, icon: TriangleAlert, tint: "text-abnormal" },
      { label: t("dash.stat.medicines"), value: stats?.medicines ?? 0, icon: Pill, tint: "text-mint" },
      { label: t("dash.stat.chat"), value: stats?.chat_messages ?? 0, icon: MessagesSquare, tint: "text-sky2" },
    ],
    [stats, t]
  );

  return (
    <div className="relative min-h-screen bg-ink-950">
      <div className="pointer-events-none fixed inset-0 bg-aurora opacity-60" />
      <AppHeader active="library" />

      <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {/* hero row */}
        <div className="flex flex-col gap-2">
          <p className="eyebrow">{t("dash.eyebrow")}</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-paper">
            {t("dash.title")}
          </h1>
        </div>

        {/* stats */}
        <Stagger className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {statCards.map((c) => (
            <StaggerItem key={c.label}>
              <div className="panel group p-4 transition-colors hover:border-mint/20">
                <div className="flex items-center justify-between">
                  <c.icon className={`h-4 w-4 ${c.tint}`} />
                  <Activity className="h-3 w-3 text-mist/40 transition-colors group-hover:text-mint/60" />
                </div>
                <p className="mt-3 font-display text-2xl font-semibold text-paper">
                  <Counter value={c.value} />
                </p>
                <p className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-mist">{c.label}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>

        {/* charts + upload */}
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <div className="panel p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-mist">{t("dash.activity")}</p>
            <div className="mt-4 h-44">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats?.activity ?? []} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <defs>
                    <linearGradient id="docGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F04438" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#F04438" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#8A867B", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "#8A867B", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: "#FFFFFF", border: "1px solid rgba(23,21,15,.12)", borderRadius: 12, fontSize: 12 }}
                    labelStyle={{ color: "#17150F" }}
                  />
                  <Area type="monotone" dataKey="documents" stroke="#F04438" strokeWidth={2} fill="url(#docGrad)" animationDuration={900} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="panel p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-mist">{t("dash.flagged")}</p>
            <div className="mt-4 h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats?.activity ?? []} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#8A867B", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "#8A867B", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: "#FFFFFF", border: "1px solid rgba(23,21,15,.12)", borderRadius: 12, fontSize: 12 }}
                    labelStyle={{ color: "#17150F" }}
                  />
                  <Bar dataKey="abnormal" fill="#F87171" radius={[6, 6, 0, 0]} animationDuration={900} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* upload zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            uploadFiles(e.dataTransfer.files);
          }}
          className={`panel mt-6 relative overflow-hidden border-dashed p-8 text-center transition-all duration-300 ${
            dragging ? "border-mint/60 bg-mint/10 shadow-glow" : "border-border/80"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => e.target.files && uploadFiles(e.target.files)}
          />
          <motion.div
            animate={dragging ? { scale: 1.06 } : { scale: 1 }}
            className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-mint/30 bg-mint/10 text-mint"
          >
            <UploadCloud className="h-6 w-6" />
          </motion.div>
          <p className="mt-4 font-display text-lg font-semibold text-paper">
            {t("dash.dropTitle")}
          </p>
          <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-mist">
            {t("dash.dropBody")}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button className="btn-primary" onClick={() => inputRef.current?.click()} disabled={!!uploading.length}>
              <UploadCloud className="h-4 w-4" /> {t("dash.chooseFiles")}
            </button>
            <button className="btn-ghost" onClick={() => setTextOpen(true)}>
              <ClipboardType className="h-4 w-4" /> {t("dash.pasteRx")}
            </button>
          </div>
          <AnimatePresence>
            {!!uploading.length && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-5 space-y-1.5 text-left text-xs text-mist"
              >
                {uploading.map((name) => (
                  <p key={name} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-mint" />
                    {t("dash.analysing")} {name}…
                  </p>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* toolbar */}
        <div className="mt-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="eyebrow">{t("dash.library")}</p>
            <h2 className="mt-1.5 font-display text-xl font-semibold text-paper">{t("dash.yourDocs")}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist/60" />
              <input
                className="field !w-64 !py-2.5 !pl-10"
                placeholder={t("dash.searchTitles")}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {(["all", "report", "prescription"] as const).map((k) => (
              <button
                key={k}
                onClick={() => {
                  setKindFilter(k);
                  setPage(1);
                }}
                className={`rounded-full border px-4 py-2 text-xs font-medium capitalize transition-all ${
                  kindFilter === k
                    ? "border-mint/40 bg-mint/10 text-mint"
                    : "border-border/80 text-mist hover:text-paper"
                }`}
              >
                {k === "all" ? t("dash.allDocs") : t(k === "report" ? "common.reports" : "common.prescriptions")}
              </button>
            ))}
          </div>
        </div>

        {/* compare banner */}
        <AnimatePresence>
          {selected.length >= 1 && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl2 border border-sky2/25 bg-sky2/10 px-5 py-3.5"
            >
              <p className="text-sm text-paper/90">
                {selected.length} {t("common.reports").toLowerCase()} {t("dash.selectedCompare")}
              </p>
              <div className="flex gap-2">
                <Link
                  to={`/app/compare?ids=${selected.join(",")}`}
                  className={`btn-primary !px-5 !py-2 ${selected.length < 2 ? "pointer-events-none opacity-50" : ""}`}
                >
                  <GitCompareArrows className="h-4 w-4" /> {t("dash.compareN")} {selected.length}
                </Link>
                <button className="btn-ghost !py-2" onClick={() => setSelected([])}>
                  {t("common.clear")}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* library grid */}
        {loading ? (
          <Spinner label={t("common.loading")} />
        ) : items.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title={t("dash.emptyTitle")}
              body={t("dash.emptyBody")}
            />
          </div>
        ) : (
          <Stagger className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((doc) => {
              const Icon = KIND_ICON[doc.kind];
              return (
                <StaggerItem key={doc.id}>
                  <div
                    className={`panel group relative h-full p-5 transition-all duration-300 hover:-translate-y-1 hover:border-mint/25 ${
                      selected.includes(doc.id) ? "!border-sky2/50 ring-1 ring-sky2/30" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 place-items-center rounded-xl border border-border/80 bg-ink-700 text-mint">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-display text-[15px] font-semibold leading-tight text-paper">
                            {doc.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-mist">
                            {new Date(doc.created_at).toLocaleString(undefined, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </p>
                        </div>
                      </div>
                      <button
                        title={selected.includes(doc.id) ? t("dash.removeCompare") : t("dash.addCompare")}
                        onClick={() => toggleSelect(doc.id)}
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-all ${
                          selected.includes(doc.id)
                            ? "border-sky2/50 bg-sky2/15 text-sky2"
                            : "border-border/80 text-mist hover:border-sky2/40 hover:text-sky2"
                        }`}
                      >
                        <GitCompareArrows className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      <span className="chip capitalize">{t(doc.kind === "report" ? "dash.kindReport" : "dash.kindPrescription")}</span>
                      <span className="chip">{doc.page_count} {t("dash.pages")}</span>
                      <span className="chip">{Math.max(1, Math.round(doc.size_bytes / 1024))} KB</span>
                      {doc.kind === "report" ? (
                        <span className={`chip ${doc.abnormal_count ? "!text-abnormal" : "!text-normal"}`}>
                          {doc.abnormal_count} {t("dash.outsideRange")}
                        </span>
                      ) : (
                        <span className="chip !text-mint">{doc.medicine_count} {t("dash.medicines")}</span>
                      )}
                    </div>

                    <div className="mt-5 flex items-center gap-2">
                      <Link to={`/app/documents/${doc.id}`} className="btn-primary flex-1 !px-4 !py-2 !text-xs">
                        {t("dash.openAnalysis")}
                      </Link>
                      <a
                        href={`/api/documents/${doc.id}/summary.pdf`}
                        className="btn-ghost !px-3 !py-2"
                        title={t("dash.downloadSummary")}
                      >
                        <Download className="h-4 w-4" />
                      </a>
                      <button
                        className="btn-ghost !px-3 !py-2 hover:!border-abnormal/40 hover:!bg-abnormal/10"
                        title={t("dash.deleteDoc")}
                        onClick={() => removeDoc(doc)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </Stagger>
        )}

        {/* pagination */}
        {pages > 1 && (
          <div className="mt-8 flex items-center justify-center gap-3">
            <button className="btn-ghost !px-3.5 !py-2" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm text-mist">
              {t("dash.pageOf", { page, pages })}
            </span>
            <button className="btn-ghost !px-3.5 !py-2" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* typed prescription modal */}
      <AnimatePresence>
        {textOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-ink-950/80 p-4 backdrop-blur-sm"
            onClick={() => setTextOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 18 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              className="panel w-full max-w-lg p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-display text-lg font-semibold text-paper">{t("dash.typedTitle")}</p>
                  <p className="mt-1 text-xs text-mist">
                    {t("dash.typedBody")}
                  </p>
                </div>
                <button className="btn-ghost !p-2" onClick={() => setTextOpen(false)}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <textarea
                className="field mt-4 min-h-[160px] font-mono text-xs leading-relaxed"
                placeholder={"Tab Paracetamol 500 mg SOS\nTab Azithromycin 500 mg OD x 3 days\nAdvice: rest, fluids, review in 5 days"}
                value={textValue}
                onChange={(e) => setTextValue(e.target.value)}
              />
              <div className="mt-4 flex justify-end gap-2">
                <button className="btn-ghost" onClick={() => setTextOpen(false)}>{t("common.cancel")}</button>
                <button className="btn-primary" disabled={textBusy || textValue.trim().length < 5} onClick={submitTyped}>
                  {textBusy ? t("dash.analysingRx") : t("dash.analyseRx")}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
