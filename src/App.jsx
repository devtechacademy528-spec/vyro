import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Particles from "./components/Particles.jsx";
import Login from "./pages/Login.jsx";
import SignUpFunnel from "./pages/SignUpFunnel.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import OwnerView from "./pages/OwnerView.jsx";
import { LangProvider } from "./lib/i18n.jsx";
import { api, getToken, setToken } from "./lib/api.js";

function Shell() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState("login"); // login | signup (guests only)
  const [booting, setBooting] = useState(!!getToken());

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setView("login");
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api("/me")
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    window.addEventListener("vyro:unauth", logout);
    return () => window.removeEventListener("vyro:unauth", logout);
  }, [logout]);

  let key, page;
  if (booting) {
    key = "boot";
    page = (
      <div className="grid min-h-screen place-items-center">
        <motion.img src="/mark.jpg" alt="" className="h-24 w-24 rounded-full" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.6 }} />
      </div>
    );
  } else if (user) {
    key = user.role === "owner" ? "owner" : "dash";
    page = user.role === "owner" ? <OwnerView user={user} onLogout={logout} /> : <Dashboard user={user} onLogout={logout} />;
  } else if (view === "signup") {
    key = "signup";
    page = <SignUpFunnel goLogin={() => setView("login")} />;
  } else {
    key = "login";
    page = <Login onLogin={setUser} goSignup={() => setView("signup")} />;
  }

  return (
    <>
      <Particles />
      <AnimatePresence mode="wait">
        <motion.div key={key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {page}
        </motion.div>
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <LangProvider>
      <Shell />
    </LangProvider>
  );
}
