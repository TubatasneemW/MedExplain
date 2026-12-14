import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookMarked,
  Download,
  FileSearch,
  FlaskConical,
  Languages,
  ListChecks,
  MessagesSquare,
  Pill,
  Sparkles,
  StickyNote,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { api, apiError } from "../api/client";
import type { DocDetail, HighlightRect, LocalizedSummary } from "../api/types";
import ChatPanel from "../components/ChatPanel";
import MedicineCard from "../components/MedicineCard";
import PdfViewer from "../components/PdfViewer";
import AppHeader from "../components/AppHeader";
import { CATEGORY_STYLE, Spinner, useToast } from "../components/ui";
import { useI18n } from "../i18n";

type Tab = "report" | "summary" | "medicines" | "chat";

const TABS: { key: Tab; labelKey: string; icon: typeof FileSearch }[] = [
  { key: "report", labelKey: "doc.tab.report", icon: FileSearch },
  { key: "summary", labelKey: "doc.tab.summary", icon: ListChecks },
  { key: "medicines", labelKey: "doc.tab.medicines", icon: Pill },
  { key: "chat", labelKey: "doc.tab.chat", icon: MessagesSquare },
];

export default function DocumentView() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { lang, t } = useI18n();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<DocDetail | null>(null);
  const [tab, setTab] = useState<Tab>("summary");
  const [mobileTab, setMobileTab] = useState<Tab>("report");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<HighlightRect | null>(null);
  const [filters, setFilters] = useState<Record<string, boolean>>({
    abnormal: true,
    finding: true,
    term: true,
    normal: true,
  });
  const detailRef = useRef<HTMLDivElement>(null);
  const [localized, setLocalized] = useState<LocalizedSummary | null>(null);
  const [translating, setTranslating] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);

  useEffect(() => {
    if (!id) return;
    api
      .get<DocDetail>(`/documents/${id}`)
      .then((r) => {
        setDoc(r.data);
        setTab("summary");
      })
      .catch((err) => toast("error", apiError(err)));
  }, [id, toast]);

  useEffect(() => {
    if (selected) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selected]);

  const removeDoc = async () => {
    if (!doc) return;
    try {
      await api.delete(`/documents/${doc.id}`);
      toast("success", "Document deleted.");
      navigate("/app");
    } catch (err) {
      toast("error", apiError(err));
    }
  };

  const toggleTranslation = async () => {
    if (showTranslation) {
      setShowTranslation(false);
      return;
    }
    if (localized) {
      setShowTranslation(true);
      return;
    }
    setTranslating(true);
    try {
      const res = await api.get<LocalizedSummary>(`/documents/${id}/localized`, {
        params: { lang },
      });
      setLocalized(res.data);
      setShowTranslation(true);
    } catch (err) {
      toast("error", apiError(err));
    } finally {
      setTranslating(false);
    }
  };

  const highlights = useMemo(() => doc?.analysis?.highlights ?? [], [doc]);
  const sections = doc?.analysis?.sections;
  const suggested = useMemo(() => {
    const base = ["Summarize my entire report."];
    const ab = sections?.abnormal_values?.[0];
    if (ab) base.push(`What does my ${ab.name} level mean?`);
    const med = doc?.analysis?.medicines?.[0];
    if (med) base.push(`Explain my ${med.name} medicine.`);
    return base;
  }, [sections, doc]);

  if (!doc || !sections) {
    return (
      <div className="min-h-screen bg-ink-950">
        <AppHeader />
        <Spinner label={t("doc.preparing")} />
      </div>
    );
  }

  const isReport = doc.kind === "report";
  const abnormal = sections.abnormal_values ?? [];
  const tests = sections.test_results ?? [];
  const findings = sections.important_findings ?? [];
  const terms = sections.terminology ?? [];
  const discuss = sections.discuss ?? [];
  const medicines = doc.analysis.medicines ?? [];

  const leftPanel = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {Object.entries(CATEGORY_STYLE).map(([key, cfg]) => (
          <button
            key={key}
            onClick={() => setFilters((f) => ({ ...f, [key]: f[key] === false }))}
            className={`chip transition-all ${
              filters[key] === false ? "!opacity-40" : ""
            } !text-[10px] hover:!border-mint/30`}
            title={t("doc.filtersTitle")}
          >
            <span className={`h-2 w-2 rounded-full ${cfg.dot}`} />
            {cfg.label}
          </button>
        ))}
      </div>
      {doc.is_image && doc.has_file ? (
        <div className="flex flex-1 items-center justify-center overflow-auto rounded-xl border border-border/80 bg-ink-900/80 p-4">
          <img
            src={`/api/documents/${doc.id}/file`}
            alt="Prescription"
            className="max-h-full max-w-full rounded-lg object-contain shadow-card"
          />
        </div>
      ) : doc.is_typed || !doc.has_file ? (
        <div className="flex-1 overflow-auto rounded-xl border border-border/80 bg-ink-900/80 p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-mist">Prescription text</p>
          <pre className="mt-3 whitespace-pre-wrap font-mono text-xs leading-relaxed text-paper/85">
            {doc.analysis.ocr_text ?? doc.title}
          </pre>
        </div>
      ) : (
        <PdfViewer
          docId={doc.id}
          pageCount={Math.max(doc.page_count, 1)}
          highlights={highlights}
          page={page}
          onPageChange={setPage}
          selectedId={selected?.id ?? null}
          onSelect={(h) => {
            setSelected(h);
            setTab("summary");
            setMobileTab("summary");
          }}
          filters={filters}
          onFilterToggle={(cat) => setFilters((f) => ({ ...f, [cat]: f[cat] === false }))}
        />
      )}
    </div>
  );

  const summaryPanel = (
    <div className="space-y-4">
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            ref={detailRef}
            className="relative rounded-xl2 border border-mint/30 bg-mint/10 p-5"
          >
            <button className="absolute right-3 top-3 text-mist hover:text-paper" onClick={() => setSelected(null)}>
              <X className="h-4 w-4" />
            </button>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-mint">
              <Sparkles className="h-3.5 w-3.5" /> {t("doc.fromPage", { page: selected.page + 1 })}
            </p>
            <p className="mt-2 font-display text-lg font-semibold text-paper">{selected.title}</p>
            <p className="mt-1 rounded-lg bg-ink-950/50 px-3 py-2 font-mono text-[11px] leading-relaxed text-mist">
              {selected.text}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-paper/90">{selected.explanation}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {!!doc.analysis.warnings?.length && (
        <div className="rounded-xl2 border border-amber2/30 bg-amber2/10 p-4">
          {doc.analysis.warnings.map((w, i) => (
            <p key={i} className="flex items-start gap-2 text-sm leading-relaxed text-amber2">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              {w}
            </p>
          ))}
        </div>
      )}

      <Section title={t("doc.overall")} icon={<BookMarked className="h-4 w-4" />} tint="text-mint">
        <p className="text-sm leading-relaxed text-paper/90">
          {showTranslation && localized ? localized.summary : sections.summary}
        </p>
        {showTranslation && localized && (
          <p className="mt-2 text-[11px] italic text-mist">{t("doc.translationNote")}</p>
        )}
      </Section>

      <Section
        title={`${t("doc.findings")} (${showTranslation && localized ? localized.important_findings.length : findings.length})`}
        icon={<StickyNote className="h-4 w-4" />}
        tint="text-finding"
        badge={(showTranslation && localized ? localized.important_findings.length : findings.length) ? String(showTranslation && localized ? localized.important_findings.length : findings.length) : undefined}
      >
        {showTranslation && localized ? (
          localized.important_findings.length === 0 ? (
            <Empty text={t("doc.noFindings")} />
          ) : (
            localized.important_findings.map((f, i) => (
              <div key={i} className="rounded-xl border border-border/80 bg-ink-800/60 p-4">
                <p className="text-[13px] font-medium leading-relaxed text-paper">{f.text}</p>
                <p className="mt-2 text-xs leading-relaxed text-mist">{f.explanation}</p>
                {f.page != null && <span className="chip mt-2 !text-[10px]">{t("chat.pageSource", { page: f.page })}</span>}
              </div>
            ))
          )
        ) : findings.length === 0 ? (
          <Empty text={t("doc.noFindings")} />
        ) : (
          findings.map((f, i) => (
            <div key={i} className="rounded-xl border border-border/80 bg-ink-800/60 p-4">
              <p className="text-[13px] font-medium leading-relaxed text-paper">{f.text}</p>
              <p className="mt-2 text-xs leading-relaxed text-mist">{f.explanation}</p>
              <span className="chip mt-2 !text-[10px]">page {f.page}</span>
            </div>
          ))
        )}
      </Section>

      <Section
        title={`${t("doc.abnormal")} (${abnormal.length})`}
        icon={<TriangleAlert className="h-4 w-4" />}
        tint="text-abnormal"
        badge={abnormal.length ? String(abnormal.length) : undefined}
      >
        {abnormal.length === 0 ? (
          <Empty text={t("doc.allNormal")} />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border/80">
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-ink-800/70 text-[10px] uppercase tracking-[0.14em] text-mist">
                <tr>
                  <th className="px-3 py-2.5">{t("doc.colTest")}</th>
                  <th className="px-3 py-2.5">{t("doc.colValue")}</th>
                  <th className="px-3 py-2.5">{t("doc.colReference")}</th>
                  <th className="px-3 py-2.5">{t("doc.colStatus")}</th>
                </tr>
              </thead>
              <tbody>
                {abnormal.map((t, i) => (
                  <motion.tr
                    key={i}
                    initial={{ opacity: 0 }}
                    whileInView={{ opacity: 1 }}
                    viewport={{ once: true }}
                    className="border-t border-border/50"
                  >
                    <td className="px-3 py-2.5 font-medium text-paper">{t.name}</td>
                    <td className="px-3 py-2.5 text-paper/90">
                      {t.value}
                      {t.unit ? ` ${t.unit}` : ""}
                    </td>
                    <td className="px-3 py-2.5 text-mist">{t.reference ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-abnormal/15 px-2 py-0.5 text-[10px] font-semibold text-abnormal">
                        {t.status_label}
                      </span>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 space-y-2">
          {abnormal.slice(0, 4).map((t, i) => (
            <p key={i} className="text-xs leading-relaxed text-mist">
              <span className="font-medium text-paper/90">{t.name}:</span> {t.explanation}
            </p>
          ))}
        </div>
      </Section>

      <Section title={`${t("doc.terminology")} (${terms.length})`} icon={<BookMarked className="h-4 w-4" />} tint="text-term">
        {terms.length === 0 ? (
          <Empty text={t("doc.noTerms")} />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {terms.map((t, i) => (
              <div key={i} className="rounded-xl border border-term/15 bg-term/5 p-3.5">
                <p className="text-[13px] font-semibold text-paper">{t.term}</p>
                <p className="mt-1 text-xs leading-relaxed text-mist">{t.explanation}</p>
              </div>
            ))}
          </div>
        )}
      </Section>

      {isReport && tests.length > 0 && (
        <Section title={`${t("doc.testResults")} (${tests.length})`} icon={<FlaskConical className="h-4 w-4" />} tint="text-sky2">
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {tests.map((t, i) => (
              <div key={i} className="flex items-center justify-between gap-3 rounded-lg border border-border/50 bg-ink-800/60 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium text-paper">{t.name}</p>
                  {t.measures && <p className="truncate text-[11px] text-mist">{t.measures}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-paper/90">
                    {t.value}
                    {t.unit ? ` ${t.unit}` : ""}
                  </p>
                  <span
                    className={`text-[10px] font-semibold ${
                      t.status === "normal" ? "text-normal" : t.status === "unknown" ? "text-mist" : "text-abnormal"
                    }`}
                  >
                    {t.status_label}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title={t("doc.discuss")} icon={<ListChecks className="h-4 w-4" />} tint="text-amber2">
        <ul className="space-y-2">
          {(showTranslation && localized ? localized.discuss : discuss).map((d, i) => (
            <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-paper/85">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber2/70" />
              {d}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );

  const medicinesPanel = (
    <div>
      <p className="text-sm leading-relaxed text-mist">
        {t("doc.medsIntro")}
      </p>
      {medicines.length === 0 ? (
        <div className="mt-6">
          <Empty text={t("doc.noMeds")} />
        </div>
      ) : (
        <div className="mt-5 grid gap-4 xl:grid-cols-2">
          {medicines.map((m, i) => (
            <MedicineCard key={m.name + i} med={m} index={i} />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="relative min-h-screen bg-ink-950">
      <div className="pointer-events-none fixed inset-0 bg-aurora opacity-50" />
      <AppHeader />

      {/* document header */}
      <div className="relative mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <Link to="/app" className="inline-flex items-center gap-1.5 text-xs text-mist transition-colors hover:text-paper">
              <ArrowLeft className="h-3.5 w-3.5" /> {t("doc.backToLibrary")}
            </Link>
            <h1 className="mt-2 truncate font-display text-2xl font-semibold tracking-tight text-paper">
              {doc.title}
            </h1>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="chip capitalize">{t(doc.kind === "report" ? "dash.kindReport" : "dash.kindPrescription")}</span>
              <span className="chip">{doc.page_count} {t("doc.pages")}</span>
              {isReport ? (
                <>
                  <span className="chip !text-sky2">{tests.length} {t("doc.testsRead")}</span>
                  <span className={`chip ${abnormal.length ? "!text-abnormal" : "!text-normal"}`}>
                    {abnormal.length} {t("dash.outsideRange")}
                  </span>
                </>
              ) : (
                <span className="chip !text-mint">{medicines.length} {t("doc.medicineCards")}</span>
              )}
              <span className="chip">{new Date(doc.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {lang !== "en" && (
              <button className="btn-ghost" onClick={toggleTranslation} disabled={translating}>
                <Languages className="h-4 w-4" /> {translating ? t("doc.translating") : showTranslation ? t("doc.showEnglish") : t("doc.translate")}
              </button>
            )}
            <a href={`/api/documents/${doc.id}/summary.pdf`} className="btn-ghost">
              <Download className="h-4 w-4" /> {t("doc.summaryPdf")}
            </a>
            <button className="btn-ghost hover:!border-abnormal/40 hover:!bg-abnormal/10" onClick={removeDoc}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* desktop tabs */}
        <div className="mt-6 hidden gap-1 rounded-full border border-border/80 bg-ink-800/60 p-1 md:inline-flex">
          {TABS.map((tb) => (
            <button
              key={tb.key}
              onClick={() => setTab(tb.key)}
              className={`relative inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm transition-colors ${
                tab === tb.key ? "text-white" : "text-mist hover:text-paper"
              }`}
            >
              {tab === tb.key && (
                <motion.span layoutId="doc-tab" className="absolute inset-0 rounded-full bg-mint" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
              )}
              <tb.icon className="relative h-4 w-4" />
              <span className="relative font-medium">{t(tb.labelKey)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* desktop two-panel layout */}
      <div className="relative mx-auto hidden max-w-7xl gap-5 px-4 pb-14 pt-6 sm:px-6 lg:grid lg:grid-cols-[1.02fr_1fr]">
        <div className="sticky top-24 h-[calc(100vh-9rem)]">{leftPanel}</div>
        <div className="max-h-[calc(100vh-9rem)] overflow-y-auto pr-1">
          {tab === "summary" && summaryPanel}
          {tab === "medicines" && medicinesPanel}
          {tab === "chat" && (
            <div className="h-[calc(100vh-11rem)]">
              <ChatPanel docId={doc.id} suggested={suggested} />
            </div>
          )}
          {tab === "report" && (
            <div className="grid h-full place-items-center text-sm text-mist">
              {t("doc.reportLeft")}
            </div>
          )}
        </div>
      </div>

      {/* mobile tabs + panels */}
      <div className="relative mx-auto max-w-7xl px-4 pb-24 pt-4 lg:hidden">
        <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center border-t border-border/80 bg-ink-950/90 px-3 py-2.5 backdrop-blur-xl">
          <div className="flex gap-1">
            {TABS.map((tb) => (
              <button
                key={tb.key}
                onClick={() => setMobileTab(tb.key)}
                className={`inline-flex flex-col items-center gap-1 rounded-xl px-4 py-1.5 text-[10px] font-medium ${
                  mobileTab === tb.key ? "bg-mint/10 text-mint" : "text-mist"
                }`}
              >
                <tb.icon className="h-4 w-4" />
                {t(tb.labelKey)}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-5">
          {mobileTab === "report" && <div className="h-[70vh]">{leftPanel}</div>}
          {mobileTab === "summary" && summaryPanel}
          {mobileTab === "medicines" && medicinesPanel}
          {mobileTab === "chat" && (
            <div className="h-[70vh]">
              <ChatPanel docId={doc.id} suggested={suggested} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  icon,
  tint,
  badge,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  tint: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.55 }}
      className="panel p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 font-display text-base font-semibold text-paper">
          <span className={tint}>{icon}</span>
          {title}
        </h2>
        {badge && <span className="chip !text-[10px]">{badge}</span>}
      </div>
      <div className="mt-4">{children}</div>
    </motion.section>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border/80 bg-ink-800/50 px-4 py-6 text-center text-xs leading-relaxed text-mist">
      {text}
    </div>
  );
}
