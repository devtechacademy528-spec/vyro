# VYRO – دليل الإعداد السريع من الموبايل | Quick Mobile Setup Guide

> هتحتاج **ريبوهين** على GitHub / You need **two repos** on GitHub:
> 1. **vyro-app** – الموقع + الـ API (Vercel) / the website + API (Vercel).
> 2. **vyro-channel** – الـ pipeline والـ workflow (واحد لكل مشترك) / the pipeline + workflow (one per subscriber).

---

# العربية

## 1) الداتابيز – Neon (مرة واحدة، للمالك)
1. افتح **neon.tech** وسجّل بحساب Google أو إيميل، واعمل **Project** جديد.
2. افتح **SQL Editor**.
3. افتح ملف `schema.sql`، وغيّر في آخره `OWNER_EMAIL@example.com` و`CHANGE_ME_OWNER_PASS` لإيميلك وباسورد قوي.
4. الصق الملف كله في الـ SQL Editor ودوس **Run**.
5. من **Dashboard ← Connect** انسخ الـ **Connection string** (اللي بيبدأ بـ `postgresql://`). ده هو `DATABASE_URL`.

## 2) النشر على Vercel (مرة واحدة، للمالك)
المفاتيح الثلاثة (`DATABASE_URL` و`JWT_SECRET` و`ENCRYPTION_KEY`) متثبتة كقيم افتراضية جوه `api/index.js`، فالموقع يشتغل من غير ما تكتب حاجة في لوحة Vercel.
1. فك ضغط `vyro-vercel.zip` على جهاز فيه Node.js (كمبيوتر أو Termux).
2. من داخل المجلد شغّل: `npx vercel login` ثم `npx vercel --prod` وجاوب Enter على الأسئلة (Vite هيتعرف تلقائي).
3. افتح الرابط وسجّل دخول بحساب المالك.
4. **لتأمين أفضل (موصى به):** من **Project → Settings → Environment Variables** ضيف المتغيرات التلاتة بقيم جديدة، وامسح كتلة `FALLBACKS` من الملف وأعد النشر.
> ملاحظة: ملفات `.env` للتجربة المحلية بس؛ Vercel مش بيقراها وقت التشغيل.

## 3) تفعيل مشترك جديد (بعد ما يدفع)
في Neon SQL Editor شغّل (بعد تعديل الإيميل والباسورد المؤقت):
```sql
WITH u AS (
  INSERT INTO users (email, password_hash, role)
  VALUES (lower('subscriber@example.com'), crypt('TEMP_PASS', gen_salt('bf', 10)), 'subscriber')
  RETURNING id
)
INSERT INTO user_configs (user_id) SELECT id FROM u;
```
ابعتله الإيميل والباسورد المؤقت على واتساب، وهو يغيّره من زرار **تغيير كلمة المرور**.

## 4) خطوات المشترك
### أ) مفتاح Gemini
1. افتح **aistudio.google.com/apikey** ← **Create API key**.
2. انسخه. ده `GEMINI_API_KEY`. (الحدود المجانية بتتغير من جوجل من وقت للتاني.)

### ب) ريبو القناة على GitHub
1. اعمل ريبو **vyro-channel** (Private كويس). لو المالك مجهّز Template Repo، دوس **Use this template**.
2. لو بتنشئه بإيدك: *Add file ← Create new file* واكتب الاسم مع المسار (مثلاً `pipeline/main.py`، الشرطة المائلة بتعمل المجلد) والصق الكود. المطلوب: ملفات `pipeline/` الخمسة، و`requirements.txt`، و`.github/workflows/vyro_auto.yml`، و`logs/runs.json` (محتواه `[]`).
3. **Settings ← Actions ← General ← Workflow permissions** اختار **Read and write permissions** واحفظ.
4. **GitHub Token:** *الصورة الشخصية ← Settings ← Developer settings ← Personal access tokens ← Fine-grained tokens ← Generate*. اختار ريبو `vyro-channel` بس، وادّي الصلاحيات: **Actions: Read and write**، **Secrets: Read and write**، **Variables: Read and write**، **Contents: Read-only**. انسخ التوكن. ده `GITHUB_TOKEN`.

