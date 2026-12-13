import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, MessageCircle, PlayCircle, ShieldAlert, Wallet, X } from "lucide-react";
import { LangToggle, useLang } from "../lib/i18n.jsx";
import { api } from "../lib/api.js";

// Paste a YouTube link (watch, youtu.be or embed) or a direct .mp4 URL to show the live demo.
const DEMO_URL = "";
const WHATSAPP = "201154939016";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function Demo({ url }) {
  const { t } = useLang();
  const yt = url.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/);
  if (yt) {
    return <iframe title="VYRO demo" className="aspect-video w-full rounded-xl" loading="lazy" allowFullScreen
      src={`https://www.youtube-nocookie.com/embed/${yt[1]}`} />;
  }
  if (/\.mp4(\?|$)/i.test(url)) {
    return <video className="aspect-video w-full rounded-xl bg-black" controls playsInline preload="metadata" src={url} />;
  }
  return (
    <div className="relative grid aspect-video w-full place-items-center overflow-hidden rounded-xl border border-slate-400/20 bg-black/60">
      <div className="absolute inset-0 opacity-60" style={{ background: "radial-gradient(circle at 50% 50%, rgba(239,35,60,.25), transparent 60%)" }} />
      <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 2.4 }} className="relative text-center">
        <PlayCircle size={56} className="mx-auto text-crimson" />
        <p className="mt-2 text-sm text-silver-dim">{t("Live demo video coming soon", "فيديو الديمو هيتحط هنا قريب")}</p>
      </motion.div>
    </div>
  );
}

export default function SignUpFunnel({ goLogin }) {
  const { t, isAr } = useLang();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const Back = isAr ? ArrowRight : ArrowLeft;

  function agree() {
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) { setError(t("Enter a valid email address first.", "اكتب إيميل صحيح الأول.")); return; }
    setError("");
    // Save the request so it shows up in the owner dashboard (fire-and-forget; WhatsApp must open right away).
    api("/request-access", { method: "POST", body: { email: e }, keepalive: true }).catch(() => {});
    const msg =
      `السلام عليكم، أنا عايز أشترك في VYRO (ترخيص 2,500 جنيه مصري).\n` +
      `الإيميل اللي هسجل بيه: ${e}\n` +
      `ممكن تبعتلي بيانات الدفع بالمحفظة الإلكترونية (فودافون كاش / إنستا باي / اتصالات كاش) عشان أفعّل حسابي؟\n` +
      `وأنا موافق على سياسة عدم الاسترجاع بعد الدفع وتفعيل الحساب.`;
    const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;
    const w = window.open(url, "_blank", "noopener");
    if (!w) window.location.href = url;
    setSent(true);
  }

  const perks = [
    t("Full VYRO system license", "ترخيص نظام VYRO كامل"),
    t("1 year of free updates and technical support", "سنة تحديثات ودعم فني مجانًا"),
    t("Runs on your own free-tier accounts: Gemini, GitHub, YouTube", "بيشتغل على حساباتك المجانية: Gemini وGitHub ويوتيوب"),
    t("3 videos a day, 8 to 10 minutes each", "3 فيديوهات يوميًا، كل واحد من 8 لـ 10 دقايق"),
  ];

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 pt-4">
      <header className="mb-6 flex items-center justify-between gap-3">
        <button className="btn btn-ghost !py-2 !px-3 text-sm" onClick={goLogin}><Back size={16} /> {t("Back to log in", "رجوع لتسجيل الدخول")}</button>
        <LangToggle />
      </header>

      <div className="mb-6 flex items-center gap-3">
        <img src="/mark.jpg" alt="VYRO" className="h-14 w-14 rounded-full object-cover" />
        <h1 className="font-display text-2xl metal sm:text-3xl">{t("Get your VYRO license", "اشترك في VYRO")}</h1>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-4 sm:p-5">
          <h2 className="mb-3 font-display text-sm metal">{t("See it run", "شوف النظام وهو شغال")}</h2>
          <Demo url={DEMO_URL} />
          <p className="mt-3 text-sm text-silver-dim">
            {t("VYRO writes, voices, renders and publishes a full video to YouTube with no manual work.", "VYRO بيكتب ويسجّل ويجمّع وينشر فيديو كامل على يوتيوب من غير أي شغل يدوي.")}
          </p>
        </section>

        <section className="panel p-5">
          <p className="font-display text-4xl metal">2,500 <span className="text-lg">EGP</span></p>
          <p className="mb-4 text-sm text-silver-dim">{t("One-time payment. No monthly fees.", "دفعة واحدة. مفيش اشتراك شهري.")}</p>
          <ul className="mb-5 space-y-2 text-sm">
            {perks.map((p) => (
              <li key={p} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-crimson" /> {p}</li>
            ))}
          </ul>
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-slate-400/20 bg-black/30 p-3 text-sm">
            <Wallet size={18} className="mt-0.5 shrink-0 text-silver-dim" />
            <p>{t("Payment by Egyptian e-wallet: Vodafone Cash, InstaPay or Etisalat Cash.", "الدفع بالمحافظ الإلكترونية: فودافون كاش، إنستا باي أو اتصالات كاش.")}</p>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-crimson/50 bg-crimson/10 p-3 text-sm">
            <ShieldAlert size={18} className="mt-0.5 shrink-0 text-crimson" />
            <div>
              <p className="font-semibold text-red-200">{t("Strict refund policy", "سياسة الاسترجاع")}</p>
              <p>{t("No refunds or returns are available once payment is completed and account access is issued.", "No refunds or returns once payment is completed and account access is issued.")}</p>
              <p dir="rtl" className="mt-1">لا يوجد استرجاع أو استرداد للأموال بعد إتمام الدفع وتفعيل الحساب</p>
            </div>
          </div>
        </section>
      </div>

      <section className="panel mx-auto mt-5 max-w-2xl p-5 sm:p-6">
        <h2 className="mb-1 font-display text-sm metal">{t("Register your email", "سجّل إيميلك")}</h2>
        <p className="mb-4 text-sm text-silver-dim">{t("This is the email your VYRO account will use.", "ده الإيميل اللي هيتفتح بيه حسابك في VYRO.")}</p>
        <label className="label" htmlFor="su-email">{t("Email address", "عنوان الإيميل")}</label>
        <input id="su-email" type="email" dir="ltr" autoComplete="email" className="field" placeholder="you@example.com"
          value={email} onChange={(e) => { setEmail(e.target.value); setError(""); setSent(false); }} />
        {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button className="btn btn-primary" onClick={agree}><MessageCircle size={18} /> {t("Agree & Continue", "موافق")} <span className="opacity-80">/ موافق</span></button>
          <button className="btn btn-ghost" onClick={goLogin}><X size={18} /> {t("Decline", "رفض")} <span className="opacity-80">/ رفض</span></button>
        </div>
        <p className="mt-3 text-xs text-silver-dim">
          {t("Agree opens WhatsApp with your email filled in, so we can send the e-wallet payment details.", "زرار موافق بيفتح واتساب والإيميل مكتوب في الرسالة، وهنبعتلك بيانات الدفع.")}
        </p>
        {sent && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {t("WhatsApp should be open now. Send the message and wait for the payment details.", "الواتساب المفروض اتفتح. ابعت الرسالة واستنى بيانات الدفع.")}
          </motion.p>
        )}
      </section>
    </main>
  );
}
