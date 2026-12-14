import { useEffect, useState } from "react";
import { KeyRound, Mail, ShieldCheck, Sparkles, User2 } from "lucide-react";
import { api, apiError } from "../api/client";
import type { Stats } from "../api/types";
import AppHeader from "../components/AppHeader";
import { Counter, useToast } from "../components/ui";
import { useAuth } from "../store/auth";
import { LANGS, useI18n } from "../i18n";
import type { Lang } from "../i18n";

export default function SettingsPage() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const { lang, setLang, t } = useI18n();
  const [stats, setStats] = useState<Stats | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<Stats>("/documents/stats/summary").then((r) => setStats(r.data)).catch(() => setStats(null));
  }, []);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirm) {
      toast("error", t("set.pwMismatch"));
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/password", { current_password: current, new_password: next });
      toast("success", t("set.pwUpdated"));
      setCurrent("");
      setNext("");
      setConfirm("");
      refresh();
    } catch (err) {
      toast("error", apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-ink-950">
      <div className="pointer-events-none fixed inset-0 bg-aurora opacity-50" />
      <AppHeader active="settings" />
      <div className="relative mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <p className="eyebrow">{t("set.eyebrow")}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-paper">{t("set.title")}</h1>

        <div className="mt-7 grid gap-4 md:grid-cols-2">
          <div className="panel p-6">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-mist">
              <User2 className="h-3.5 w-3.5 text-mint" /> {t("set.profile")}
            </p>
            <div className="mt-5 space-y-4">
              <InfoRow icon={<User2 className="h-4 w-4" />} label={t("set.name")} value={user?.name ?? "—"} />
              <InfoRow icon={<Mail className="h-4 w-4" />} label={t("set.email")} value={user?.email ?? "—"} />
              <InfoRow
                icon={<Sparkles className="h-4 w-4" />}
                label={t("set.memberSince")}
                value={user ? new Date(user.created_at).toLocaleDateString(undefined, { dateStyle: "long" }) : "—"}
              />
            </div>
          </div>

          <div className="panel p-6">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-mist">
              <Sparkles className="h-3.5 w-3.5 text-mint" /> {t("set.footprint")}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-4">
              {[
                { l: t("dash.stat.documents"), v: stats?.documents ?? 0 },
                { l: t("dash.stat.reports"), v: stats?.reports ?? 0 },
                { l: t("dash.stat.prescriptions"), v: stats?.prescriptions ?? 0 },
                { l: t("dash.stat.chat"), v: stats?.chat_messages ?? 0 },
              ].map((s) => (
                <div key={s.l} className="rounded-xl border border-border/80 bg-ink-800/60 p-4">
                  <p className="font-display text-2xl font-semibold text-paper">
                    <Counter value={s.v} />
                  </p>
                  <p className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-mist">{s.l}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="panel mt-4 p-6">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-mist">
            <KeyRound className="h-3.5 w-3.5 text-mint" /> {t("set.changePw")}
          </p>
          <form className="mt-5 grid gap-4 sm:grid-cols-3" onSubmit={changePassword}>
            <div>
              <label className="label">{t("set.currentPw")}</label>
              <input type="password" className="field" value={current} required autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} />
            </div>
            <div>
              <label className="label">{t("set.newPw")}</label>
              <input type="password" className="field" value={next} required minLength={8} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} />
            </div>
            <div>
              <label className="label">{t("set.confirmPw")}</label>
              <input type="password" className="field" value={confirm} required minLength={8} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <div className="sm:col-span-3">
              <button className="btn-primary" disabled={busy} type="submit">
                {busy ? t("set.updating") : t("set.updatePw")}
              </button>
            </div>
          </form>
        </div>

        <div className="panel mt-4 p-6">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-mist">
            <Sparkles className="h-3.5 w-3.5 text-mint" /> {t("set.language")}
          </p>
          <p className="mt-1 text-sm text-mist">{t("set.languageHint")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {LANGS.map((l) => (
              <button
                key={l.code}
                onClick={() => setLang(l.code as Lang)}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition-all ${
                  lang === l.code
                    ? "border-mint/40 bg-mint/10 text-mint"
                    : "border-border/80 text-mist hover:text-paper"
                }`}
              >
                {l.native}
              </button>
            ))}
          </div>
        </div>

        <div className="panel mt-4 flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
            <div>
              <p className="font-display text-base font-semibold text-paper">{t("set.privacy")}</p>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-mist">
                {t("set.privacyBody")}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-ink-800/60 px-4 py-3">
      <span className="text-mist">{icon}</span>
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-[0.16em] text-mist">{label}</p>
        <p className="truncate text-sm font-medium text-paper">{value}</p>
      </div>
    </div>
  );
}
