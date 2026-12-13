import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Languages } from "lucide-react";

const LangCtx = createContext({ lang: "en", t: (en) => en, toggle: () => {} });
export const useLang = () => useContext(LangCtx);

function initial() {
  try {
    const saved = localStorage.getItem("vyro_lang");
    if (saved === "ar" || saved === "en") return saved;
  } catch { /* ignore */ }
  return (navigator.language || "").toLowerCase().startsWith("ar") ? "ar" : "en";
}

export function LangProvider({ children }) {
  const [lang, setLang] = useState(initial);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem("vyro_lang", lang); } catch { /* ignore */ }
  }, [lang]);
  const value = useMemo(
    () => ({
      lang,
      isAr: lang === "ar",
      // t(english, arabic) - returns the string for the active language
      t: (en, ar) => (lang === "ar" && ar ? ar : en),
      toggle: () => setLang((l) => (l === "ar" ? "en" : "ar")),
    }),
    [lang]
  );
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export function LangToggle({ className = "" }) {
  const { lang, toggle } = useLang();
  return (
    <button onClick={toggle} className={`btn btn-ghost !py-2 !px-3 text-sm ${className}`} aria-label="Switch language">
      <Languages size={16} />
      {lang === "ar" ? "English" : "العربية"}
    </button>
  );
}
