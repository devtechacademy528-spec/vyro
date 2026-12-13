import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BookOpen, CheckCircle2, KeyRound, Loader2, LogOut, Play, Settings2, Youtube } from "lucide-react";
import RingGrid from "../components/RingGrid.jsx";
import ChangePasswordModal from "../components/ChangePasswordModal.jsx";
import SetupModal from "../components/SetupModal.jsx";
import { LangToggle, useLang } from "../lib/i18n.jsx";
import { api } from "../lib/api.js";

const AUTO_VOICE = { v: "Auto", en: "Auto (best for your language)", ar: "تلقائي (الأنسب للغتك)" };
const VOICES_BY_LANG = {
  en: [AUTO_VOICE, { v: "Guy", en: "Guy (male)", ar: "Guy (رجل)" }, { v: "Christopher", en: "Christopher (male)", ar: "Christopher (رجل)" }, { v: "Aria", en: "Aria (female)", ar: "Aria (سيدة)" }, { v: "Ana", en: "Ana (child-like)", ar: "Ana (صوت طفولي)" }],
  ar: [AUTO_VOICE, { v: "Shakir", en: "Shakir (Egyptian, male)", ar: "شاكر (مصري)" }, { v: "Salma", en: "Salma (Egyptian, female)", ar: "سلمى (مصرية)" }, { v: "Hamed", en: "Hamed (Saudi, male)", ar: "حامد (سعودي)" }, { v: "Zariyah", en: "Zariyah (Saudi, female)", ar: "زارية (سعودية)" }],
};
const DURATIONS = ["8", "9", "10"];
const STAGE_PCT = { script: 12, media: 42, render: 72, upload: 92 };

function Seg({ options, value, onChange, label }) {
  const { lang } = useLang();
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const v = typeof o === "string" ? o : o.v;
        const text = typeof o === "string" ? o : lang === "ar" ? o.ar : o.en;
        const on = value === v;
        return (
          <button key={v} type="button" aria-pressed={on} onClick={() => onChange(v)}
            className={`rounded-lg border px-3.5 py-2 text-sm transition-colors ${on ? "border-crimson bg-crimson/15 text-white" : "border-slate-400/25 text-silver-dim hover:border-slate-300/50 hover:text-silver"}`}>
            {text}
          </button>
        );
      })}
    </div>
  );
}

