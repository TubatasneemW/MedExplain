import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  BookOpenText,
  FileSearch,
  GitCompareArrows,
  Highlighter,
  Lock,
  MessagesSquare,
  Pill,
  ScanLine,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Brand, Counter, Reveal, Stagger, StaggerItem } from "../components/ui";
import { useAuth } from "../store/auth";
import { LANGS, useI18n } from "../i18n";

function HeroCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const resize = () => {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
    };
    resize();
    window.addEventListener("resize", resize);
    const nodes = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0001,
      vy: (Math.random() - 0.5) * 0.0001,
      r: Math.random() * 1.6 + 0.4,
    }));
    const colors = ["240,68,56", "47,111,208", "196,122,18"];
    const draw = () => {
      const { width: w, height: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > 1) n.vx *= -1;
        if (n.y < 0 || n.y > 1) n.vy *= -1;
      }
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = (a.x - b.x) * w;
          const dy = (a.y - b.y) * h;
          const d = Math.hypot(dx, dy);
          if (d < w * 0.12) {
            ctx.strokeStyle = `rgba(23,21,15,${0.08 * (1 - d / (w * 0.12))})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x * w, a.y * h);
            ctx.lineTo(b.x * w, b.y * h);
            ctx.stroke();
          }
        }
      }
      nodes.forEach((n, i) => {
        ctx.fillStyle = `rgba(${colors[i % colors.length]},0.55)`;
        ctx.beginPath();
        ctx.arc(n.x * w, n.y * h, n.r * window.devicePixelRatio, 0, Math.PI * 2);
        ctx.fill();
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [reduce]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full opacity-70" aria-hidden />;
}

function MockReport() {
  const { t } = useI18n();
  const rows = [
    { label: "Hemoglobin", value: "10.8 g/dL", cat: "abnormal" },
    { label: "Platelets", value: "265 ×10³/µL", cat: "normal" },
    { label: "Impression", value: "iron-deficiency pattern", cat: "finding" },
    { label: "HbA1c", value: "5.9 %", cat: "abnormal" },
    { label: "Serum ferritin", value: "9 ng/mL", cat: "term" },
  ];
  const tone: Record<string, string> = {
    abnormal: "hl-abnormal",
    normal: "hl-normal",
    finding: "hl-finding",
    term: "hl-term",
  };
  return (
    <div className="panel relative w-full overflow-hidden p-5">
      <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-mint/10 to-transparent" />
      <div className="relative mb-4 flex items-center justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-[0.25em] text-mist">Sunrise Diagnostics</p>
          <p className="font-display text-sm font-semibold text-paper">Complete Health Panel</p>
        </div>
        <span className="chip"><ScanLine className="h-3 w-3 text-mint" /> {t("land.analysed")}</span>
      </div>
      <div className="relative space-y-2.5">
        {rows.map((r, i) => (
          <motion.div
            key={r.label}
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.9 + i * 0.3, duration: 1.1 }}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${tone[r.cat]}`}
          >
            <span className="text-paper/90">{r.label}</span>
            <span className="font-semibold text-paper">{r.value}</span>
          </motion.div>
        ))}
      </div>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 2.6, duration: 1.2 }}
        className="relative mt-5 rounded-xl border border-mint/20 bg-mint/5 p-4"
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-mint">{t("land.plainLanguage")}</p>
        <p className="mt-1.5 text-sm leading-relaxed text-paper/90">
          {t("land.mockBody")}
        </p>
      </motion.div>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const { lang, setLang, t } = useI18n();
  const { scrollY } = useScroll();
  const heroY = useTransform(scrollY, [0, 600], [0, 24]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 4500);
    return () => clearInterval(t);
  }, []);
  const rotating =
    lang === "hi"
      ? ["रिपोर्ट", "प्रिस्क्रिप्शन", "लैब परिणाम", "फ़ॉलो-अप नोट्स"]
      : lang === "kn"
      ? ["ವರದಿಗಳು", "ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್‌ಗಳು", "ಲ್ಯಾಬ್ ಫಲಿತಾಂಶಗಳು", "ಫಾಲೋ-ಅಪ್ ಟಿಪ್ಪಣಿಗಳು"]
      : ["reports", "prescriptions", "lab results", "follow-up notes"];

  const features = [
    {
      icon: Highlighter,
      title: t("land.f1.title"),
      body: t("land.f1.body"),
      tag: t("land.f1.tag"),
      tone: {
        icon: "border-sky/30 bg-sky-pastel text-sky",
        tag: "border-sky/25 bg-sky-pastel text-sky",
        glow: "group-hover:border-sky/30",
        orb: "from-sky/30",
      },
    },
    {
      icon: MessagesSquare,
      title: t("land.f2.title"),
      body: t("land.f2.body"),
      tag: t("land.f2.tag"),
      tone: {
        icon: "border-mint/30 bg-mint-light text-mint",
        tag: "border-mint/25 bg-mint-light text-mint",
        glow: "group-hover:border-mint/30",
        orb: "from-mint/30",
      },
    },
    {
      icon: Pill,
      title: t("land.f3.title"),
      body: t("land.f3.body"),
      tag: t("land.f3.tag"),
      tone: {
        icon: "border-rose/30 bg-rose-pastel text-rose",
        tag: "border-rose/25 bg-rose-pastel text-rose",
        glow: "group-hover:border-rose/30",
        orb: "from-rose/30",
      },
    },
    {
      icon: BookOpenText,
      title: t("land.f4.title"),
      body: t("land.f4.body"),
      tag: t("land.f4.tag"),
      tone: {
        icon: "border-lavender/40 bg-lavender-pastel text-lavender",
        tag: "border-lavender/30 bg-lavender-pastel text-lavender",
        glow: "group-hover:border-lavender/40",
        orb: "from-lavender/30",
      },
    },
    {
      icon: GitCompareArrows,
      title: t("land.f5.title"),
      body: t("land.f5.body"),
      tag: t("land.f5.tag"),
      tone: {
        icon: "border-amber/30 bg-amber-pastel text-amber2",
        tag: "border-amber/25 bg-amber-pastel text-amber2",
        glow: "group-hover:border-amber/30",
        orb: "from-amber/30",
      },
    },
    {
      icon: Lock,
      title: t("land.f6.title"),
      body: t("land.f6.body"),
      tag: t("land.f6.tag"),
      tone: {
        icon: "border-emerald/30 bg-emerald-pastel text-emerald",
        tag: "border-emerald/25 bg-emerald-pastel text-emerald",
        glow: "group-hover:border-emerald/30",
        orb: "from-emerald/30",
      },
    },
  ];

  const steps = [
    { n: "01", title: t("land.s1.title"), body: t("land.s1.body") },
    { n: "02", title: t("land.s2.title"), body: t("land.s2.body") },
    { n: "03", title: t("land.s3.title"), body: t("land.s3.body") },
  ];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-ink-950">
      {/* ambient background */}
      <div className="pointer-events-none fixed inset-0 bg-aurora" />
      <div className="pointer-events-none fixed inset-0 bg-grid" />
      <div className="pointer-events-none fixed -left-32 top-24 h-96 w-96 rounded-full bg-lavender/30 blur-3xl" />
      <div className="pointer-events-none fixed -right-32 top-64 h-96 w-96 rounded-full bg-mint/25 blur-3xl" />
      <div className="pointer-events-none fixed bottom-0 left-1/3 h-96 w-96 rounded-full bg-sky2/20 blur-3xl" />

      {/* nav */}
      <header className="fixed inset-x-0 top-0 z-40">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Brand />
          <nav className="hidden items-center gap-7 text-sm text-mist md:flex">
            <a href="#features" className="transition-colors hover:text-paper">{t("land.navFeatures")}</a>
            <a href="#how" className="transition-colors hover:text-paper">{t("land.navHow")}</a>
            <a href="#safety" className="transition-colors hover:text-paper">{t("land.navSafety")}</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <div className="hidden items-center rounded-full border border-border/80 bg-ink-800/60 p-0.5 sm:flex" role="group" aria-label={t("nav.language")}>
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  onClick={() => setLang(l.code)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all duration-300 ${
                    lang === l.code ? "bg-mint/20 text-mint-soft shadow-[0_0_12px_rgba(45,212,191,0.35)]" : "text-mist hover:text-paper"
                  }`}
                >
                  {l.native}
                </button>
              ))}
            </div>
            {user ? (
              <Link to="/app" className="btn-primary !py-2">
                {t("land.ctaOpen")} <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/auth/login" className="btn-ghost !py-2">{t("land.signIn")}</Link>
                <Link to="/auth/register" className="btn-primary !py-2">
                  {t("land.getStarted")} <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* hero */}
      <motion.section style={{ y: heroY }} className="relative mx-auto max-w-6xl px-5 pb-16 pt-32 md:pt-40">
        <HeroCanvas />
        <div className="relative z-10 grid items-center gap-12 lg:grid-cols-[1.05fr_auto_1fr]">
          {/* left — copy */}
          <Stagger className="text-left">
            <StaggerItem>
              <span className="chip !border-mint/25 !bg-mint-light !text-mint-dark">
                <Sparkles className="h-3.5 w-3.5" /> {t("land.badge")}
              </span>
            </StaggerItem>
            <StaggerItem className="mt-6">
              <h1 className="text-balance font-display text-4xl font-semibold leading-[1.06] tracking-tight text-paper sm:text-5xl xl:text-6xl">
                {t("land.hero1")}
                <br />
                <span className="font-serif italic text-gradient">{t("land.hero2")}</span>
              </h1>
            </StaggerItem>
            <StaggerItem className="mt-6 max-w-xl">
              <motion.p
                key={`${lang}-${tick}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 2.4, ease: [0.22, 1, 0.36, 1] }}
                className="text-balance text-base leading-relaxed text-mist sm:text-lg"
              >
                {t("land.heroBody", { rotating: rotating[tick % rotating.length] })}
              </motion.p>
            </StaggerItem>
            <StaggerItem className="mt-9 flex flex-wrap items-center gap-3">
              <Link to={user ? "/app" : "/auth/register"} className="btn-gradient">
                {user ? t("land.ctaOpen") : t("land.cta")} <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#how" className="btn-ghost">{t("land.seeHow")}</a>
            </StaggerItem>
            <StaggerItem className="mt-10 grid grid-cols-3 gap-4 border-t border-border pt-8">
              {[
                { v: 130, s: "+", l: "land.statTests", c: "text-mint-dark" },
                { v: 85, s: "+", l: "land.statMeds", c: "text-sky2" },
                { v: 4, s: "", l: "land.statHighlights", c: "text-amber2" },
              ].map((k) => (
                <div key={k.l} className="text-left">
                  <p className={`font-display text-2xl font-semibold sm:text-3xl ${k.c}`}>
                    <Counter value={k.v} suffix={k.s} />
                  </p>
                  <p className="mt-1 text-[11px] uppercase tracking-[0.16em] text-mist">{t(k.l)}</p>
                </div>
              ))}
            </StaggerItem>
          </Stagger>

          {/* center — phone mockup with orbital rings */}
          <div className="relative mx-auto w-[270px] sm:w-[300px]">
            {/* orbital rings */}
            <svg className="pointer-events-none absolute -inset-14 h-[calc(100%+7rem)] w-[calc(100%+7rem)] animate-[spin_75s_linear_infinite]" viewBox="0 0 400 800" fill="none" aria-hidden>
              <circle cx="200" cy="400" r="330" stroke="rgba(23,21,15,0.14)" strokeWidth="1" strokeDasharray="3 7" />
              <circle cx="200" cy="400" r="290" stroke="rgba(240,68,56,0.35)" strokeWidth="1" strokeDasharray="1 9" />
            </svg>
            <svg className="pointer-events-none absolute -inset-10 h-[calc(100%+5rem)] w-[calc(100%+5rem)] animate-[spin_55s_linear_infinite_reverse]" viewBox="0 0 400 800" fill="none" aria-hidden>
              <circle cx="200" cy="400" r="300" stroke="rgba(23,21,15,0.10)" strokeWidth="1" />
              <circle cx="200" cy="400" r="262" stroke="rgba(47,111,208,0.22)" strokeWidth="1" strokeDasharray="2 6" />
            </svg>
            {/* red technical markers */}
            <span className="absolute -left-12 top-16 h-2.5 w-2.5 rounded-full bg-mint shadow-[0_0_0_4px_rgba(240,68,56,0.15)]" />
            <span className="absolute -right-10 top-40 h-2 w-2 rounded-full bg-sky2" />
            <span className="absolute -left-9 bottom-40 h-2 w-2 rounded-full bg-amber2" />
            <span className="absolute -right-12 bottom-24 h-2.5 w-2.5 rounded-full bg-mint" />
            {/* thin crosshair lines */}
            <span className="absolute -left-16 top-1/2 h-px w-10 bg-ink/20" />
            <span className="absolute -right-16 top-1/3 h-px w-12 bg-ink/20" />

            {/* floating chips */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.4, duration: 1.1 }}
              className="absolute -left-24 top-10 z-10 animate-floaty"
            >
              <div className="panel flex items-center gap-2 px-3 py-2 text-[11px] font-medium text-ink-2 shadow-card">
                <FileSearch className="h-3.5 w-3.5 text-mint-dark" /> {t("land.statTests")}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.7, duration: 1.1 }}
              className="absolute -right-20 top-1/3 z-10 animate-floaty"
              style={{ animationDelay: "1.2s" }}
            >
              <div className="panel flex items-center gap-2 px-3 py-2 text-[11px] font-medium text-ink-2 shadow-card">
                <Highlighter className="h-3.5 w-3.5 text-amber2" /> {t("land.statHighlights")}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 2.0, duration: 1.1 }}
              className="absolute -left-16 bottom-16 z-10 animate-floaty"
              style={{ animationDelay: "2.1s" }}
            >
              <div className="panel flex items-center gap-2 px-3 py-2 text-[11px] font-medium text-ink-2 shadow-card">
                <Pill className="h-3.5 w-3.5 text-sky2" /> {t("land.statMeds")}
              </div>
            </motion.div>

            {/* smartphone frame */}
            <motion.div
              initial={{ opacity: 0, y: 40, rotateY: -8 }}
              animate={{ opacity: 1, y: 0, rotateY: 0 }}
              transition={{ delay: 0.7, duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
              className="relative rounded-[2.4rem] border border-ink/15 bg-ink p-2 shadow-[0_30px_80px_-20px_rgba(23,21,15,0.35)]"
            >
              <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-ink" />
              <div className="overflow-hidden rounded-[1.9rem] bg-surface">
                <MockReport />
              </div>
            </motion.div>
          </div>

          {/* right — AI analysis panel */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9, duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
            className="panel p-6"
          >
            <p className="eyebrow !text-mint-dark">{t("land.techEyebrow")}</p>
            <h3 className="mt-2 font-display text-lg font-semibold text-paper">{t("land.techTitle")}</h3>
            <div className="mt-5 space-y-4">
              {[
                { icon: ScanLine, l: "land.tech1l", d: "land.tech1d" },
                { icon: FileSearch, l: "land.tech2l", d: "land.tech2d" },
                { icon: Highlighter, l: "land.tech3l", d: "land.tech3d" },
                { icon: MessagesSquare, l: "land.tech4l", d: "land.tech4d" },
              ].map((r, i) => (
                <div key={r.l} className="flex items-start gap-3">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-mist">
                    <r.icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[13px] font-semibold text-paper">
                      <span className="mr-1.5 font-mono text-[10px] text-mint-dark">0{i + 1}</span>
                      {t(r.l)}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-mist">{t(r.d)}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </motion.section>

      {/* features */}
      <section id="features" className="relative mx-auto max-w-6xl px-5 py-24">
        <Reveal>
          <p className="eyebrow">{t("land.featuresEyebrow")}</p>
          <h2 className="section-title mt-3 max-w-2xl text-balance">
            {t("land.featuresTitle")}
          </h2>
        </Reveal>
        <Stagger className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <StaggerItem key={f.title}>
              <div className={`panel group relative h-full overflow-hidden p-6 transition-all duration-500 hover:-translate-y-1.5 hover:shadow-card-hover ${f.tone.glow}`}>
                <div className={`absolute inset-x-0 -top-24 h-40 bg-gradient-to-b ${f.tone.orb} to-transparent opacity-0 blur-2xl transition-opacity duration-700 group-hover:opacity-100`} />
                <div className="relative">
                  <div className="flex items-start justify-between">
                    <div className={`grid h-11 w-11 place-items-center rounded-xl border ${f.tone.icon}`}>
                      <f.icon className="h-5 w-5" />
                    </div>
                    <span className={`chip !text-[9px] ${f.tone.tag}`}>{f.tag}</span>
                  </div>
                  <h3 className="mt-5 font-display text-lg font-semibold text-paper">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-mist">{f.body}</p>
                </div>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* how */}
      <section id="how" className="relative mx-auto max-w-6xl px-5 py-24">
        <Reveal>
          <p className="eyebrow">{t("land.howEyebrow")}</p>
          <h2 className="section-title mt-3 max-w-2xl text-balance">{t("land.howTitle")}</h2>
        </Reveal>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.14}>
              <div className="panel relative h-full p-6">
                <span className="text-gradient font-display text-5xl font-semibold">{s.n}</span>
                <h3 className="mt-2 font-display text-lg font-semibold text-paper">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-mist">{s.body}</p>
                {i < 2 && (
                  <div className="absolute -right-3 top-1/2 hidden h-6 w-6 place-items-center rounded-full border border-border/80 bg-ink-800 text-mint md:grid">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* safety */}
      <section id="safety" className="relative mx-auto max-w-6xl px-5 py-24">
        <Reveal>
          <div className="panel overflow-hidden">
            <div className="grid gap-8 p-8 md:grid-cols-[1.2fr_1fr] md:p-12">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-amber2/25 bg-amber2/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-amber2">
                  <ShieldCheck className="h-3.5 w-3.5" /> {t("land.safetyTag")}
                </div>
                <h2 className="section-title mt-4">{t("land.safetyTitle")}</h2>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-mist">
                  {t("land.safetyBody")}
                </p>
              </div>
              <div className="space-y-3">
                {[
                  t("land.s1"),
                  t("land.s2"),
                  t("land.s3"),
                  t("land.s4"),
                ].map((txt) => (
                  <div key={txt} className="flex items-center gap-3 rounded-xl border border-border/80 bg-ink-800/60 px-4 py-3 text-sm text-paper/85">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-mint" />
                    {txt}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* CTA */}
      <section className="relative mx-auto max-w-6xl px-5 pb-28">
        <Reveal>
          <div className="panel relative overflow-hidden p-10 text-center md:p-16">
            <div className="pointer-events-none absolute inset-0 bg-aurora opacity-80" />
            <div className="relative">
              <h2 className="font-display text-3xl font-semibold tracking-tight text-paper md:text-4xl">
                {t("land.ctaTitle")}
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-mist">
                {t("land.ctaBody")}
              </p>
              <Link to={user ? "/app" : "/auth/register"} className="btn-gradient mt-8">
                {user ? t("land.ctaOpen") : t("land.createFree")} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="relative border-t border-border/50 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-mist md:flex-row">
          <Brand />
          <p>{t("land.footer")}</p>
        </div>
      </footer>
    </div>
  );
}
