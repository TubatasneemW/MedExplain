import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CornerDownLeft, FileSearch, MessagesSquare, Mic, MicOff, Send, User, Volume2, VolumeX } from "lucide-react";
import { api, apiError } from "../api/client";
import type { ChatMsg } from "../api/types";
import { Spinner, useToast } from "./ui";
import { useI18n } from "../i18n";

interface SpeechRecognitionResultItem {
  [index: number]: { transcript: string };
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultItem;
  };
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function ChatPanel({
  docId,
  suggested,
}: {
  docId: string;
  suggested: string[];
}) {
  const toast = useToast();
  const { lang, t } = useI18n();
  const [messages, setMessages] = useState<ChatMsg[] | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [engine, setEngine] = useState<string>("grounded");
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recogRef = useRef<{ stop: () => void } | null>(null);
  const baseInputRef = useRef("");

  useEffect(() => {
    return () => {
      recogRef.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    api
      .get<ChatMsg[]>(`/chat/${docId}/messages`)
      .then((r) => setMessages(r.data))
      .catch(() => setMessages([]));
  }, [docId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    const optimistic: ChatMsg = {
      id: `local-${Date.now()}`,
      role: "user",
      content: q,
      sources: [],
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...(m ?? []), optimistic]);
    try {
      const res = await api.post(`/chat/${docId}`, { question: q, lang });
      setEngine(res.data.engine);
      const refreshed = await api.get<ChatMsg[]>(`/chat/${docId}/messages`);
      setMessages(refreshed.data);
    } catch (err) {
      toast("error", apiError(err));
      setMessages((m) => (m ?? []).filter((x) => x.id !== optimistic.id));
    } finally {
      setBusy(false);
    }
  };

  const toggleListening = () => {
    if (listening) {
      recogRef.current?.stop();
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      toast("info", t("chat.voiceUnsupported"));
      return;
    }
    const recog = new Ctor();
    recog.lang = navigator.language || "en-US";
    recog.interimResults = true;
    recog.continuous = false;
    baseInputRef.current = input;
    recog.onresult = (e) => {
      let transcript = "";
      for (let i = 0; i < e.results.length; i++) {
        transcript += e.results[i][0].transcript;
      }
      const base = baseInputRef.current;
      setInput(base ? `${base} ${transcript}`.trim() : transcript);
    };
    recog.onend = () => setListening(false);
    recog.onerror = () => setListening(false);
    recogRef.current = recog;
    setListening(true);
    recog.start();
  };

  const toggleSpeak = (m: ChatMsg) => {
    if (!("speechSynthesis" in window)) return;
    if (speakingId === m.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(m.content);
    utter.rate = 1;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(m.id);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border/80 pb-3">
        <div className="flex items-center gap-2 text-mint">
          <MessagesSquare className="h-4 w-4" />
          <p className="text-xs font-semibold uppercase tracking-[0.2em]">{t("chat.title")}</p>
        </div>
        <span className="chip !text-[10px]">
          <FileSearch className="h-3 w-3 text-sky2" />
          {engine === "llm" ? t("chat.llm") : t("chat.grounded")}
        </span>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto py-4 pr-1">
        {messages === null ? (
          <Spinner label="Loading conversation…" />
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-10 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-2xl border border-mint/25 bg-mint/10 text-mint">
              <MessagesSquare className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-paper">{t("chat.empty")}</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-mist">
                {t("chat.emptyBody")}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {suggested.map((s) => (
                <button key={s} className="chip transition-colors hover:!border-mint/40 hover:!text-mint" onClick={() => ask(s)}>
                  <CornerDownLeft className="h-3 w-3" /> {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className={`flex gap-2.5 ${m.role === "user" ? "flex-row-reverse" : ""}`}
            >
              <div
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${
                  m.role === "user" ? "border-border/80 bg-ink-800 text-paper" : "border-mint/30 bg-mint/10 text-mint"
                }`}
              >
                {m.role === "user" ? <User className="h-3.5 w-3.5" /> : <FileSearch className="h-3.5 w-3.5" />}
              </div>
              <div className={`max-w-[85%] ${m.role === "user" ? "text-right" : ""}`}>
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-md bg-mint/15 text-paper"
                      : "rounded-bl-md border border-border/80 bg-ink-800/70 text-paper/90"
                  }`}
                >
                  {m.content}
                </div>
                {(!!m.sources?.length || m.role === "assistant") && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {m.sources?.map((s, i) => (
                      <span key={i} className="chip !py-0.5 !text-[10px] !text-sky2">
                        <FileSearch className="h-3 w-3" /> {t("chat.pageSource", { page: s.page })}
                      </span>
                    ))}
                    {m.role === "assistant" && (
                      <button
                        onClick={() => toggleSpeak(m)}
                        className={`chip !py-0.5 !text-[10px] transition-colors ${
                          speakingId === m.id ? "!border-mint/50 !text-mint" : "hover:!text-mint"
                        }`}
                        title={speakingId === m.id ? t("chat.stopReading") : t("chat.readAloud")}
                      >
                        {speakingId === m.id ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                        {speakingId === m.id ? t("chat.stop") : t("chat.listen")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          ))
        )}
        <AnimatePresence>
          {busy && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-1.5 pl-10"
            >
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-1.5 w-1.5 rounded-full bg-mint"
                  animate={{ opacity: [0.25, 1, 0.25] }}
                  transition={{ duration: 1, repeat: Infinity, delay: i * 0.18 }}
                />
              ))}
              <span className="ml-2 text-xs text-mist">{t("chat.reading")}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <form
        className="mt-3 flex items-center gap-2 rounded-full border border-border/80 bg-ink-900/80 py-1.5 pl-4 pr-1.5 transition-all focus-within:border-mint/40"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <input
          className="min-w-0 flex-1 bg-transparent text-sm text-paper outline-none placeholder:text-mist/50"
          placeholder={listening ? t("chat.listening") : t("chat.placeholder")}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          type="button"
          onClick={toggleListening}
          className={`btn-ghost !rounded-full !p-2.5 ${listening ? "!text-abnormal animate-pulse" : ""}`}
          title={listening ? t("chat.stopListening") : t("chat.speak")}
          aria-label={listening ? t("chat.stopListening") : t("chat.speak")}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button className="btn-primary !rounded-full !p-2.5" disabled={busy || !input.trim()} type="submit">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
