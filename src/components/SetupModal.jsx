import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Circle, ExternalLink, Loader2, Rocket, Youtube } from "lucide-react";
import Modal from "./Modal.jsx";
import { useLang } from "../lib/i18n.jsx";
import { api } from "../lib/api.js";

const GEMINI_URL = "https://aistudio.google.com/apikey";
const GITHUB_TOKEN_URL = "https://github.com/settings/tokens/new?scopes=repo,workflow&description=VYRO";
const EXAMPLES = ["قصص رعب وغموض", "حقائق تاريخية", "ملخصات كتب", "تقنية وذكاء اصطناعي", "تطوير الذات", "Business & money", "True crime stories"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function Card({ n, done, title, children }) {
  return (
    <section className="rounded-xl border border-slate-400/20 bg-black/30 p-4">
      <div className="mb-3 flex items-center gap-3">
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${done ? "bg-emerald-500/20 text-emerald-300" : "bg-crimson/20 text-red-300"}`}>
          {done ? <CheckCircle2 size={16} /> : n}
        </span>
        <h3 className="font-display text-sm metal">{title}</h3>
      </div>
      {children}
    </section>
  );
}

export default function SetupModal({ open, onClose, onSaved }) {
  const { t } = useLang();
  const [cfg, setCfg] = useState(null);
  const [gemini, setGemini] = useState("");
  const [ghToken, setGhToken] = useState("");
  const [niche, setNiche] = useState("");
  const [lang, setLang] = useState("en");
  const [busy, setBusy] = useState(false);
  const [ytBusy, setYtBusy] = useState(false);
  const [steps, setSteps] = useState([]);
  const [msg, setMsg] = useState(null); // { ok, text }

  const loadCfg = useCallback(() => api("/config").then((c) => { setCfg(c); setNiche((n) => n || c.niche || ""); setLang(c.content_language || "en"); }).catch((e) => setMsg({ ok: false, text: e.message })), []);

  useEffect(() => {
    if (!open) return;
    setMsg(null);
    setSteps([]);
    setGemini("");
    setGhToken("");
    setNiche("");
    loadCfg();
  }, [open, loadCfg]);

  async function connectYoutube() {
    setYtBusy(true);
    setMsg(null);
    try {
      const { url } = await api("/youtube/auth-url");
      window.location.href = url; // Google sign-in, then back to the dashboard
    } catch (e) {
      setMsg({ ok: false, text: e.message });
      setYtBusy(false);
    }
  }

  async function saveAndSetup() {
    setBusy(true);
    setMsg(null);
    setSteps([]);
    try {
      await api("/config", { method: "PUT", body: { gemini_api_key: gemini, github_token: ghToken, niche, content_language: lang } });
      setGemini("");
      setGhToken("");
      let r = null;
      for (let i = 0; i < 5; i++) {
        r = await api("/github/setup", { method: "POST" });
        setSteps(r.steps || []);
        if (!r.pending) break;
        await sleep(3000);
      }
      if (r.pending) {
        setMsg({ ok: false, text: t("GitHub is still copying the template. Press the button again in a minute.", "GitHub لسه بينسخ القالب. دوس الزرار تاني بعد دقيقة.") });
      } else if (!r.ok) {
        const bad = (r.steps || []).find((s) => !s.ok);
        setMsg({ ok: false, text: `${t("A step failed:", "في خطوة فشلت:")} ${bad?.note || bad?.id || ""}` });
      } else if (r.missing?.length) {
        const names = { GEMINI_API_KEY: "Gemini", YOUTUBE: "YouTube", CHANNEL_NICHE: t("niche", "النيتش") };
        setMsg({ ok: false, text: t("Repository is ready. Still missing: ", "الريبو جاهز. لسه ناقص: ") + r.missing.map((m) => names[m] || m).join(", ") });
      } else {
        setMsg({ ok: true, text: t("All set. You can generate your first video now.", "كله جاهز. تقدر تعمل أول فيديو دلوقتي.") });
      }
      await loadCfg();
      onSaved?.();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const has = cfg?.has || {};
  const canRun = !busy && niche.trim().length >= 3 && (gemini.trim() || has.gemini_api_key) && (ghToken.trim() || has.github_token);
  const label = {
    repo: t("Create your private repository (vyro-channel)", "إنشاء مستودعك الخاص (vyro-channel)"),
    permissions: t("Enable GitHub Actions permissions", "تفعيل صلاحيات GitHub Actions"),
    secrets: t("Send the keys (encrypted) to the repository", "إرسال المفاتيح (مشفّرة) للمستودع"),
    variable: t("Set the auto-run switch", "ضبط سويتش التشغيل التلقائي"),
  };

  return (
    <Modal open={open} onClose={onClose} wide title={t("Set up your account (2 minutes)", "إعداد حسابك (دقيقتين)")}>
      <div className="space-y-4">
        <Card n={1} done={!!cfg?.yt} title={t("Connect your YouTube channel", "ربط قناة يوتيوب")}>
          {cfg?.yt ? (
            <div className="flex items-center gap-3">
              {cfg.yt.thumb && <img src={cfg.yt.thumb} alt="" className="h-10 w-10 rounded-full object-cover" referrerPolicy="no-referrer" />}
              <p className="text-sm text-emerald-200">{t("Channel linked:", "تم ربط قناة:")} <b>{cfg.yt.title}</b></p>
              <button className="btn btn-ghost !ms-auto !px-3 !py-1.5 text-xs" onClick={connectYoutube} disabled={ytBusy}>{t("Change", "تغيير")}</button>
            </div>
          ) : (
            <>
              <p className="mb-3 text-sm text-silver-dim">{t("Sign in with Google and allow VYRO to upload videos to your channel.", "سجّل دخول بحساب Google وسمح لـ VYRO ترفع فيديوهات على قناتك.")}</p>
              <button className="btn btn-primary w-full" onClick={connectYoutube} disabled={ytBusy || cfg?.oauth_ready === false}>
                {ytBusy ? <Loader2 size={18} className="animate-spin" /> : <Youtube size={18} />} {t("Connect YouTube", "ربط قناة يوتيوب")}
              </button>
              {cfg?.oauth_ready === false && <p className="mt-2 text-xs text-red-300">{t("YouTube linking is not configured on the server yet.", "ربط يوتيوب لسه مش متظبط على السيرفر.")}</p>}
            </>
          )}
        </Card>

        <Card n={2} done={!!cfg?.niche} title={t("Channel niche and language", "نيتش القناة ولغة المحتوى")}>
          <textarea className="field" rows={3} maxLength={400} value={niche} onChange={(e) => setNiche(e.target.value)}
            placeholder={t("What is your channel about? e.g. mystery and horror stories, book summaries, AI news, history facts...", "القناة بتاعتك عن إيه؟ مثلاً: قصص رعب وغموض، ملخصات كتب، أخبار الذكاء الاصطناعي، حقائق تاريخية...")} />
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button type="button" key={ex} onClick={() => setNiche(ex)} className="rounded-full border border-slate-400/25 px-3 py-1 text-xs text-silver-dim hover:border-slate-300/50 hover:text-silver">{ex}</button>
            ))}
          </div>
          <p className="label mt-3">{t("Content language", "لغة المحتوى")}</p>
          <div role="group" className="flex gap-2">
            {[["ar", "العربية (Arabic)"], ["en", "English"]].map(([v, text]) => (
              <button type="button" key={v} aria-pressed={lang === v} onClick={() => setLang(v)}
                className={`rounded-lg border px-4 py-2 text-sm ${lang === v ? "border-crimson bg-crimson/15 text-white" : "border-slate-400/25 text-silver-dim hover:text-silver"}`}>{text}</button>
            ))}
          </div>
        </Card>

        <Card n={3} done={!!has.gemini_api_key} title={t("Gemini API key", "مفتاح Gemini")}>
          <input type="password" dir="ltr" autoComplete="off" spellCheck={false} className="field" value={gemini} onChange={(e) => setGemini(e.target.value)}
            placeholder={has.gemini_api_key ? `${t("Saved", "محفوظ")} ${cfg.hint.gemini_api_key}` : "AIza..."} />
          <a href={GEMINI_URL} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-crimson hover:underline">
            <ExternalLink size={12} /> {t("Get a free key in 10 seconds (Google AI Studio)", "هات مفتاح مجاني في 10 ثواني (Google AI Studio)")}
          </a>
        </Card>

        <Card n={4} done={!!has.github_token && !!cfg?.github_repo} title={t("GitHub token", "توكن GitHub")}>
          <input type="password" dir="ltr" autoComplete="off" spellCheck={false} className="field" value={ghToken} onChange={(e) => setGhToken(e.target.value)}
            placeholder={has.github_token ? `${t("Saved", "محفوظ")} ${cfg.hint.github_token}` : "ghp_..."} />
          <a href={GITHUB_TOKEN_URL} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-crimson hover:underline">
            <ExternalLink size={12} /> {t("Create the token (permissions are pre-selected)", "اعمل التوكن (الصلاحيات متحددة جاهزة)")}
          </a>
          <p className="mt-1 text-xs text-silver-dim">{t("On that page press Generate token at the bottom and copy it.", "في الصفحة دي دوس Generate token في الآخر وانسخ التوكن.")}</p>
          {cfg?.github_repo && <p dir="ltr" className="mt-2 text-xs text-emerald-300">{cfg.github_repo}</p>}
        </Card>

        {steps.length > 0 && (
          <ul className="space-y-1.5 rounded-xl border border-slate-400/20 bg-black/30 p-3 text-sm">
            {steps.map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                {s.ok ? <CheckCircle2 size={16} className="text-emerald-400" /> : <AlertTriangle size={16} className="text-crimson" />}
                <span>{label[s.id] || s.id}</span>
              </li>
            ))}
            {busy && <li className="flex items-center gap-2 text-silver-dim"><Circle size={16} className="animate-pulse" /> {t("Working...", "جاري الشغل...")}</li>}
          </ul>
        )}

        {msg && (
          <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-crimson/40 bg-crimson/10 text-red-300"}`}>{msg.text}</p>
        )}

        <button className="btn btn-primary w-full" disabled={!canRun} onClick={saveAndSetup}>
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Rocket size={18} />} {t("Save and set up automatically", "حفظ وإعداد الحساب تلقائيًا")}
        </button>
      </div>
    </Modal>
  );
}
