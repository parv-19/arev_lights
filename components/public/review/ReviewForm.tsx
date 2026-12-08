"use client";

import { useRef, useState } from "react";
import { Check, Copy, PencilLine, Star } from "lucide-react";

// Google Business Profile Place ID for Arev Lighting Solutions.
const PLACE_ID = "ChIJ0y1srLqFXjkRxItF-F5CFmo";
const GOOGLE_REVIEW_URL = `https://search.google.com/local/writereview?placeid=${encodeURIComponent(PLACE_ID)}`;

type Lang = "en" | "hi" | "gu";

const LANGS: { key: Lang; label: string }[] = [
  { key: "en", label: "English" },
  { key: "hi", label: "हिंदी" },
  { key: "gu", label: "ગુજરાતી" },
];

const T: Record<
  Lang,
  { sub: string; ph: string; custom: string; go: string; copied: string; note: string; s: string[] }
> = {
  en: {
    sub: "Share your experience. Pick a ready message below or write your own.",
    ph: "Write your own message here…",
    custom: "Write my own",
    go: "Copy & Open Google Review",
    copied: "Copied! Opening Google…",
    note: "When Google opens, just paste the message into the review box.",
    s: [
      "Excellent quality lights and very friendly service. Highly recommended!",
      "Wide range of LED lights at fair prices. Very happy with my purchase.",
      "Great collection and helpful staff. Found exactly what I needed.",
      "Fast, professional service and beautiful lighting options. Thank you!",
    ],
  },
  hi: {
    sub: "अपना अनुभव शेयर करें। नीचे से मैसेज चुनें या अपना खुद का लिखें।",
    ph: "अपना मैसेज यहाँ लिखें…",
    custom: "अपना मैसेज लिखें",
    go: "कॉपी करें और Google Review खोलें",
    copied: "कॉपी हो गया! Google खुल रहा है…",
    note: "Google खुलने पर मैसेज को review box में पेस्ट कर दें।",
    s: [
      "बहुत बढ़िया क्वालिटी की लाइट्स और शानदार सर्विस। ज़रूर सुझाऊँगा!",
      "LED लाइट्स की बड़ी रेंज और वाजिब दाम। खरीदारी से बहुत खुश हूँ।",
      "शानदार कलेक्शन और मददगार स्टाफ। जो चाहिए था वही मिल गया।",
      "तेज़ और प्रोफेशनल सर्विस, सुंदर लाइटिंग ऑप्शन। धन्यवाद!",
    ],
  },
  gu: {
    sub: "તમારો અનુભવ શેર કરો. નીચેથી મેસેજ પસંદ કરો અથવા પોતાનો લખો.",
    ph: "તમારો મેસેજ અહીં લખો…",
    custom: "મારો પોતાનો મેસેજ",
    go: "કૉપિ કરો અને Google Review ખોલો",
    copied: "કૉપિ થઈ ગયું! Google ખુલી રહ્યું છે…",
    note: "Google ખુલે ત્યારે મેસેજ review box માં પેસ્ટ કરી દેજો.",
    s: [
      "ખૂબ સરસ ક્વોલિટીની લાઇટ્સ અને સારી સર્વિસ. ચોક્કસ ભલામણ કરીશ!",
      "LED લાઇટ્સની મોટી રેન્જ અને વાજબી ભાવ. ખરીદીથી બહુ ખુશ છું.",
      "સરસ કલેક્શન અને મદદરૂપ સ્ટાફ. જે જોઈતું હતું તે મળી ગયું.",
      "ઝડપી અને પ્રોફેશનલ સર્વિસ, સુંદર લાઇટિંગ ઓપ્શન. આભાર!",
    ],
  },
};

function openGoogleReview() {
  // No "noopener" feature here: with it window.open always returns null,
  // which would trigger the same-tab fallback too.
  const win = window.open(GOOGLE_REVIEW_URL, "_blank");
  if (win) win.opener = null;
  else window.location.href = GOOGLE_REVIEW_URL; // popup blocked (some mobile browsers)
}

export default function ReviewForm() {
  const [lang, setLang] = useState<Lang>("en");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<number | "custom" | null>(null);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const t = T[lang];

  const changeLang = (next: Lang) => {
    setLang(next);
    setMessage("");
    setSelected(null);
    setCopied(false);
  };

  const copyFallback = () => {
    try {
      textareaRef.current?.select();
      document.execCommand("copy");
    } catch {
      /* ignore — user can still type in Google */
    }
  };

  const handleGo = async () => {
    const text = message.trim();
    if (text) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          copyFallback();
        }
      } catch {
        copyFallback();
      }
      setCopied(true);
    }
    openGoogleReview();
  };

  return (
    <div className="mx-auto w-full max-w-xl rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-8">
      {/* Stars + language */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1" aria-label="5 stars">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} size={24} className="fill-accent text-accent" />
          ))}
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Language">
          {LANGS.map((l) => (
            <button
              key={l.key}
              type="button"
              onClick={() => changeLang(l.key)}
              className={`rounded-md border px-3 py-1 text-xs transition-colors ${
                lang === l.key
                  ? "border-accent bg-accent text-primary font-semibold"
                  : "border-border-light text-muted hover:border-accent/60 hover:text-neutral"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-5 text-sm leading-relaxed text-muted" lang={lang}>
        {t.sub}
      </p>

      {/* Ready messages */}
      <div className="mt-5 flex flex-col gap-2.5" lang={lang}>
        {t.s.map((text, i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              setMessage(text);
              setSelected(i);
              setCopied(false);
            }}
            className={`rounded-xl border px-4 py-3 text-left text-sm leading-relaxed transition-colors ${
              selected === i
                ? "border-accent bg-accent/10 text-neutral"
                : "border-border-light bg-surface-2 text-neutral/85 hover:border-accent/50"
            }`}
          >
            {text}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setMessage("");
            setSelected("custom");
            setCopied(false);
            textareaRef.current?.focus();
          }}
          className={`flex items-center gap-2 rounded-xl border border-dashed px-4 py-3 text-left text-sm transition-colors ${
            selected === "custom"
              ? "border-accent text-accent"
              : "border-border-light text-muted hover:border-accent/50 hover:text-neutral"
          }`}
        >
          <PencilLine size={15} /> {t.custom}
        </button>
      </div>

      <textarea
        ref={textareaRef}
        value={message}
        onChange={(e) => {
          setMessage(e.target.value);
          setCopied(false);
        }}
        placeholder={t.ph}
        lang={lang}
        rows={4}
        className="mt-5 w-full resize-y rounded-xl border border-border-light bg-primary px-4 py-3 text-[15px] text-neutral placeholder:text-muted-2 focus:border-accent focus:outline-none"
      />

      <button
        type="button"
        onClick={handleGo}
        className="btn-gold mt-5 flex w-full items-center justify-center gap-2"
      >
        {copied ? <Check size={18} /> : <Copy size={18} />}
        {copied ? t.copied : t.go}
      </button>

      <p className="mt-3 text-center text-xs text-muted" lang={lang}>
        {t.note}
      </p>
    </div>
  );
}
