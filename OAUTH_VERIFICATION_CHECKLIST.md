# Google OAuth Verification Checklist — BHASHA DEEP-Neo

This checklist resolves all 5 issues flagged in the Google OAuth verification review so **BHASHA DEEP-Neo** can move from **Testing** to **Production**.

---

## What Has Already Been Prepared in the Codebase

1. **Exact App Name Consistency (`BHASHA DEEP-Neo`)**:
   - Standardized `<title>`, OpenGraph tags, public homepage heading (`<h1>BHASHA DEEP-Neo</h1>`), login portal, authenticated header, Privacy Policy, and Terms of Service to match `BHASHA DEEP-Neo` exactly.
2. **Public Unauthenticated Homepage (`/`)**:
   - Visitors and Google reviewers can now view full app details, features, Santali/Hindi Utrahi examples, Google Workspace permission disclosures, and legal links directly on `/` **without logging in**.
   - Teachers/Admins click **Sign In** to open the existing Google / EVV + MPIN login gatekeeper.
3. **Comprehensive Privacy Policy (`/privacy-policy`) & Terms of Service (`/terms-of-service`)**:
   - Served both as standalone crawler-readable static HTML (`public/privacy-policy.html`, `public/terms-of-service.html`) directly via Express **and** as in-app React pages.
   - Explicitly documents all collected fields, all Google Workspace API scopes (`spreadsheets`, `drive.file`, `drive.readonly`, `documents.readonly`, `spreadsheets.readonly`), in-memory-only token handling, deletion/revocation steps, and the mandatory **Google API Services User Data Policy (Limited Use)** disclosure.
4. **Automatic Google Search Console Verification Support (`server.ts`)**:
   - Set `GOOGLE_SITE_VERIFICATION` in your server environment to automatically inject `<meta name="google-site-verification" content="..." />` into `index.html`.
   - Or place your Search Console HTML file inside `/public/` (e.g. `public/googleXXXXXXXX.html`) — it is served automatically at `/googleXXXXXXXX.html`.

---

## Remaining Actions Required in Google Cloud Console & Search Console

### Step 1: Host on a Domain You Own (Do NOT Use `ai.studio`)
Google rejected `https://bhasha-deep-neo.ai.studio` because `ai.studio` is owned by Google, so you cannot verify ownership of it. Choose **one** option you own under `pranav19.inteal5@gmail.com`:
- **Option A (Recommended — Custom Domain):** Connect your own domain (e.g., `https://bhashadeep.in` or `https://bhashadeep-neo.org`) to your Cloud Run / hosting deployment.
- **Option B (Free — Firebase Hosting on Your GCP Project):** Deploy your built `dist/` or static homepage + legal pages to Firebase Hosting (`https://striking-splice-415607.web.app` or `https://gen-lang-client-0679884321.web.app`).

### Step 2: Verify Domain Ownership in Google Search Console
1. Open [Google Search Console](https://search.google.com/search-console) signed in as `pranav19.inteal5@gmail.com` (the same owner account as your GCP project `striking-splice-415607`).
2. Add your chosen domain / URL prefix.
3. Verify ownership using **DNS TXT record** (preferred for custom domains), **HTML meta tag** (set `GOOGLE_SITE_VERIFICATION` env var), or **HTML file** (place inside `/public/`).
4. **Wait 24 hours** after verification succeeds so Google's OAuth verification backend syncs your verified ownership.

### Step 3: Reduce Authorized Domains to 10 or Fewer
1. Open **Google Cloud Console → Google Auth Platform → Branding** (Project: `striking-splice-415607`).
2. Under **Authorized domains**, delete all unused / old test domains so the list has **10 or fewer** top-level domains (ideally just 2–4):
   - Your verified homepage domain (e.g., `yourdomain.com` or `web.app`)
   - `firebaseapp.com` (for Firebase Auth)
   - `run.app` (only if serving preview/production directly on Cloud Run)

### Step 4: Update OAuth Consent Screen / Branding Fields
In **Google Cloud Console → Google Auth Platform → Branding**:
- **App name:** `BHASHA DEEP-Neo` *(exact match)*
- **Application home page:** `https://<your-verified-domain>/`
- **Application privacy policy link:** `https://<your-verified-domain>/privacy-policy`
- **Application terms of service link:** `https://<your-verified-domain>/terms-of-service`
- **Developer contact email:** `pranav19.inteal5@gmail.com`

### Step 5: Publish & Resubmit for Verification
1. Open **Google Auth Platform → Audience** and click **Publish App** (Testing → In Production).
2. Open **Google Auth Platform → Verification Center**, verify all checks are green, and click **Submit for Verification**.
