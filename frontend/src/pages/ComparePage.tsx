import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, GitCompareArrows, TriangleAlert } from "lucide-react";
import { api, apiError } from "../api/client";
import type { CompareData } from "../api/types";
import AppHeader from "../components/AppHeader";
import { EmptyState, Spinner, useToast } from "../components/ui";
import { useI18n } from "../i18n";

export default function ComparePage() {
  const [params] = useSearchParams();
  const toast = useToast();
  const { t } = useI18n();
  const ids = params.get("ids") ?? "";
  const [data, setData] = useState<CompareData | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (ids.split(",").filter(Boolean).length < 2) {
      setMissing(true);
      return;
    }
    api
      .get<CompareData>("/documents/compare", { params: { ids } })
      .then((r) => setData(r.data))
      .catch((err) => toast("error", apiError(err)));
  }, [ids, toast]);

  return (
    <div className="relative min-h-screen bg-ink-950">
      <div className="pointer-events-none fixed inset-0 bg-aurora opacity-50" />
      <AppHeader active="compare" />
      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Link to="/app" className="inline-flex items-center gap-1.5 text-xs text-mist transition-colors hover:text-paper">
          <ArrowLeft className="h-3.5 w-3.5" /> {t("doc.backToLibrary")}
        </Link>
        <p className="eyebrow mt-3">{t("cmp.eyebrowVal")}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-paper">
          {t("cmp.titleVal")}
        </h1>

        {missing ? (
          <div className="mt-8">
            <EmptyState
              icon={<GitCompareArrows className="h-6 w-6" />}
              title={t("cmp.pickTwoTitle")}
              body={t("cmp.pickTwoBody")}
              action={<Link to="/app" className="btn-primary">{t("cmp.goLibrary")}</Link>}
            />
          </div>
        ) : !data ? (
          <Spinner label={t("cmp.loading")} />
        ) : (
          <>
            <div className="mt-6 flex flex-wrap gap-2">
              {data.documents.map((d, i) => (
                <span key={d.id} className="chip !text-[11px] !text-paper">
                  <span className="h-2 w-2 rounded-full" style={{ background: i === 0 ? "#F04438" : i === 1 ? "#59C2E8" : i === 2 ? "#F5C044" : "#F87171" }} />
                  {d.title}
                </span>
              ))}
            </div>

            {!!data.shared_abnormal.length && (
              <div className="mt-5 rounded-xl2 border border-abnormal/30 bg-abnormal/10 p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-abnormal">
                  <TriangleAlert className="h-4 w-4" /> {t("cmp.flaggedBanner")}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {data.shared_abnormal.map((s) => (
                    <span key={s} className="chip !text-[10px] !border-abnormal/30 !bg-abnormal/10 !text-abnormal">{s}</span>
                  ))}
                </div>
              </div>
            )}

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="panel mt-6 overflow-hidden"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[12.5px]">
                  <thead className="bg-ink-800/70 text-[10px] uppercase tracking-[0.14em] text-mist">
                    <tr>
                      <th className="px-4 py-3">{t("cmp.parameter")}</th>
                      {data.documents.map((d) => (
                        <th key={d.id} className="px-4 py-3">{d.title.slice(0, 22)}{d.title.length > 22 ? "…" : ""}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row, i) => (
                      <tr key={row.test + i} className="border-t border-border/50 transition-colors hover:bg-ink-800/60">
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-paper">{row.test}</p>
                          {row.reference && <p className="text-[11px] text-mist">ref {row.reference}</p>}
                        </td>
                        {data.documents.map((d) => {
                          const val = row.values[d.id];
                          const flagged = val?.includes("Above range") || val?.includes("Below range") || val?.includes("Flagged");
                          return (
                            <td key={d.id} className={`px-4 py-2.5 ${flagged ? "text-abnormal" : "text-paper/85"}`}>
                              {val ?? <span className="text-mist/50">{t("cmp.notPresent")}</span>}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
            <p className="mt-4 text-xs leading-relaxed text-mist">
              {t("cmp.footnote")}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