### ج) يوتيوب – Client ID/Secret وRefresh Token
1. افتح **console.cloud.google.com** ← اعمل Project ← **APIs & Services ← Library** ← فعّل **YouTube Data API v3**.
2. **OAuth consent screen:** النوع **External**، املا الاسم والإيميل. ضيف نفسك في **Test users**، وبعدين دوس **Publish app** (يخليه *In production*). **مهم:** لو سبته في وضع Testing، الـ Refresh Token بيموت بعد 7 أيام.
3. **Credentials ← Create credentials ← OAuth client ID** النوع **Web application**، وفي **Authorized redirect URIs** حط:
   `https://developers.google.com/oauthplayground`
   انسخ **Client ID** و**Client secret**.
4. افتح **developers.google.com/oauthplayground** ← أيقونة ⚙️ ← فعّل **Use your own OAuth credentials** ← الصق الـ Client ID والـ Secret.
5. في خانة الـ scopes اكتب (كل واحد في سطر) واضغط **Authorize APIs**:
   `https://www.googleapis.com/auth/youtube.upload`
   `https://www.googleapis.com/auth/youtube`
6. اختار حساب القناة. هتظهر شاشة "Google hasn't verified this app": دوس **Advanced ← Go to … (unsafe)** ← **Allow**.
7. دوس **Exchange authorization code for tokens** وانسخ **Refresh token**. ده `YT_REFRESH_TOKEN`.

### د) ربط كل ده بالنظام
1. سجّل دخول على موقع VYRO ← **API & channel** ← الصق الخمس مفاتيح (`GEMINI_API_KEY`, `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`, `GITHUB_TOKEN`) واكتب `GITHUB_REPO` بالشكل `username/vyro-channel`.
2. دوس **Save and sync to GitHub**. المفروض تظهر رسالة إن المفاتيح اتبعتت لـ Secrets.
3. شغّل السويتش **3 videos a day**، أو جرّب فيديو واحد بزرار **GENERATE & PUBLISH NOW**.

## 5) لازم تعرف
- أول فيديو جرّبه يدوي وشوف الـ Logs في تبويب **Actions** على GitHub قبل ما تعتمد على التلقائي.
- يوتيوب بيقفل رفع الفيديوهات العامة (بتتحول Private) على مشاريع الـ API اللي ماعدّتش **YouTube API Services Audit**. لو الفيديوهات نزلت Private، قدّم على الـ audit من صفحة الـ API في جوجل.
- الكوتة الافتراضية لليوتيوب 10,000 وحدة يوميًا، والرفع الواحد 1,600 وحدة، يعني 3 فيديوهات في اليوم داخل الحدود.
- الصور (Pollinations) والصوت (edge-tts) خدمات مجانية غير رسمية ممكن تتأخر أو تتغير. الـ pipeline بيعيد المحاولة ويستخدم صورة بديلة لو فشلت.
- سياسات يوتيوب للمحتوى المتكرر أو المنتَج بكميات كبيرة ممكن تأثر على الربح. راجعها قبل ما تعتمد على القناة كمصدر دخل.

---

# English

## 1) Database – Neon (once, owner)
1. Go to **neon.tech**, sign up, create a **Project**.
2. Open **SQL Editor**.
3. In `schema.sql`, replace `OWNER_EMAIL@example.com` and `CHANGE_ME_OWNER_PASS` at the bottom with your email and a strong password.
4. Paste the whole file and press **Run**.
5. **Dashboard → Connect** → copy the **connection string** (starts with `postgresql://`). That is `DATABASE_URL`.

## 2) Deploy – Vercel (once, owner)
The three values (`DATABASE_URL`, `JWT_SECRET`, `ENCRYPTION_KEY`) are built into `api/index.js` as defaults, so the site works without typing anything in the Vercel dashboard.
1. Unzip `vyro-vercel.zip` on a machine with Node.js (PC or Termux).
2. Inside the folder run `npx vercel login` then `npx vercel --prod`, pressing Enter at the prompts (Vite is detected automatically).
3. Open the URL and log in as owner.
4. **Recommended hardening:** add the three variables in **Project → Settings → Environment Variables** with new values, delete the `FALLBACKS` block from the file, and redeploy.
> Note: the `.env` files are for local use only; Vercel does not read them at runtime.

## 3) Activate a new subscriber (after payment)
Run in the Neon SQL Editor (edit email and temporary password):
```sql
WITH u AS (
  INSERT INTO users (email, password_hash, role)
  VALUES (lower('subscriber@example.com'), crypt('TEMP_PASS', gen_salt('bf', 10)), 'subscriber')
  RETURNING id
)
INSERT INTO user_configs (user_id) SELECT id FROM u;
```
Send them the email and temporary password on WhatsApp; they change it with **Change password**.

