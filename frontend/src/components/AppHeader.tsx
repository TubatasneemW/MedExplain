import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { BookText, GitCompareArrows, Languages, LayoutGrid, LogOut, Settings } from "lucide-react";
import { Brand } from "./ui";
import { useAuth } from "../store/auth";
import { LANGS, useI18n } from "../i18n";
import type { Lang } from "../i18n";

export default function AppHeader({ active }: { active?: "library" | "dictionary" | "compare" | "settings" }) {
  const { user, logout } = useAuth();
  const { lang, setLang, t } = useI18n();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const links = [
    { to: "/app", label: t("nav.library"), icon: LayoutGrid, key: "library" },
    { to: "/app/dictionary", label: t("nav.dictionary"), icon: BookText, key: "dictionary" },
    { to: "/app/compare", label: t("nav.compare"), icon: GitCompareArrows, key: "compare" },
    { to: "/app/settings", label: t("nav.settings"), icon: Settings, key: "settings" },
  ] as const;
  const cycleLang = () => {
    const order: Lang[] = ["en", "hi", "kn"];
    setLang(order[(order.indexOf(lang) + 1) % order.length]);
  };
  return (
    <header className="sticky top-0 z-40 border-b border-border/50 bg-ink-950/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link to="/app" className="shrink-0">
          <Brand />
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link
              key={l.key}
              to={l.to}
              className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors ${
                active === l.key ? "text-mint" : "text-mist hover:text-paper"
              }`}
            >
              {active === l.key && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-full border border-mint/25 bg-mint/10"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <l.icon className="relative h-4 w-4" />
              <span className="relative">{l.label}</span>
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium leading-tight text-paper">{user?.name}</p>
            <p className="text-[11px] leading-tight text-mist">{user?.email}</p>
          </div>
          <button
            onClick={cycleLang}
            className="btn-ghost !px-3 !py-2"
            title={t("nav.language")}
            aria-label={t("nav.language")}
          >
            <Languages className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase">{lang}</span>
          </button>
          <button
            className="btn-ghost !px-4 !py-2"
            onClick={async () => {
              setBusy(true);
              logout();
              navigate("/");
            }}
            disabled={busy}
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">{t("nav.signOut")}</span>
          </button>
        </div>
      </div>
      <nav className="flex items-center gap-1 overflow-x-auto border-t border-border/50 px-4 py-2 md:hidden">
        {links.map((l) => (
          <Link
            key={l.key}
            to={l.to}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs ${
              active === l.key ? "bg-mint/15 text-mint" : "text-mist"
            }`}
          >
            <l.icon className="h-3.5 w-3.5" />
            {l.label}
          </Link>
        ))}
        <button
          onClick={cycleLang}
          className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-mist"
        >
          <Languages className="h-3.5 w-3.5" />
          {LANGS.find((l) => l.code === lang)?.native ?? lang}
        </button>
      </nav>
    </header>
  );
}
