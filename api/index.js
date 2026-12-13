// VYRO API - Vercel Serverless Function (/api/*)
// Neon Postgres + JWT + AES-256-GCM + GitHub REST.
// Env vars: DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY (64 hex chars = 32 bytes),
// GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (VYRO's YouTube OAuth app; they stay on Vercel), APP_URL, TEMPLATE_REPO (optional).
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import sodium from "libsodium-wrappers";
import crypto from "node:crypto";

// Built-in fallback values: used ONLY when the variable is missing in Vercel settings.
// SECURITY: these are real secrets. Keep this project private (never push it to a public repo).
// To harden later: add the three variables in Vercel -> Settings -> Environment Variables,
// then delete the FALLBACKS block below.
const FALLBACKS = {
  DATABASE_URL:
    "postgresql://neondb_owner:npg_qiJnMAfpu43a@ep-little-cell-awv5fieu-pooler.c-12.us-east-1.aws.neon.tech/neondb?channel_binding=require&sslmode=require",
  JWT_SECRET: "vyro_jwt_9f8a7d6c5b4e3f2a1d0c9b8a7e6f5d4c3b2a190817263544536271809f8e7d6c",
  ENCRYPTION_KEY: "4a8f2c9e7b1d6035a4e9c8f12b7d3e6091c5a8f4d2e7b0368c1a5f9e4d2b7c08",
};
const ENV = {
  DATABASE_URL: process.env.DATABASE_URL || FALLBACKS.DATABASE_URL,
  JWT_SECRET: process.env.JWT_SECRET || FALLBACKS.JWT_SECRET,
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || FALLBACKS.ENCRYPTION_KEY,
};

const sql = neon(ENV.DATABASE_URL);
const JWT_SECRET = ENV.JWT_SECRET;
const LICENSE_FEE = 2500;
const WORKFLOW_FILE = "vyro_auto.yml";

const VOICES = ["Auto", "Aria", "Ana", "Guy", "Christopher", "Shakir", "Salma", "Hamed", "Zariyah"];
const LANGS = ["ar", "en"];
const DURATIONS = ["8", "9", "10"];
const SECRET_FIELDS = ["gemini_api_key", "github_token"]; // the only keys a client types in
const REPO_NAME = "vyro-channel";
const TEMPLATE_REPO = process.env.TEMPLATE_REPO || "devtechacademy528-spec/vyro";
const YT_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
];
// Dummy hash so unknown emails cost the same time as wrong passwords.
const DUMMY_HASH = "$2a$10$CwTycUXWue0Thq9StjUM0uJ8.1KZ1x8o3QeG4t8sQ1v3o8z0r5s6e";