## 4) Subscriber steps
### A) Gemini key
**aistudio.google.com/apikey → Create API key.** This is `GEMINI_API_KEY`. (Free-tier limits are set by Google and can change.)

### B) GitHub channel repo
1. Create a **vyro-channel** repo (private is fine), or press **Use this template** if the owner provides one.
2. Manually: *Add file → Create new file*, type the full path as the name (e.g. `pipeline/main.py`; slashes create folders) and paste the code. Needed: the five `pipeline/` files, `requirements.txt`, `.github/workflows/vyro_auto.yml`, and `logs/runs.json` containing `[]`.
3. **Settings → Actions → General → Workflow permissions → Read and write permissions**, save.
4. **Token:** *Profile picture → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate*. Select only `vyro-channel`; permissions: **Actions: Read and write**, **Secrets: Read and write**, **Variables: Read and write**, **Contents: Read-only**. Copy it. This is `GITHUB_TOKEN`.

### C) YouTube – Client ID/Secret and Refresh Token
1. **console.cloud.google.com** → create a Project → **APIs & Services → Library** → enable **YouTube Data API v3**.
2. **OAuth consent screen:** External; fill name and email; add yourself under **Test users**; then press **Publish app** so it is *In production*. **Important:** in Testing mode the refresh token expires after 7 days.
3. **Credentials → Create credentials → OAuth client ID → Web application.** Add this **Authorized redirect URI**: `https://developers.google.com/oauthplayground`. Copy the **Client ID** and **Client secret**.
4. Open **developers.google.com/oauthplayground** → ⚙️ → tick **Use your own OAuth credentials** → paste both.
5. In the scope box enter these two (one per line) and press **Authorize APIs**:
   `https://www.googleapis.com/auth/youtube.upload`
   `https://www.googleapis.com/auth/youtube`
6. Choose the channel's Google account. On "Google hasn't verified this app" press **Advanced → Go to … (unsafe) → Allow**.
7. Press **Exchange authorization code for tokens** and copy the **Refresh token**. This is `YT_REFRESH_TOKEN`.

### D) Connect everything
1. Log in to VYRO → **API & channel** → paste the five keys (`GEMINI_API_KEY`, `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`, `GITHUB_TOKEN`) and set `GITHUB_REPO` as `username/vyro-channel`.
2. Press **Save and sync to GitHub**. You should see that the keys were sent to the repo secrets.
3. Turn on **3 videos a day**, or test with **GENERATE & PUBLISH NOW**.

## 5) Good to know
- Run one video manually first and read the run log under **Actions** on GitHub before trusting the schedule.
- YouTube locks uploads from unaudited API projects to **private**. If videos arrive private, apply for the **YouTube API Services Audit**.
- Default YouTube quota is 10,000 units/day and one upload costs 1,600, so 3 uploads a day fits.
- Pollinations (images) and edge-tts (voice) are free, unofficial services and may slow down or change. The pipeline retries and falls back to a plain frame if an image fails.
- YouTube's policies on repetitive or mass-produced content can affect monetization. Review them before relying on a channel for income.

---

# إعداد ربط يوتيوب بضغطة زرار (للمالك) | One-click YouTube linking (owner)

**Vercel → Settings → Environment Variables:**
- `GOOGLE_CLIENT_ID` و`GOOGLE_CLIENT_SECRET`: من OAuth client (Web application) في Google Cloud. **يفضلوا على Vercel بس** ومبيتبعتوش لأي ريبو.
- `APP_URL` = `https://vyro-neon.vercel.app` (موصى به).
- `TEMPLATE_REPO` (اختياري) = `devtechacademy528-spec/vyro`.

**Google Cloud:** فعّل YouTube Data API v3، وأضف في **Authorized redirect URIs**: `https://vyro-neon.vercel.app/api/youtube/callback`، وفي شاشة الموافقة أضف الـ scopes: `youtube.upload` و`youtube.readonly` وانشر التطبيق.

**How uploads are authorised:** each client repo gets only `VYRO_API_URL` + a private `VYRO_API_KEY`. At upload time the GitHub Action calls `POST /api/youtube/token`; Vercel exchanges the stored refresh token for a one-hour access token and returns just that. The Google client secret and the refresh token never reach a client repo.

**Template repo (`devtechacademy528-spec/vyro`):** public + "Template repository" enabled, containing ONLY the files from `vyro-template-files.zip` (never the website).

> Heads-up: all clients share ONE Google project, so the YouTube API quota (10,000 units/day by default, 1,600 per upload) is shared. Request a quota extension and complete OAuth verification / the API audit before onboarding many clients.
