import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Banknote, Check, Copy, Eye, Inbox, KeyRound, Loader2, LogOut, MessageCircle, RefreshCw, Search, UserPlus, Users, X } from "lucide-react";
import Modal from "../components/Modal.jsx";
import ChangePasswordModal from "../components/ChangePasswordModal.jsx";
import { LangToggle, useLang } from "../lib/i18n.jsx";
import { api } from "../lib/api.js";

const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function genPassword(len = 10) {
  const bytes = new Uint32Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export default function OwnerView({ user, onLogout }) {
  const { t, lang } = useLang();
  const [data, setData] = useState(null);
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [modal, setModal] = useState(null); // { email, requestId? }
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [created, setCreated] = useState(null); // { email, password }
  const [copied, setCopied] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([api("/owner/subscribers"), api("/owner/requests")]);
      setData(s);
      setRequests(r.requests);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (user.role !== "owner") return;
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => clearInterval(id);
  }, [user.role, load]);

  const nf = useMemo(() => new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US"), [lang]);
  const rows = useMemo(() => (data?.subscribers || []).filter((s) => s.email.toLowerCase().includes(q.trim().toLowerCase())), [data, q]);
  const date = (iso) => new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { year: "numeric", month: "short", day: "numeric" });
  const dateTime = (iso) => new Date(iso).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" });

  const openModal = (preEmail = "", requestId = null) => {
    setModal({ requestId });
    setEmail(preEmail);
    setPassword(genPassword());
    setFormErr("");
    setCreated(null);
    setCopied(false);
  };
  const closeModal = () => setModal(null);

  async function create(e) {
    e.preventDefault();
    setFormErr("");
    setBusy(true);
    try {
      await api("/owner/subscribers", { method: "POST", body: { email, password } });
      setCreated({ email: email.trim().toLowerCase(), password });
      load();
    } catch (err) {
      setFormErr(err.message === "Email already registered" ? t("This email already has an account.", "الإيميل ده عنده حساب بالفعل.") : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function dismiss(id) {
    try {
      await api("/owner/requests/dismiss", { method: "POST", body: { id } });
      setRequests((rs) => rs.filter((r) => r.id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  const message = created
    ? `أهلاً بيك في VYRO.\nرابط الموقع: ${window.location.origin}\nالإيميل: ${created.email}\nالباسورد المؤقت: ${created.password}\nغيّر الباسورد بعد أول دخول من زرار «تغيير كلمة المرور».`
    : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setFormErr(t("Copy failed. Select the text and copy it manually.", "النسخ فشل. حدد النص وانسخه بإيدك."));
    }
  }

  if (user.role !== "owner") return null;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-4">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src="/mark.jpg" alt="VYRO" className="h-12 w-12 rounded-full object-cover" />
          <div>
            <p className="font-display text-lg metal leading-none">VYRO</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-silver-dim"><Eye size={12} /> {t("Owner dashboard", "لوحة المالك")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LangToggle />
          <button className="btn btn-ghost !px-3 !py-2 text-sm" onClick={() => setPwOpen(true)}><KeyRound size={16} /> {t("Change password", "تغيير كلمة المرور")}</button>
          <button className="btn btn-ghost !px-3 !py-2 text-sm" onClick={onLogout}><LogOut size={16} /> {t("Log out", "خروج")}</button>
        </div>
      </header>

      {error && <p role="alert" className="mb-4 rounded-lg border border-crimson/40 bg-crimson/10 px-3 py-2 text-sm text-red-200">{error}</p>}

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        {[
          { Icon: Users, label: t("Total subscribers", "إجمالي المشتركين"), value: data ? nf.format(data.total) : null },
          { Icon: Banknote, label: t("Total revenue", "إجمالي الإيرادات"), value: data ? `${nf.format(data.revenue)} EGP` : null, hint: t("Subscribers x 2,500 EGP", "المشتركين × 2,500 جنيه") },
        ].map(({ Icon, label, value, hint }, i) => (
          <motion.div key={label} className="panel p-5" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
            <div className="mb-2 flex items-center gap-2 text-sm text-silver-dim"><Icon size={16} className="text-crimson" /> {label}</div>
            <p className="font-display text-3xl metal">{value ?? <Loader2 className="animate-spin" />}</p>
            {hint && <p className="mt-1 text-xs text-silver-dim">{hint}</p>}
          </motion.div>
        ))}
      </div>

      <section className="panel mb-5 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-sm metal">
            <Inbox size={16} className="text-crimson" /> {t("New requests", "الطلبات الجديدة")}
            {requests?.length > 0 && <span className="rounded-full bg-crimson px-2 py-0.5 text-xs text-white">{requests.length}</span>}
          </h2>
          <div className="flex gap-2">
            <button className="btn btn-ghost !px-3 !py-2 text-sm" onClick={load} aria-label={t("Refresh", "تحديث")}><RefreshCw size={15} /></button>
            <button className="btn btn-primary !px-3 !py-2 text-sm" onClick={() => openModal()}><UserPlus size={16} /> {t("Add subscriber", "إضافة مشترك")}</button>
          </div>
        </div>
        {requests === null ? (
          <Loader2 className="animate-spin text-silver-dim" />
        ) : requests.length === 0 ? (
          <p className="py-4 text-center text-sm text-silver-dim">{t("No new requests. They appear here when someone taps Agree on the sign-up page.", "مفيش طلبات جديدة. بتظهر هنا لما حد يدوس موافق في صفحة الاشتراك.")}</p>
        ) : (
          <ul className="space-y-2">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-400/20 bg-black/30 p-3">
                <div className="min-w-0">
                  <p dir="ltr" className="truncate text-sm text-start">{r.email}</p>
                  <p className="text-xs text-silver-dim">{dateTime(r.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <button className="btn btn-primary !px-3 !py-2 text-sm" onClick={() => openModal(r.email, r.id)}><UserPlus size={15} /> {t("Create account", "إنشاء حساب")}</button>
                  <button className="btn btn-ghost !px-3 !py-2 text-sm" onClick={() => dismiss(r.id)} aria-label={t("Dismiss", "تجاهل")}><X size={15} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-sm metal">{t("Subscribers", "المشتركين")}</h2>
          <div className="relative w-full sm:w-64">
            <Search size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-silver-dim" />
            <input className="field !ps-9 !py-2 text-sm" dir="ltr" placeholder={t("Search email", "ابحث بالإيميل")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="border-b border-slate-400/20 text-silver-dim">
                <th className="py-2 pe-3 text-start font-medium">{t("Email", "الإيميل")}</th>
                <th className="py-2 text-start font-medium">{t("Joined", "تاريخ الانضمام")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-slate-400/10">
                  <td dir="ltr" className="py-2.5 pe-3 text-start">{s.email}</td>
                  <td className="py-2.5">{date(s.created_at)}</td>
                </tr>
              ))}
              {data && rows.length === 0 && (
                <tr><td colSpan={2} className="py-8 text-center text-silver-dim">{q ? t("No match.", "مفيش نتيجة.") : t("No subscribers yet.", "لسه مفيش مشتركين.")}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={!!modal} onClose={closeModal} title={created ? t("Account created", "الحساب اتعمل") : t("Create subscriber account", "إنشاء حساب مشترك")}>
        {created ? (
          <div className="space-y-4">
            <p className="text-sm text-emerald-200">{t("Send this message to the client:", "ابعت الرسالة دي للعميل:")}</p>
            <pre dir="rtl" className="whitespace-pre-wrap break-words rounded-lg border border-slate-400/20 bg-black/40 p-3 text-sm">{message}</pre>
            {formErr && <p role="alert" className="text-sm text-red-300">{formErr}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <button className="btn btn-primary" onClick={copy}>{copied ? <Check size={18} /> : <Copy size={18} />} {copied ? t("Copied", "اتنسخ") : t("Copy message", "انسخ الرسالة")}</button>
              <a className="btn btn-ghost" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(message)}`}><MessageCircle size={18} /> WhatsApp</a>
            </div>
            <p className="text-xs text-silver-dim">{t("The password is shown only now. The client should change it after the first login.", "الباسورد بيظهر دلوقتي بس. العميل يغيّره بعد أول دخول.")}</p>
          </div>
        ) : (
          <form onSubmit={create} className="space-y-4">
            <div>
              <label className="label" htmlFor="o-email">{t("Client email", "إيميل العميل")}</label>
              <input id="o-email" type="email" dir="ltr" className="field" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="client@example.com" />
            </div>
            <div>
              <label className="label" htmlFor="o-pw">{t("Temporary password (8+ characters)", "باسورد مؤقت (8 حروف أو أكتر)")}</label>
              <div className="flex gap-2">
                <input id="o-pw" dir="ltr" className="field" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="btn btn-ghost !px-3" onClick={() => setPassword(genPassword())} aria-label={t("Generate", "توليد")}><RefreshCw size={16} /></button>
              </div>
            </div>
            {formErr && <p role="alert" className="rounded-lg border border-crimson/40 bg-crimson/10 px-3 py-2 text-sm text-red-300">{formErr}</p>}
            <button className="btn btn-primary w-full" disabled={busy || !email || password.length < 8}>
              {busy ? <Loader2 size={18} className="animate-spin" /> : <UserPlus size={18} />} {t("Create account", "إنشاء الحساب")}
            </button>
          </form>
        )}
      </Modal>
      <ChangePasswordModal open={pwOpen} onClose={() => setPwOpen(false)} />
    </div>
  );
}
