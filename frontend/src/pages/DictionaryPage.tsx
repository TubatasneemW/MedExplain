import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BookOpenText, Search, ShieldAlert, Thermometer } from "lucide-react";
import { api, apiError } from "../api/client";
import type { DictEntry } from "../api/types";
import AppHeader from "../components/AppHeader";
import { EmptyState, Spinner, useToast } from "../components/ui";
import { useI18n } from "../i18n";

const TYPE_META: Record<string, { labelKey: string; cls: string }> = {
  test: { labelKey: "dict.test", cls: "text-mint !border-mint/30 !bg-mint/10" },
  terminology: { labelKey: "dict.terminology", cls: "text-term !border-term/30 !bg-term/10" },
  medicine: { labelKey: "dict.medicine", cls: "text-amber2 !border-amber2/30 !bg-amber2/10" },
};

export default function DictionaryPage() {
  const toast = useToast();
  const { lang, t } = useI18n();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<DictEntry[] | null>(null);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const res = await api.get<{ items: DictEntry[] }>("/dictionary", {
          params: { q: q.trim() || undefined, lang: lang === "en" ? undefined : lang },
        });
        if (alive) setItems(res.data.items);
      } catch (err) {
        if (alive) {
          toast("error", apiError(err));
          setItems([]);
        }
      }
    }, q ? 260 : 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, toast, lang]);

  const grouped = useMemo(() => {
    const byType: Record<string, DictEntry[]> = {};
    (items ?? []).forEach((it) => {
      (byType[it.type] ??= []).push(it);
    });
    return byType;
  }, [items]);

  return (
    <div className="relative min-h-screen bg-ink-950">
      <div className="pointer-events-none fixed inset-0 bg-aurora opacity-50" />
      <AppHeader active="dictionary" />
      <div className="relative mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <p className="eyebrow">{t("dict.eyebrow")}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-paper">
          {t("dict.title")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mist">
          {t("dict.subtitle")}
        </p>

        <div className="relative mt-7 max-w-xl">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mist/60" />
          <input
            className="field !pl-11"
            placeholder={t("dict.placeholder")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {items === null ? (
          <Spinner label={t("dict.loading")} />
        ) : (items ?? []).length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={<BookOpenText className="h-6 w-6" />}
              title={t("dict.noMatchTitle")}
              body={q ? t("dict.noMatchBody", { q }) : t("dict.unavailable")}
            />
          </div>
        ) : (
          <div className="mt-8 space-y-8">
            {(["test", "terminology", "medicine"] as const).map((type) =>
              grouped[type]?.length ? (
                <section key={type}>
                  <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-mist">
                    {type === "test" ? <Thermometer className="h-3.5 w-3.5" /> : type === "medicine" ? <ShieldAlert className="h-3.5 w-3.5" /> : <BookOpenText className="h-3.5 w-3.5" />}
                    {t(TYPE_META[type].labelKey)}s ({grouped[type].length})
                  </h2>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {grouped[type].map((it, i) => (
                      <motion.div
                        key={it.term + i}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: Math.min(i * 0.03, 0.3) }}
                        className="panel p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="font-display text-[15px] font-semibold text-paper">{it.term}</p>
                          <span className={`chip !py-0.5 !text-[10px] ${TYPE_META[it.type]?.cls ?? ""}`}>
                            {t(TYPE_META[it.type]?.labelKey ?? "dict.terminology")}
                          </span>
                        </div>
                        <p className="mt-2 text-[13px] leading-relaxed text-paper/85">{it.explanation}</p>
                        {it.type === "test" && (it.extra?.unit || it.extra?.reference) && (
                          <p className="mt-2 text-[11px] text-mist">
                            {it.extra?.unit ? `${t("dict.unitTag", { unit: it.extra.unit })} · ` : ""}
                            {it.extra?.reference ? t("dict.refTag", { ref: it.extra.reference }) : ""}
                          </p>
                        )}
                        {it.type === "medicine" && it.extra?.precautions?.length ? (
                          <p className="mt-2 text-[11px] leading-relaxed text-mist">
                            {t("dict.precautionsTag", { items: it.extra.precautions.slice(0, 2).join(" · ") })}
                          </p>
                        ) : null}
                      </motion.div>
                    ))}
                  </div>
                </section>
              ) : null
            )}
          </div>
        )}
      </div>
    </div>
  );
}