export default function Dashboard({ user, onLogout }) {
  const { t, lang } = useLang();
  const [cfg, setCfg] = useState(null);
  const [status, setStatus] = useState({ runs: [], videos: [] });
  const [statusErr, setStatusErr] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [topic, setTopic] = useState("");
  const [voice, setVoice] = useState("Auto");
  const [duration, setDuration] = useState("9");
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [toast, setToast] = useState(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [fastUntil, setFastUntil] = useState(0);

  const say = (ok, text) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 6000);
  };

  const loadCfg = useCallback(() => api("/config").then(setCfg).catch(() => {}), []);
  const loadStatus = useCallback(async () => {
    try {
      setStatus(await api("/github/status"));
      setStatusErr("");
    } catch (e) {
      setStatusErr(e.message);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { loadCfg(); loadStatus(); }, [loadCfg, loadStatus]);

  // Back from Google sign-in: /?yt=ok or /?yt=error&reason=...
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    const yt = qs.get("yt");
    if (!yt) return;
    const reasons = {
      denied: t("You cancelled the YouTube permission screen.", "إنت لغيت شاشة صلاحيات يوتيوب."),
      no_channel: t("This Google account has no YouTube channel.", "حساب Google ده معندوش قناة يوتيوب."),
      no_refresh: t("Google did not return a long-lived access. Try again and accept all permissions.", "جوجل ما رجّعش إذن دائم. جرّب تاني ووافق على كل الصلاحيات."),
      state: t("The sign-in link expired. Try again.", "رابط تسجيل الدخول انتهى. جرّب تاني."),
    };
    if (yt === "ok") say(true, t("YouTube channel linked.", "تم ربط قناة يوتيوب."));
    else say(false, reasons[qs.get("reason")] || t("Could not link YouTube. Try again.", "معرفناش نربط يوتيوب. جرّب تاني."));
    setSetupOpen(true);
    window.history.replaceState({}, "", window.location.pathname);
    loadCfg();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const runningEntry = status.videos.find((v) => v.status === "running");
  const liveRun = status.runs.find((r) => r.status !== "completed");
  const active = !!(runningEntry || liveRun) || Date.now() < fastUntil;

  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) loadStatus(); }, active ? 8000 : 30000);
    return () => clearInterval(id);
  }, [active, loadStatus]);

  async function toggleAuto() {
    if (!cfg) return;
    setToggling(true);
    try {
      const r = await api("/github/toggle", { method: "POST", body: { enabled: !cfg.auto_enabled } });
      setCfg({ ...cfg, auto_enabled: r.auto_enabled });
      say(true, r.auto_enabled ? t("Auto mode is ON: 3 videos a day.", "الوضع التلقائي شغال: 3 فيديوهات في اليوم.") : t("Auto mode is OFF.", "الوضع التلقائي اتقفل."));
    } catch (e) {
      say(false, e.message);
    } finally {
      setToggling(false);
    }
  }

  async function generateNow() {
    setBusy(true);
    try {
      await api("/github/dispatch", { method: "POST", body: { topic, voice, duration } });
      say(true, t("Started. The run appears below in a few seconds.", "بدأ التشغيل. هتلاقيه تحت بعد ثواني."));
      setFastUntil(Date.now() + 90000);
      setTimeout(loadStatus, 4000);
    } catch (e) {
      say(false, e.message);
    } finally {
      setBusy(false);
    }
  }

  const fmt = (iso) => (iso ? new Date(iso).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" }) : "");

  const items = useMemo(() => {
    const out = status.videos.map((v) => {
      const published = v.status === "published";
      const failed = v.status === "failed";
      return {
        id: `v-${v.id}`,
        icon: published ? Youtube : failed ? AlertTriangle : Loader2,
        tone: published ? "crimson" : "silver",
        title: v.title || t("New video", "فيديو جديد"),
        subtitle: `${v.mode || ""} - ${v.minutes || ""} ${t("min", "دقيقة")} - ${fmt(v.started_at)}${failed && v.error ? ` - ${v.error}` : ""}`,
        badge: published ? t("Published", "اتنشر") : failed ? t("Failed", "فشل") : t("Working", "شغال"),
        badgeTone: published ? "ok" : failed ? "bad" : "",
        href: v.url || undefined,
      };
    });
    const known = new Set(status.videos.map((v) => String(v.id)));
    status.runs
      .filter((r) => r.status !== "completed" && !known.has(String(r.id)))
      .forEach((r) => out.unshift({
        id: `r-${r.id}`, icon: Loader2, tone: "silver", title: t("Run starting...", "التشغيل بيبدأ..."),
        subtitle: t("GitHub is preparing the machine.", "GitHub بيجهز الجهاز."), badge: t("Queued", "في الانتظار"), href: r.html_url,
      }));
    return out;
  }, [status, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsSetup = (!!cfg && !cfg.setup?.complete) || statusErr.toLowerCase().includes("not set");
  const pct = runningEntry ? STAGE_PCT[runningEntry.stage] || 8 : liveRun ? 5 : 0;
  const stageText = {
    script: t("Writing the script", "كتابة السكريبت"),
    media: t("Making voice and pictures", "عمل الصوت والصور"),
    render: t("Rendering the video", "تجميع الفيديو"),
    upload: t("Uploading to YouTube", "الرفع على يوتيوب"),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-4">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src="/mark.jpg" alt="VYRO" className="h-12 w-12 rounded-full object-cover" />
          <div>
            <p className="font-display text-lg metal leading-none">VYRO</p>
            <p dir="ltr" className="mt-1 text-xs text-silver-dim">{user.email}</p>
            {cfg?.yt?.title && <p className="mt-0.5 flex items-center gap-1 text-xs text-emerald-300"><Youtube size={12} /> {cfg.yt.title}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LangToggle />
          <a href="/guide-ar.pdf" target="_blank" rel="noreferrer" className="btn btn-ghost !px-3 !py-2 text-sm"><BookOpen size={16} /> {t("User guide", "دليل الاستخدام")}</a>
          <button className="btn btn-ghost !px-3 !py-2 text-sm" onClick={() => setSetupOpen(true)}><Settings2 size={16} /> {t("Setup", "الإعداد")}</button>
          <button className="btn btn-ghost !px-3 !py-2 text-sm" onClick={() => setPwOpen(true)}><KeyRound size={16} /> {t("Change password", "تغيير كلمة المرور")}</button>
          <button className="btn btn-ghost !px-3 !py-2 text-sm" onClick={onLogout}><LogOut size={16} /> {t("Log out", "خروج")}</button>
        </div>
      </header>

      <AnimatePresence>
        {toast && (
          <motion.div role="status" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className={`mb-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${toast.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-crimson/40 bg-crimson/10 text-red-200"}`}>
            {toast.ok ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <AlertTriangle size={18} className="mt-0.5 shrink-0" />} {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {needsSetup && (
        <div className="panel mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">{t("Finish the 2-minute setup to start: link YouTube, choose your niche and language, add your Gemini key and GitHub token.", "كمّل الإعداد (دقيقتين) عشان تبدأ: اربط يوتيوب، واختار النيتش واللغة، وحط مفتاح Gemini وتوكن GitHub.")}</p>
          <button className="btn btn-primary !py-2" onClick={() => setSetupOpen(true)}><Settings2 size={16} /> {t("Open setup", "افتح الإعداد")}</button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="space-y-5">
          <section className="panel p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm metal">{t("3 videos a day", "3 فيديوهات في اليوم")}</h2>
                <p className="mt-1 text-sm text-silver-dim">{t("One video every 8 hours, fully automatic.", "فيديو كل 8 ساعات، أوتوماتيك بالكامل.")}</p>
              </div>
              <button role="switch" aria-checked={!!cfg?.auto_enabled} disabled={!cfg || toggling} onClick={toggleAuto}
                aria-label={t("Master auto toggle", "تشغيل التلقائي")}
                className={`relative h-8 w-14 shrink-0 rounded-full border transition-colors disabled:opacity-50 ${cfg?.auto_enabled ? "border-crimson bg-crimson/80 shadow-glow" : "border-slate-400/40 bg-slate-700/40"}`}>
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${cfg?.auto_enabled ? "start-[1.65rem]" : "start-0.5"}`} />
              </button>
            </div>
          </section>

          <section className="panel space-y-4 p-5">
            <h2 className="font-display text-sm metal">{t("Make a video now", "اعمل فيديو دلوقتي")}</h2>
            <div>
              <label className="label" htmlFor="topic">{t("Topic idea (optional, inside your niche)", "فكرة الفيديو (اختياري، جوه النيتش بتاعك)")}</label>
              <input id="topic" className="field" maxLength={200} value={topic} onChange={(e) => setTopic(e.target.value)}
                placeholder={t("Leave empty and VYRO picks a strong idea", "سيبها فاضية وVYRO يختار فكرة قوية")} />
            </div>
            <div>
              <p className="label">{t("Narrator voice", "صوت الراوي")}</p>
              <Seg label="voice" options={VOICES_BY_LANG[cfg?.content_language || "en"]} value={voice} onChange={setVoice} />
            </div>
            <div>
              <p className="label">{t("Duration (minutes)", "المدة (بالدقايق)")}</p>
              <Seg label="duration" options={DURATIONS} value={duration} onChange={setDuration} />
            </div>
            <button className="btn btn-primary w-full" disabled={busy || needsSetup} onClick={generateNow}>
              {busy ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />} GENERATE &amp; PUBLISH NOW
            </button>
          </section>
        </div>

        <section className="panel p-4 sm:p-5">
          <h2 className="mb-3 font-display text-sm metal">{t("Your videos", "فيديوهاتك")}</h2>
          {pct > 0 && (
            <div className="mb-4 rounded-xl border border-slate-400/20 bg-black/30 p-3">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="flex items-center gap-2"><Loader2 size={15} className="animate-spin text-crimson" />{runningEntry ? stageText[runningEntry.stage] || t("Working", "شغال") : t("Starting up", "بيبدأ")}</span>
                <span className="text-silver-dim">{pct}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-700/50">
                <motion.div className="h-full rounded-full bg-crimson" animate={{ width: `${pct}%` }} transition={{ duration: 0.6 }} />
              </div>
              {runningEntry?.title && <p className="mt-2 truncate text-xs text-silver-dim">{runningEntry.title}</p>}
            </div>
          )}
          {!loaded ? (
            <div className="grid h-60 place-items-center text-silver-dim"><Loader2 className="animate-spin" /></div>
          ) : statusErr && !needsSetup ? (
            <p className="rounded-lg border border-crimson/40 bg-crimson/10 px-3 py-2 text-sm text-red-200">{statusErr}</p>
          ) : (
            <RingGrid items={items} empty={
              <div className="py-12 text-center">
                <Youtube className="mx-auto mb-3 text-crimson" size={36} />
                <p className="text-silver">{t("No videos yet.", "لسه مفيش فيديوهات.")}</p>
                <p className="mt-1 text-sm text-silver-dim">{t("Press Generate & Publish Now to make the first one.", "دوس Generate & Publish Now وابدأ بأول فيديو.")}</p>
              </div>
            } />
          )}
        </section>
      </div>

      <ChangePasswordModal open={pwOpen} onClose={() => setPwOpen(false)} />
      <SetupModal open={setupOpen} onClose={() => setSetupOpen(false)} onSaved={() => { loadCfg(); loadStatus(); }} />
    </div>
  );
}
