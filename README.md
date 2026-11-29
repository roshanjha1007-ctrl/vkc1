# BulkSetu — B2B E-Commerce Platform

A **PostgreSQL + Express + React + Node.js** B2B wholesale marketplace (excluding delivery tracking, coupons/promo codes, and WhatsApp).

## Key Features
- **30/70 Split Payment via Razorpay**: Buyers pay **30% upfront** via Razorpay to submit an order request to Admin. Once Admin approves the order in the Admin Dashboard, the **70% balance payment unlocks** so the buyer can pay **before or after delivery**.
- **20 Pre-Seeded Wholesale Products + Editable Bulk Slabs**: All 20 items from the attached price list (Wheat Atta, Basmati Rice, Non-Basmati Rice, Arhar Dal, Urad Dal, Rajma Chitra, Mustard Oil, Soybean Oil, Desi Ghee, Refined Sunflower Oil, Sugar, Turmeric Powder, Red Chilli Powder, Garam Masala, Salt (Iodised), Chana Dal, Moong Dal, Besan, Maida, Cumin Seeds) seeded with bulk quantity slabs, MOQ, HSN codes, and GST rates — **100% editable via Admin Dashboard**.
- **Automated Indian GST Engine & PDF Tax Invoices**: Automatically calculates **CGST + SGST** (intra-state) or **IGST** (inter-state) based on Seller State vs. Buyer State, and generates downloadable **PDF GST Tax Invoices** (`pdfkit`) with HSN codes and 30/70 payment settlement receipts.
- **Cancel / Return / Refund Flows**: Buyers can submit cancellation or return requests from **My Orders**; Admins approve/reject requests and trigger Razorpay refunds directly from the Admin Dashboard.
- **Email & SMS Notifications**: Wired for **Nodemailer (SMTP)** and **Twilio (SMS)** using `.env` placeholders (no WhatsApp).
- **Verified Buyer Reviews**: Star ratings and reviews on Product Detail pages with verified-purchase badges.
- **Production Security Hardening**: Helmet CSP/HSTS, strict CORS allowlist, tiered rate limiting (global, auth, payment), NoSQL injection sanitization (`express-mongo-sanitize`), XSS sanitization (`xss`), HPP protection, prototype pollution guard, Zod schema validation, bcryptjs (12 rounds) + 5-attempt login lockout, `httpOnly` JWT cookies, IDOR ownership checks, server-side price/GST recalculation, and timing-safe Razorpay HMAC-SHA256 signature verification.

## Quick Start (Local Development)

### 1. Configure Backend Environment
```bash
cd backend
cp .env.example .env
```
Edit `backend/.env` for local development. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to non-placeholder values before running the seed command.
- `DATABASE_URL` — PostgreSQL connection string
- `DATABASE_SSL_CA_FILE` — optional path to the database provider's PEM CA certificate when the server certificate is not trusted by Node.js. TLS certificate verification remains enabled; do not disable it to work around certificate errors.
- `JWT_SECRET` — strong 64-character random string
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (mock payments are for development only)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (Nodemailer email credentials)
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (Twilio SMS credentials)

### 2. Install Dependencies & Seed the 20 Wholesale Items
```bash
cd backend
npm install
npm run seed
npm run dev
```

### 3. Run the React Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.
Vite proxies `/api` to backend port `5000` by default; set `VITE_BACKEND_PORT` only when running the local backend on a different port.

The seed command requires explicit admin credentials and does not create a demo buyer. Production seeding disables legacy demo accounts if they exist.

## Production Deployment (Docker Compose)
```bash
# Create backend/.env from backend/.env.example and set PostgreSQL, JWT,
# Razorpay live keys, webhook secret, FRONTEND_URL, ADMIN_EMAIL and ADMIN_PASSWORD.
# Production rejects mock Razorpay configuration.
docker compose up -d --build
docker compose exec backend npm run seed
```
The frontend + Nginx reverse proxy will be live on port `80` (place behind Cloudflare or Let's Encrypt TLS for HTTPS).

## Render Deployment

The root `render.yaml` and `Dockerfile` configure a single Docker web service named `vkc1`. The image builds the React app and serves it with the Express API on the same origin. The Vercel deployment can also be used: `frontend/vercel.json` proxies `/api/*` to Render and provides SPA fallback; keep `VITE_API_URL` unset or set to `/api` in Vercel. Render's `FRONTEND_URL` allowlist includes both production origins. Render should use the repository root, branch `main`, root `Dockerfile`, and health check `/api/health`.

The Blueprint intentionally does not contain credentials. Set `DATABASE_URL`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in the Render service Environment. Use the provider's SSL mode. With `sslmode=prefer`, the app establishes TLS but accepts an unverified self-signed certificate if no `DATABASE_SSL_CA_FILE` is supplied; this is a temporary fallback and does not authenticate the database server. Prefer uploading the provider CA as a Render secret file and setting `DATABASE_SSL_CA_FILE` to its path. Keep the existing database and credentials when linking the existing service; do not provision a replacement database or run the seed command as part of deploy.

`JWT_SECRET` is generated by Render when absent. `ADMIN_EMAIL` and `ADMIN_PASSWORD` are needed only for an intentional one-time seed/admin setup; they are not used to seed automatically during deployment. SMTP runs only in the backend. For Gmail SMTP, configure `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER` as the sending Gmail address, `SMTP_PASS` as its Google App Password, and `SMTP_FROM` as that email address (or `BulkSetu <address>`). Keep `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in Render's backend Environment, never Vercel or Git. Gmail App Passwords require 2-Step Verification.

### Deployment assumptions for security and payment recovery

- Keep the backend on the private Compose network; only Nginx publishes a host port. Compose sets `TRUST_PROXY_HOPS=1` because exactly one Nginx hop connects to Express. If another trusted proxy is inserted, update this value to the actual trusted hop count and keep the backend unreachable directly from the internet.
- The browser uses the same origin for the SPA and `/api`; the JWT remains an HttpOnly cookie and unsafe cookie-authenticated requests also require the signed `bs_csrf` token header. Do not split the API onto an unrelated site without revisiting cookie and CSRF configuration.
- TLS terminates at the external HTTPS edge. Nginx sends HSTS with frontend responses; ensure the edge preserves that response header and redirects HTTP to HTTPS. CSP allows the Razorpay checkout script, frames, and API hosts used by the payment modal.
- PostgreSQL startup performs additive `CREATE TABLE/INDEX IF NOT EXISTS` setup for checkout idempotency and webhook recovery. These structures are not created until the backend connects; deployment must use the intended database. No migration or seed command is run as part of the remediation verification.
- Razorpay webhook receipts are persisted before acknowledgment and retried by the backend worker. Admins can inspect unresolved webhook events and run refund reconciliation from the admin API; ambiguous refunds stay locked until provider state is found or manually reviewed.

To run database integration tests, create a disposable **local** PostgreSQL database (for example, `createdb bulksetu_test_local`) and then run `TEST_DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/bulksetu_test_local TEST_DATABASE_DISPOSABLE=true npm test` from `backend`. The test harness rejects non-loopback hosts, requires the explicit disposable-database opt-in, uses a unique temporary schema, and drops only that schema afterward. Drop the disposable database separately with `dropdb bulksetu_test_local` when finished. Never set these variables to production or shared application databases.
