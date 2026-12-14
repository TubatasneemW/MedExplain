import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { useI18n } from "../i18n";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-ink-950 px-6 text-center">
      <div className="pointer-events-none absolute inset-0 bg-aurora" />
      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-mint/25 bg-mint/10 text-mint">
        <Compass className="h-7 w-7" />
      </div>
      <div>
        <p className="font-display text-4xl font-semibold text-paper">{t("nf.title")}</p>
        <p className="mt-2 text-sm text-mist">{t("nf.body2")}</p>
      </div>
      <Link to="/" className="btn-primary">{t("nf.home")}</Link>
    </div>
  );
}