// ---------------------------------------------------------------- helpers
const json = (status, data) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(data),
});
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function encKey() {
  const k = ENV.ENCRYPTION_KEY;
  if (!/^[0-9a-fA-F]{64}$/.test(k)) throw new Error("ENCRYPTION_KEY must be 64 hex characters");
  return Buffer.from(k, "hex");
}
function encrypt(text) {
  if (!text) return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return `enc:${iv.toString("base64")}:${c.getAuthTag().toString("base64")}:${data.toString("base64")}`;
}
function decrypt(value) {
  if (!value) return "";
  if (!value.startsWith("enc:")) return value;
  const [, iv, tag, data] = value.split(":");
  const d = crypto.createDecipheriv("aes-256-gcm", encKey(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

function auth(event) {
  const h = event.headers.authorization || event.headers.Authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) throw new HttpError(401, "Unauthorized");
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    throw new HttpError(401, "Session expired");
  }
}
const body = (event) => {
  try {
    return event.body ? JSON.parse(event.body) : {};
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
};

async function getConfig(userId) {
  const rows = await sql`SELECT * FROM user_configs WHERE user_id = ${userId}`;
  return rows[0] || null;
}
async function gh(token, path, opts = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "vyro-app",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  return res;
}
async function ghContext(userId) {
  const cfg = await getConfig(userId);
  const token = cfg && decrypt(cfg.github_token);
  const repo = cfg && cfg.github_repo;
  if (!token || !repo) throw new HttpError(400, "GitHub token/repo not set. Open API & Channel Setup first.");
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new HttpError(400, "GitHub repo must look like owner/repo");
  return { token, repo, cfg };
}

// What the client's GitHub repo gets. NOTE: no Google client secret and no refresh token ever leave Vercel:
// the pipeline asks /api/youtube/token (authenticated with VYRO_API_KEY) for a short-lived access token.
const LEGACY_SECRETS = ["YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN"];

async function ensureBrokerKey(cfg) {
  const existing = cfg.broker_key_enc ? decrypt(cfg.broker_key_enc) : "";
  if (existing) return existing;
  const key = "vyro_" + crypto.randomBytes(32).toString("hex");
  const hash = crypto.createHash("sha256").update(key).digest("hex");
  await sql`UPDATE user_configs SET broker_key_enc = ${encrypt(key)}, broker_key_hash = ${hash}, updated_at = now() WHERE user_id = ${cfg.user_id}`;
  return key;
}

async function syncSecrets(token, repo, cfg, origin) {
  await sodium.ready;
  const kRes = await gh(token, `/repos/${repo}/actions/secrets/public-key`);
  if (!kRes.ok) throw new HttpError(502, `GitHub public key error (${kRes.status}). Check token permissions (repo + workflow).`);
  const { key, key_id } = await kRes.json();
  const pk = sodium.from_base64(key, sodium.base64_variants.ORIGINAL);
  const values = {
    GEMINI_API_KEY: decrypt(cfg.gemini_api_key),
    VYRO_API_URL: origin,
    VYRO_API_KEY: await ensureBrokerKey(cfg),
    CHANNEL_NICHE: cfg.niche || "",
    CONTENT_LANGUAGE: cfg.content_language || "en",
  };
  const synced = [];
  for (const [name, val] of Object.entries(values)) {
    if (!val) continue;
    const sealed = sodium.crypto_box_seal(sodium.from_string(val), pk);
    const enc = sodium.to_base64(sealed, sodium.base64_variants.ORIGINAL);
    const r = await gh(token, `/repos/${repo}/actions/secrets/${name}`, {
      method: "PUT",
      body: JSON.stringify({ encrypted_value: enc, key_id }),
    });
    if (!r.ok) throw new HttpError(502, `Failed to set secret ${name} (${r.status})`);
    synced.push(name);
  }
  for (const name of LEGACY_SECRETS) { // older setups stored Google credentials in the repo: remove them
    await gh(token, `/repos/${repo}/actions/secrets/${name}`, { method: "DELETE" }).catch(() => {});
  }
  const missing = [];
  if (!values.GEMINI_API_KEY) missing.push("GEMINI_API_KEY");
  if (!decrypt(cfg.yt_refresh_token)) missing.push("YOUTUBE");
  if (!cfg.niche) missing.push("CHANNEL_NICHE");
  return { synced, missing };
}

async function setRepoVariable(token, repo, name, value) {
  const upd = await gh(token, `/repos/${repo}/actions/variables/${name}`, {
    method: "PATCH",
    body: JSON.stringify({ name, value }),
  });
  if (upd.ok) return;
  if (upd.status !== 404) throw new HttpError(502, `GitHub variable error (${upd.status})`);
  const crt = await gh(token, `/repos/${repo}/actions/variables`, {
    method: "POST",
    body: JSON.stringify({ name, value }),
  });
  if (!crt.ok) throw new HttpError(502, `GitHub variable create error (${crt.status})`);
}


const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const redirect = (url) => ({ statusCode: 302, headers: { Location: url, "Cache-Control": "no-store" }, body: "" });
function appOrigin(event) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const h = event.headers || {};
  const host = h["x-forwarded-host"] || h.host;
  const proto = String(h["x-forwarded-proto"] || "https").split(",")[0];
  return `${proto}://${host}`;
}

async function workflowReady(token, repo, tries) {
  for (let i = 0; i < tries; i++) {
    const r = await gh(token, `/repos/${repo}/contents/.github/workflows/${WORKFLOW_FILE}`);
    if (r.ok) return true;
    if (i < tries - 1) await sleep(1500);
  }
  return false;
}

// One-click GitHub setup: repo from template -> Actions permissions -> secrets -> AUTO_ENABLED variable.
// Safe to call repeatedly (idempotent). Returns { pending: true } while GitHub is still copying the template.
async function provision(userId, origin) {
  const cfg = await getConfig(userId);
  const token = cfg ? decrypt(cfg.github_token) : "";
  if (!token) throw new HttpError(400, "Save your GitHub token first.");
  const me = await gh(token, "/user");
  if (!me.ok) throw new HttpError(400, "The GitHub token is invalid or expired. Create a new one and try again.");
  const login = (await me.json()).login;
  const repo = `${login}/${REPO_NAME}`;
  const steps = [];

  const found = await gh(token, `/repos/${repo}`);
  let created = false, ours = false;
  if (found.status === 404) {
    const g = await gh(token, `/repos/${TEMPLATE_REPO}/generate`, {
      method: "POST",
      body: JSON.stringify({ owner: login, name: REPO_NAME, private: true, description: "VYRO automated YouTube channel", include_all_branches: false }),
    });
    if (g.status !== 201)
      throw new HttpError(502, `Could not create the repository from the template (GitHub ${g.status}). The template must be public and the token needs the repo and workflow scopes.`);
    created = true;
  } else if (found.ok) {
    const info = await found.json();
    ours = String(info.template_repository?.full_name || "").toLowerCase() === TEMPLATE_REPO.toLowerCase();
  } else {
    throw new HttpError(502, `GitHub error while checking the repository (${found.status}).`);
  }

  if (!(await workflowReady(token, repo, created || ours ? 12 : 2))) {
    if (created || ours) return { ok: false, pending: true, repo, steps: [{ id: "repo", ok: true }] };
    throw new HttpError(409, `A repository named ${REPO_NAME} already exists in your account but is not a VYRO repository. Rename or delete it, then try again.`);
  }
  steps.push({ id: "repo", ok: true, note: created ? "created" : "exists" });

  await gh(token, `/repos/${repo}/actions/permissions`, { method: "PUT", body: JSON.stringify({ enabled: true, allowed_actions: "all" }) });
  const perm = await gh(token, `/repos/${repo}/actions/permissions/workflow`, {
    method: "PUT",
    body: JSON.stringify({ default_workflow_permissions: "write", can_approve_pull_request_reviews: true }),
  });
  steps.push({ id: "permissions", ok: perm.status === 204 || perm.ok, note: perm.ok ? "" : `GitHub ${perm.status}` });

  await sql`UPDATE user_configs SET github_repo = ${repo}, updated_at = now() WHERE user_id = ${userId}`;

  let synced = [], missing = [];
  try {
    const fresh = await getConfig(userId);
    ({ synced, missing } = await syncSecrets(token, repo, fresh, origin));
    steps.push({ id: "secrets", ok: true, note: missing.length ? `missing: ${missing.join(", ")}` : "" });
  } catch (e) {
    steps.push({ id: "secrets", ok: false, note: e.message });
  }
  try {
    await setRepoVariable(token, repo, "AUTO_ENABLED", cfg.auto_enabled ? "true" : "false");
    steps.push({ id: "variable", ok: true });
  } catch (e) {
    steps.push({ id: "variable", ok: false, note: e.message });
  }
  return { ok: steps.every((x) => x.ok), repo, steps, synced, missing };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requireOwner(event) {
  const u = auth(event);
  if (u.role !== "owner") throw new HttpError(403, "Forbidden");
  return u;
}

// ----------------------------------------------------------------- routes
const routes = {
  // POST /login
  async "POST /login"(event) {
    const { email, password } = body(event);
    if (!email || !password) throw new HttpError(400, "Email and password required");
    const rows = await sql`SELECT id, email, password_hash, role FROM users WHERE email = ${String(email).trim().toLowerCase()}`;
    const user = rows[0];
    const ok = await bcrypt.compare(String(password), user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, "Invalid email or password");
    const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
    return json(200, { token, user: { id: user.id, email: user.email, role: user.role } });
  },

  // GET /me
  async "GET /me"(event) {
    const u = auth(event);
    return json(200, { user: { id: u.sub, email: u.email, role: u.role } });
  },

  // POST /change-password
  async "POST /change-password"(event) {
    const u = auth(event);
    const { currentPassword, newPassword } = body(event);
    if (!newPassword || String(newPassword).length < 8) throw new HttpError(400, "New password must be at least 8 characters");
    const rows = await sql`SELECT password_hash FROM users WHERE id = ${u.sub}`;
    if (!rows[0] || !(await bcrypt.compare(String(currentPassword || ""), rows[0].password_hash)))
      throw new HttpError(401, "Current password is incorrect");
    const hash = await bcrypt.hash(String(newPassword), 10);
    await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${u.sub}`;
    return json(200, { ok: true });
  },

  // GET /youtube/auth-url -> Google consent URL (the app opens it; Google redirects to /youtube/callback)
  async "GET /youtube/auth-url"(event) {
    const u = auth(event);
    const cid = process.env.GOOGLE_CLIENT_ID;
    if (!cid || !process.env.GOOGLE_CLIENT_SECRET)
      throw new HttpError(500, "YouTube linking is not configured on the server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).");
    const state = jwt.sign({ sub: u.sub, p: "yt" }, JWT_SECRET, { expiresIn: "10m" });
    const params = new URLSearchParams({
      client_id: cid,
      redirect_uri: `${appOrigin(event)}/api/youtube/callback`,
      response_type: "code",
      scope: YT_SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent",
      state,
    });
    return json(200, { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
  },

  // GET /youtube/callback - Google redirects here with ?code=...&state=... (browser navigation, no auth header)
  async "GET /youtube/callback"(event) {
    const origin = appOrigin(event);
    const back = (q) => redirect(`${origin}/?${q}`);
    const { code, state, error } = event.query || {};
    let uid;
    try {
      const st = jwt.verify(String(state || ""), JWT_SECRET);
      if (st.p !== "yt") throw new Error("bad state");
      uid = st.sub;
    } catch {
      return back("yt=error&reason=state");
    }
    if (error || !code) return back("yt=error&reason=denied");
    try {
      const tr = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code: String(code),
          client_id: process.env.GOOGLE_CLIENT_ID || "",
          client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
          redirect_uri: `${origin}/api/youtube/callback`,
          grant_type: "authorization_code",
        }),
      });
      const t = await tr.json().catch(() => ({}));
      if (!tr.ok || !t.access_token) return back("yt=error&reason=exchange");
      if (!t.refresh_token) return back("yt=error&reason=no_refresh");
      const cr = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
        headers: { Authorization: `Bearer ${t.access_token}` },
      });
      const ch = cr.ok ? (await cr.json()).items?.[0] : null;
      if (!ch) return back("yt=error&reason=no_channel");
      await sql`
        INSERT INTO user_configs (user_id, yt_refresh_token, yt_channel_id, yt_channel_title, yt_channel_thumb, yt_connected_at)
        VALUES (${uid}, ${encrypt(t.refresh_token)}, ${ch.id}, ${ch.snippet?.title || ""}, ${ch.snippet?.thumbnails?.default?.url || ""}, now())
        ON CONFLICT (user_id) DO UPDATE SET
          yt_refresh_token = EXCLUDED.yt_refresh_token, yt_channel_id = EXCLUDED.yt_channel_id,
          yt_channel_title = EXCLUDED.yt_channel_title, yt_channel_thumb = EXCLUDED.yt_channel_thumb,
          yt_connected_at = now(), updated_at = now()`;
      try { // re-linking a channel: refresh the repo secret too
        const cfg = await getConfig(uid);
        const gt = cfg ? decrypt(cfg.github_token) : "";
        if (cfg?.github_repo && gt) await syncSecrets(gt, cfg.github_repo, cfg, origin);
      } catch (e) {
        console.error("secret sync after YouTube link failed:", e.message);
      }
      return back("yt=ok");
    } catch (e) {
      console.error(e);
      return back("yt=error&reason=server");
    }
  },

  // POST /youtube/token - called by the client's GitHub Action. Authenticated by the per-client VYRO_API_KEY.
  // Returns a short-lived access token only; the refresh token and Google client secret never leave Vercel.
  async "POST /youtube/token"(event) {
    const h = event.headers || {};
    const a = String(h.authorization || h.Authorization || "");
    const key = a.startsWith("Bearer ") ? a.slice(7).trim() : "";
    if (!/^vyro_[0-9a-f]{64}$/.test(key)) throw new HttpError(401, "Unauthorized");
    const hash = crypto.createHash("sha256").update(key).digest("hex");
    const rows = await sql`SELECT yt_refresh_token FROM user_configs WHERE broker_key_hash = ${hash}`;
    if (!rows[0]) throw new HttpError(401, "Unauthorized");
    const rt = decrypt(rows[0].yt_refresh_token);
    if (!rt) throw new HttpError(409, "No YouTube channel is connected. Open VYRO and press Connect YouTube.");
    const tr = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        refresh_token: rt,
        grant_type: "refresh_token",
      }),
    });
    const t = await tr.json().catch(() => ({}));
    if (!tr.ok || !t.access_token) {
      if (t.error === "invalid_grant") throw new HttpError(409, "YouTube access expired or was revoked. Open VYRO and connect your channel again.");
      throw new HttpError(502, "Could not get a YouTube token from Google.");
    }
    return json(200, { access_token: t.access_token, expires_in: t.expires_in || 3600 });
  },

  // GET /config  (secrets are never returned - only flags and masked hints)
  async "GET /config"(event) {
    const u = auth(event);
    const cfg = await getConfig(u.sub);
    const has = {
      gemini_api_key: !!(cfg && decrypt(cfg.gemini_api_key)),
      github_token: !!(cfg && decrypt(cfg.github_token)),
      youtube: !!(cfg && decrypt(cfg.yt_refresh_token)),
    };
    const hint = {};
    for (const f of SECRET_FIELDS) {
      const v = cfg ? decrypt(cfg[f]) : "";
      hint[f] = v ? `••••${v.slice(-4)}` : "";
    }
    return json(200, {
      github_repo: cfg?.github_repo || "",
      auto_enabled: !!cfg?.auto_enabled,
      niche: cfg?.niche || "",
      content_language: cfg?.content_language || "en",
      has,
      hint,
      yt: has.youtube ? { id: cfg.yt_channel_id || "", title: cfg.yt_channel_title || "", thumb: cfg.yt_channel_thumb || "" } : null,
      oauth_ready: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      setup: { complete: has.youtube && has.gemini_api_key && has.github_token && !!cfg?.niche && !!cfg?.github_repo },
    });
  },

  // PUT /config  { gemini_api_key?, github_token?, niche?, content_language? }  (blank keeps the stored value)
  async "PUT /config"(event) {
    const u = auth(event);
    const b = body(event);
    const cur = (await getConfig(u.sub)) || {};
    const next = {};
    for (const f of SECRET_FIELDS) {
      const v = typeof b[f] === "string" ? b[f].trim() : "";
      if (v.length > 500) throw new HttpError(400, "Value is too long");
      next[f] = v ? encrypt(v) : cur[f] || null;
    }
    const nicheIn = typeof b.niche === "string" ? b.niche.trim().replace(/\s+/g, " ") : "";
    if (nicheIn.length > 400) throw new HttpError(400, "Niche is too long (400 characters max)");
    if (b.content_language !== undefined && !LANGS.includes(b.content_language)) throw new HttpError(400, "Invalid language");
    const niche = nicheIn || cur.niche || null;
    const language = b.content_language || cur.content_language || "en";
    await sql`
      INSERT INTO user_configs (user_id, gemini_api_key, github_token, niche, content_language, updated_at)
      VALUES (${u.sub}, ${next.gemini_api_key}, ${next.github_token}, ${niche}, ${language}, now())
      ON CONFLICT (user_id) DO UPDATE SET
        gemini_api_key = EXCLUDED.gemini_api_key, github_token = EXCLUDED.github_token,
        niche = EXCLUDED.niche, content_language = EXCLUDED.content_language, updated_at = now()`;
    let synced = [], missing = [], sync_error = null;
    try { // repo already set up: push the new values straight away
      const cfg = await getConfig(u.sub);
      const gt = cfg ? decrypt(cfg.github_token) : "";
      if (cfg?.github_repo && gt) ({ synced, missing } = await syncSecrets(gt, cfg.github_repo, cfg, appOrigin(event)));
    } catch (e) {
      sync_error = e.message;
    }
    return json(200, { ok: true, synced, missing, sync_error });
  },

  // POST /github/setup - create the private repo from the template and wire everything up
  async "POST /github/setup"(event) {
    const u = auth(event);
    const r = await provision(u.sub, appOrigin(event));
    return json(r.pending ? 202 : 200, r);
  },

  // POST /github/toggle  { enabled: boolean }
  async "POST /github/toggle"(event) {
    const u = auth(event);
    const { enabled } = body(event);
    const { token, repo } = await ghContext(u.sub);
    await setRepoVariable(token, repo, "AUTO_ENABLED", enabled ? "true" : "false");
    await sql`UPDATE user_configs SET auto_enabled = ${!!enabled}, updated_at = now() WHERE user_id = ${u.sub}`;
    return json(200, { ok: true, auto_enabled: !!enabled });
  },

  // POST /github/dispatch  { mode, voice, duration }
  async "POST /github/dispatch"(event) {
    const u = auth(event);
    const { topic = "", voice = "Auto", duration = "9" } = body(event);
    const topicClean = String(topic || "").trim().replace(/\s+/g, " ");
    if (topicClean.length > 200 || !VOICES.includes(voice) || !DURATIONS.includes(String(duration)))
      throw new HttpError(400, "Invalid options");
    const { token, repo } = await ghContext(u.sub);
    const info = await gh(token, `/repos/${repo}`);
    if (!info.ok) throw new HttpError(502, `Cannot read repo (${info.status}). Check token and repo name.`);
    const { default_branch } = await info.json();
    const r = await gh(token, `/repos/${repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`, {
      method: "POST",
      body: JSON.stringify({ ref: default_branch, inputs: { topic: topicClean, voice, duration: String(duration) } }),
    });
    if (r.status !== 204) throw new HttpError(502, `Dispatch failed (${r.status}). Is ${WORKFLOW_FILE} in the repo?`);
    return json(200, { ok: true });
  },

  // GET /github/status -> latest workflow runs + logs/runs.json
  async "GET /github/status"(event) {
    const u = auth(event);
    const { token, repo } = await ghContext(u.sub);
    const [runsRes, logRes] = await Promise.all([
      gh(token, `/repos/${repo}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=8`),
      gh(token, `/repos/${repo}/contents/logs/runs.json`),
    ]);
    const runs = runsRes.ok
      ? (await runsRes.json()).workflow_runs.map((r) => ({
          id: r.id, status: r.status, conclusion: r.conclusion, event: r.event,
          created_at: r.created_at, html_url: r.html_url,
        }))
      : [];
    let videos = [];
    if (logRes.ok) {
      try {
        const f = await logRes.json();
        videos = JSON.parse(Buffer.from(f.content, "base64").toString("utf8")).reverse().slice(0, 30);
      } catch { /* empty log */ }
    }
    return json(200, { runs, videos });
  },

  // POST /request-access  { email }  (public: called by the sign-up page when someone taps Agree)
  async "POST /request-access"(event) {
    const email = String(body(event).email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, "Invalid email");
    const rows = await sql`SELECT count(*)::int AS n FROM signup_requests WHERE status = 'pending'`;
    if ((rows[0]?.n ?? 0) < 500) {
      await sql`INSERT INTO signup_requests (email) VALUES (${email})
                ON CONFLICT (lower(email)) WHERE status = 'pending' DO NOTHING`;
    }
    return json(200, { ok: true }); // same answer whether or not the email exists
  },

  // GET /owner/requests - pending sign-up requests
  async "GET /owner/requests"(event) {
    requireOwner(event);
    const requests = await sql`SELECT id, email, created_at FROM signup_requests WHERE status = 'pending' ORDER BY created_at DESC LIMIT 100`;
    return json(200, { requests });
  },

  // POST /owner/subscribers  { email, password } - owner creates a subscriber account (INSERT only)
  async "POST /owner/subscribers"(event) {
    requireOwner(event);
    const b = body(event);
    const email = String(b.email || "").trim().toLowerCase();
    const password = String(b.password || "");
    if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, "Invalid email");
    if (password.length < 8 || password.length > 72) throw new HttpError(400, "Password must be 8 to 72 characters");
    const hash = await bcrypt.hash(password, 10);
    try {
      await sql`WITH u AS (
                  INSERT INTO users (email, password_hash, role) VALUES (${email}, ${hash}, 'subscriber') RETURNING id
                ) INSERT INTO user_configs (user_id) SELECT id FROM u`;
    } catch (e) {
      if (e?.code === "23505" || /duplicate key/i.test(e?.message || "")) throw new HttpError(409, "Email already registered");
      throw e;
    }
    await sql`UPDATE signup_requests SET status = 'activated' WHERE lower(email) = ${email} AND status = 'pending'`;
    return json(201, { ok: true, email });
  },

  // POST /owner/requests/dismiss  { id } - hides a request (touches only signup_requests)
  async "POST /owner/requests/dismiss"(event) {
    requireOwner(event);
    const { id } = body(event);
    if (!UUID_RE.test(String(id || ""))) throw new HttpError(400, "Invalid id");
    await sql`UPDATE signup_requests SET status = 'dismissed' WHERE id = ${id} AND status = 'pending'`;
    return json(200, { ok: true });
  },

  // GET /owner/subscribers  - STRICTLY READ-ONLY
  async "GET /owner/subscribers"(event) {
    const u = auth(event);
    if (u.role !== "owner") throw new HttpError(403, "Forbidden");
    const subscribers = await sql`SELECT id, email, created_at FROM users WHERE role = 'subscriber' ORDER BY created_at DESC`;
    return json(200, { total: subscribers.length, revenue: subscribers.length * LICENSE_FEE, currency: "EGP", subscribers });
  },
};

// ---------------------------------------------------------------- handler
async function run(event) {
  try {
    const path = (event.path || "").replace(/^\/api/, "").replace(/\/+$/, "") || "/";
    const route = routes[`${event.httpMethod} ${path}`];
    if (!route) throw new HttpError(404, "Not found");
    return await route(event);
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    console.error(e);
    return json(500, { error: "Server error" });
  }
}

// Vercel entry point. vercel.json rewrites /api/* to this file and passes the original
// path in ?path=..., so every nested route (/api/owner/subscribers, /api/github/status) works.
function resolvePath(req) {
  const pathname = new URL(req.url, "http://localhost").pathname;
  if (pathname.startsWith("/api/") && pathname !== "/api/index" && !pathname.includes("[")) return pathname;
  const raw = req.query?.path ?? req.query?.route;
  const joined = raw === undefined ? "" : [].concat(raw).join("/");
  return "/api/" + joined.replace(/^\/+/, "");
}

export default async function handler(req, res) {
  const raw = req.body;
  const body =
    raw == null ? "" : typeof raw === "string" ? raw : Buffer.isBuffer(raw) ? raw.toString("utf8") : JSON.stringify(raw);
  const query = { ...(req.query || {}) };
  delete query.path; // added by the vercel.json rewrite
  delete query.route;
  const out = await run({ httpMethod: req.method, path: resolvePath(req), headers: req.headers || {}, body, query });
  res.status(out.statusCode);
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.send(out.body);
}
