import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ShieldCheck, Sparkles } from "lucide-react";
import { Brand } from "../components/ui";
import { useI18n } from "../i18n";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink-950 px-4 py-14">
      <div className="pointer-events-none absolute inset-0 bg-aurora" />
      <div className="pointer-events-none absolute inset-0 bg-grid" />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -left-32 top-1/4 h-96 w-96 rounded-full bg-mint/10 blur-3xl"
        animate={{ scale: [1, 1.18, 1], opacity: [0.5, 0.8, 0.5] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -right-28 bottom-1/4 h-96 w-96 rounded-full bg-sky2/10 blur-3xl"
        animate={{ scale: [1.1, 1, 1.1], opacity: [0.4, 0.7, 0.4] }}
        transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        initial={{ opacity: 0, y: 26, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="mb-8 flex justify-center">
          <Link to="/"><Brand /></Link>
        </div>
        <div className="panel p-8">
          <span className="chip !border-mint/25 !bg-mint/10 !text-mint-soft">
            <Sparkles className="h-3.5 w-3.5" /> {t("auth.tagline")}
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-paper">{title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-mist">{subtitle}</p>
          <div className="mt-7">{children}</div>
          <div className="mt-6 text-sm text-mist">{footer}</div>
        </div>
        <p className="mt-6 flex items-center justify-center gap-2 text-center text-[11px] text-mist/70">
          <ShieldCheck className="h-3.5 w-3.5 text-mint/70" />
          {t("auth.privacyNote")}
        </p>
      </motion.div>
    </div>
  );
}
