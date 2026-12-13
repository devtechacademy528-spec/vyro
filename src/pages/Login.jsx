import { useState } from "react";
import { motion } from "framer-motion";
import { Clapperboard, Film, Eye, EyeOff, FileText, LogIn, Mic, UploadCloud } from "lucide-react";
import RingGrid from "../components/RingGrid.jsx";
import { LangToggle, useLang } from "../lib/i18n.jsx";
import { api, setToken } from "../lib/api.js";

export default function Login({ onLogin, goSignup }) {
  const { t } = useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const steps = [
    { id: "script", stepNo: "1/5", icon: FileText, tone: "silver", title: t("Write the script", "كتابة السكريبت"),
      subtitle: t("Gemini writes a hook-first script in your niche, in Arabic or English.", "Gemini بيكتب سكريبت بيبدأ بـ Hook قوي في نيتشك، بالعربي أو الإنجليزي.") },
    { id: "voice", stepNo: "2/5", icon: Mic, tone: "crimson", title: t("Record the voice", "تسجيل الصوت"),
      subtitle: t("A professional AI voice narrates every scene, with word-by-word captions.", "صوت احترافي بيقرأ كل مشهد، والترجمة بتتلوّن كلمة بكلمة.") },
    { id: "visuals", stepNo: "3/5", icon: Clapperboard, tone: "silver", title: t("Create the visuals", "تجهيز الصور"),
      subtitle: t("A picture for each scene, styled to fit your niche.", "صورة لكل مشهد بستايل يناسب النيتش بتاعك.") },
    { id: "render", stepNo: "4/5", icon: Film, tone: "crimson", title: t("Render the video", "تجميع الفيديو"),
      subtitle: t("FFmpeg adds camera moves, transitions, captions and music, then exports 1080p.", "FFmpeg بيضيف حركة كاميرا وانتقالات وترجمة وموسيقى وبيطلّع الفيديو 1080p.") },
    { id: "publish", stepNo: "5/5", icon: UploadCloud, tone: "silver", title: t("Publish to YouTube", "النشر على يوتيوب"),
      subtitle: t("Title, SEO description and thumbnail are uploaded automatically.", "العنوان والوصف والصورة المصغرة بيترفعوا لوحدهم.") },
  ];

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { token, user } = await api("/login", { method: "POST", body: { email, password } });
      setToken(token);
      onLogin(user);
    } catch (err) {
      setError(err.message === "Invalid email or password" ? t("Wrong email or password.", "الإيميل أو الباسورد غلط.") : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-7xl items-center gap-8 px-4 py-6 lg:grid-cols-[1.2fr_0.8fr] lg:gap-12">
      <section className="order-2 lg:order-1">
        <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          className="mb-2 text-center font-display text-2xl leading-tight metal sm:text-4xl lg:text-start">
          {t("Three videos a day for any niche. Zero editing.", "تلات فيديوهات في اليوم لأي نيتش. من غير مونتاج.")}
        </motion.h1>
        <p className="mb-5 text-center text-silver-dim lg:text-start">
          {t("Drag the ring to see how VYRO turns an idea into a published video.", "اسحب الحلقة وشوف VYRO بتحوّل الفكرة لفيديو منشور إزاي.")}
        </p>
        <RingGrid items={steps} />
      </section>

      <section className="order-1 lg:order-2">
        <div className="mb-3 flex justify-end"><LangToggle /></div>
        <div className="panel mx-auto w-full max-w-md p-6 sm:p-8">
          <div className="relative mx-auto mb-4 h-36 w-36">
            <img src="/mark.jpg" alt="VYRO" className="h-full w-full object-cover"
              style={{ WebkitMaskImage: "radial-gradient(circle, #000 52%, transparent 72%)", maskImage: "radial-gradient(circle, #000 52%, transparent 72%)" }} />
          </div>
          <h2 className="text-center font-display text-3xl metal">VYRO</h2>
          <p className="mb-6 text-center text-sm tracking-widest text-silver-dim">YOUTUBE AUTOMATION</p>

          <form onSubmit={submit} className="space-y-4" noValidate>
            <div>
              <label className="label" htmlFor="email">{t("Email", "الإيميل")}</label>
              <input id="email" type="email" dir="ltr" autoComplete="username" required className="field"
                value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div>
              <label className="label" htmlFor="pw">{t("Password", "الباسورد")}</label>
              <div className="relative">
                <input id="pw" type={show ? "text" : "password"} dir="ltr" autoComplete="current-password" required className="field !pe-11"
                  value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" onClick={() => setShow(!show)} aria-label={t("Show password", "إظهار الباسورد")}
                  className="absolute inset-y-0 end-0 grid w-11 place-items-center text-silver-dim hover:text-silver">
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="rounded-lg border border-crimson/40 bg-crimson/10 px-3 py-2 text-sm text-red-300">{error}</p>}
            <button className="btn btn-primary w-full" disabled={busy || !email || !password}>
              <LogIn size={18} /> {busy ? t("Signing in...", "جاري الدخول...") : t("Log in", "تسجيل الدخول")}
            </button>
          </form>

          <div className="my-5 h-px bg-slate-400/20" />
          <p className="mb-3 text-center text-sm text-silver-dim">{t("No account yet?", "لسه معندكش حساب؟")}</p>
          <button className="btn btn-ghost w-full" onClick={goSignup}>{t("Get your VYRO license", "اشترك واحصل على ترخيص VYRO")}</button>
        </div>
      </section>
    </main>
  );
}
