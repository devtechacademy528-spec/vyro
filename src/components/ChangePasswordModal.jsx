import { useState } from "react";
import { KeyRound } from "lucide-react";
import Modal from "./Modal.jsx";
import { useLang } from "../lib/i18n.jsx";
import { api } from "../lib/api.js";

export default function ChangePasswordModal({ open, onClose }) {
  const { t } = useLang();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }

  const close = () => { setCur(""); setNext(""); setAgain(""); setMsg(null); onClose(); };

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    if (next.length < 8) return setMsg({ ok: false, text: t("New password must be at least 8 characters.", "الباسورد الجديد لازم يكون 8 حروف على الأقل.") });
    if (next !== again) return setMsg({ ok: false, text: t("The two new passwords don't match.", "الباسوردين الجداد مش زي بعض.") });
    setBusy(true);
    try {
      await api("/change-password", { method: "POST", body: { currentPassword: cur, newPassword: next } });
      setCur(""); setNext(""); setAgain("");
      setMsg({ ok: true, text: t("Password changed. Use it next time you log in.", "اتغيّر الباسورد. استخدمه في تسجيل الدخول الجاي.") });
    } catch (err) {
      setMsg({ ok: false, text: err.message === "Current password is incorrect" ? t("Current password is incorrect.", "الباسورد الحالي غلط.") : err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={close} title={t("Change password", "تغيير كلمة المرور")}>
      <form onSubmit={submit} className="space-y-4">
        {[
          [t("Current password", "كلمة المرور الحالية"), cur, setCur, "current-password"],
          [t("New password", "كلمة المرور الجديدة"), next, setNext, "new-password"],
          [t("Repeat new password", "أعد كتابة الجديدة"), again, setAgain, "new-password"],
        ].map(([label, val, set, ac]) => (
          <div key={label}>
            <label className="label">{label}</label>
            <input type="password" dir="ltr" className="field" autoComplete={ac} value={val} onChange={(e) => set(e.target.value)} required />
          </div>
        ))}
        {msg && (
          <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-crimson/40 bg-crimson/10 text-red-300"}`}>{msg.text}</p>
        )}
        <button className="btn btn-primary w-full" disabled={busy || !cur || !next || !again}>
          <KeyRound size={18} /> {busy ? t("Saving...", "جاري الحفظ...") : t("Save new password", "احفظ الباسورد الجديد")}
        </button>
      </form>
    </Modal>
  );
}
