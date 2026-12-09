# Security Policy — BHASHA DEEP:Neo

## Supported Versions

Only the latest code on the `main` branch and active production releases receive security patches and dependency updates.

| Version / Branch | Supported |
| ---------------- | --------- |
| `main` (latest)  | Yes       |
| Older commits / forks | No   |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, pull requests, or discussions.**

Instead, report potential issues privately using either of the following channels:

1. **GitHub Private Vulnerability Reporting (Preferred)**: Go to the repository's **Security** tab -> **Advisories** -> **Report a vulnerability**.
2. **Direct Maintainer Contact**: Email **pranav19.inteal5@gmail.com** with the subject line `[SECURITY] BHASHA DEEP:Neo - <Short Summary>`.

### What to Include in Your Report

- A clear description of the issue and its potential impact.
- Step-by-step reproduction instructions, proof-of-concept request/payload, or affected file paths/endpoints.
- Relevant environment details (browser, Node.js version, deployment mode).
- Any suggested remediation if you have one.

### Response Timeline

- **Acknowledgment**: Within **48 hours** of receipt.
- **Initial Triage & Severity Assessment**: Within **5 business days**.
- **Fix & Coordinated Disclosure**: Critical and high-severity issues are prioritized for immediate patching; we will coordinate public disclosure with you once a fix is verified and released.

---

## Security Architecture & Built-In Safeguards

BHASHA DEEP:Neo is built with the following layered security controls:

- **Server-Side Secret Isolation**: All third-party API keys (Gemini, Sarvam AI, admin secrets) stay strictly inside server-side environment variables (`process.env`) and are never exposed to client bundles.
- **Super Admin Access Control**: Administrative endpoints (`/api/admin/*`, `/api/auth/admin/*`, `/api/security/lockdown`, `/api/security/disarm`, `/api/cache/clear`) require server-verified Super Admin credentials (verified Firebase ID token or configured server admin secret) and reject unauthorized requests with HTTP `403`.
- **Hardened Firestore Security Rules**: Client-side Firestore access is governed by strict `firestore.rules` with a default-deny catch-all, verified-email Super Admin checks, owner-scoped read access, and read-only client boundaries for protected collections.
- **Automated CSV Sync Confinement & Validation**: Server-side CSV synchronization (`data/csv_sync/`) enforces strict filename allowlisting, directory path confinement, file-size limits, formula-prefix neutralization, schema validation, and parameterized SQLite WAL atomic transactions.
- **Database Isolation**: The primary operating SQLite corpus database (`data/bhashadeep_corpus.sqlite`) and the write-only telemetry store (`data/bhashadeep_pilot_telemetry_wo.sqlite`) are strictly separated.
- **Rate Limiting & Abuse Protection**: Dual-tier continuous token-bucket rate limiting protects high-frequency speech, translation, and streaming endpoints while bypassing read-only offline corpus and Meru AI failover routes.
- **Fail-Safe Read-Only Lockdown**: Super Admins can engage an instant fail-safe read-only lockdown mode that blocks server mutations during suspected incidents.

---

## Scope

### In Scope

- Authentication or authorization bypasses on Admin Gateway (`/admin-secure-gateway`, `/api/admin/*`, `/api/auth/admin/*`).
- Injection issues (SQL, CSV/formula, XSS, command, or path traversal) across backend routes or the frontend application.
- Exposure of server-side API keys, secrets, or sensitive user records.
- Firestore security rule bypasses or unauthorized data access.
- Server-side request forgery (SSRF) in Web Reader or webhook endpoints.

### Out of Scope

- Rate-limiting behavior triggered by automated volumetric stress testing without prior coordination.
- Missing optional browser headers that do not demonstrate an exploitable security impact.
- Vulnerabilities in end-of-life browsers or third-party cloud providers outside this repository's control.
- Social engineering, phishing, or physical attacks.

---

## Deployment & Maintainer Security Checklist

Before deploying or sharing a self-hosted instance:

1. Never commit `.env`, `.env.local`, service account credentials, or local SQLite database files to version control.
2. Set `GEMINI_API_KEY`, `SARVAM_API_KEY`, and `ADMIN_SECRET_KEY` exclusively through your hosting provider's secret manager (see `.env.example` for variable names).
3. Review and deploy `firestore.rules` for your Firebase project whenever collections or admin emails change.
4. Keep Node.js (v22+) and npm dependencies up to date and audit lockfiles regularly (`npm audit` / `bun audit`).
5. Restrict access to the server filesystem (`data/csv_sync/` and `data/*.sqlite`) to trusted administrative processes only.
