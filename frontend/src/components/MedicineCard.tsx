import { motion } from "framer-motion";
import {
  AlertTriangle,
  CalendarClock,
  Pill,
  Repeat2,
  ShieldAlert,
  Syringe,
  Thermometer,
} from "lucide-react";
import type { MedicineCard as MedCard } from "../api/types";
import { useI18n } from "../i18n";

export default function MedicineCard({ med, index }: { med: MedCard; index: number }) {
  const { t } = useI18n();
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.55, delay: Math.min(index * 0.06, 0.4) }}
      className={`panel relative h-full overflow-hidden p-5 ${
        med.uncertain ? "border-amber2/40" : ""
      }`}
    >
      {med.uncertain && (
        <div className="absolute inset-x-0 top-0 flex items-center gap-2 bg-amber2/10 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber2">
          <AlertTriangle className="h-3 w-3" /> {t("med.verifyPharmacist")}
        </div>
      )}
      <div className={med.uncertain ? "pt-6" : ""}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-mint/25 bg-mint/10 text-mint">
              <Pill className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-[15px] font-semibold leading-tight text-paper">{med.name}</p>
              <p className="mt-0.5 text-[11px] text-mist">{med.drugClass}</p>
            </div>
          </div>
          <span className="chip !text-[10px]">{t("med.asWritten")}</span>
        </div>

        <div className="mt-4 space-y-2.5 text-sm">
          <Row icon={<Thermometer className="h-3.5 w-3.5" />} label={t("med.why")}>
            {med.purpose}
          </Row>
          <Row icon={<Syringe className="h-3.5 w-3.5" />} label={t("med.how")}>
            {med.mechanism}
          </Row>
          <Row icon={<Repeat2 className="h-3.5 w-3.5" />} label={t("med.sideEffects")}>
            {med.sideEffects.slice(0, 4).join(" · ")}
          </Row>
          <Row icon={<ShieldAlert className="h-3.5 w-3.5" />} label={t("med.precautions")}>
            {med.precautions.slice(0, 3).join(" · ")}
          </Row>
          {(med.dosage || med.frequency || med.duration || med.quantity) && (
            <div className="rounded-xl border border-mint/20 bg-mint/5 px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-mint">
                <CalendarClock className="h-3 w-3" /> {t("med.fromDoc")}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {med.dosage && <span className="chip !text-[10px] !text-paper">dose {med.dosage}</span>}
                {med.frequency && <span className="chip !text-[10px] !text-paper">{med.frequency}</span>}
                {med.duration && <span className="chip !text-[10px] !text-paper">{med.duration}</span>}
                {med.quantity && <span className="chip !text-[10px] !text-paper">{med.quantity}</span>}
              </div>
            </div>
          )}
          {med.raw_line && (
            <p className="rounded-lg border border-border/80 bg-ink-800/60 px-3 py-2 font-mono text-[10.5px] leading-relaxed text-mist">
              {med.raw_line}
            </p>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function Row({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 text-mist/70">{icon}</span>
      <p className="text-[13.5px] leading-relaxed text-paper/85">
        <span className="mr-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-mist">{label}</span>
        <br />
        {children}
      </p>
    </div>
  );
}
