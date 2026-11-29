# BulkSetu Final Engineering Audit

**Audit date:** 2026-11-29
**Scope:** Final review of the existing High/Medium remediation in this worktree.
**Verdict:** **NOT READY FOR PRODUCTION**

## 1. Executive Summary

This pass re-reviewed the recorded findings H-01 through H-04 and M-01 through M-10, added safeguards around stale document saves, buyer activation commands, payment/cancellation races, provider-order attachment, and checkout idempotency cleanup, and expanded automated coverage. Backend unit tests and the frontend production build pass. Seven database-backed integration tests exist but were skipped: no `TEST_DATABASE_URL` or available local PostgreSQL/container runtime could establish a disposable database. No backend runtime, Nginx runtime, Docker deployment, or Razorpay test-mode end-to-end run was performed.

The code changes improve payment and order consistency, webhook durability, authorization, CSRF handling, quantity enforcement, dashboard definitions, and deployment configuration. Code inspection and unit tests are not enough to establish production readiness for this payment- and inventory-sensitive system. The required concurrency, database, proxy, and payment integration behavior remains unverified in a real isolated runtime.

No production/shared database was connected to, no seed command was run, no real payment or refund was submitted, and no commit, push, or deploy was performed. Existing worktree changes were preserved. Image/photo and SMTP/email functionality were left out of scope.

## 2. Previous Audit Findings

For all findings below, “executed tests” refers to the actual test results in Section 6. The named database integration coverage is implemented but **not executed** because its required isolated database was unavailable.

### H-01 — Concurrent balance payment initiation

- **Original problem/root cause:** Concurrent requests and provider timeouts could create conflicting payment orders or lose the relationship between a captured payment and its order.
- **Files/functions:** `backend/models/Order.js` (`beginPaymentIntent`, `attachPaymentProviderOrder`, `recordBalancePayment`); `backend/routes/orders.js` (`startOrResumePayment`, balance-payment endpoint); `backend/utils/razorpay.js` (provider verification); `backend/test/database.integration.test.js`.
- **Change/how it works:** Payment intent state is persisted under a database row lock. An in-progress or ambiguous provider outcome is returned as processing/reconciliation-required rather than blindly starting a second provider order. Provider-order attachment checks expected amount, currency, receipt, current intent, and current order state. A late verified capture remains associated with its order even if cancellation/return progressed concurrently; it does not restore fulfillment. Different already-recorded payment IDs are rejected.
- **Impact/choice:** Serializes intent mutation at the order row and retains provider identifiers to support reconciliation. It favors preserving a verified capture for operations review over silently dropping it.
- **Tests:** Unit tests cover payment amount split and related pure utilities. Integration coverage covers concurrent intent, timeout/UNKNOWN/reconcile, reuse, cancellation race, amount/state mismatch, and payment association.
- **Result/evidence:** Unit suite passed (8 tests). The 7 DB integration tests, including these cases, skipped; no concurrency runtime claim is made.
- **Limitations:** Razorpay test-mode requests and PostgreSQL lock behavior have not been exercised in this environment. Operational reconciliation and provider-specific timeout behavior need staging verification.

### H-02 — Concurrent order/payment updates

- **Original problem/root cause:** Generic read-modify-save writes and separate inventory/payment/order writes could lose changes or leave state inconsistent under concurrent requests.
- **Files/functions:** `backend/models/store.js` (`save` optimistic concurrency); `backend/models/Order.js` (locked order mutations, reservation/payment/refund/cancel/return paths); `backend/models/Product.js`; `backend/models/User.js` (`setActivation`); order/admin routes; integration tests.
- **Change/how it works:** Generic saves use the previous `updated_at` value as a compare-and-set condition and return 409 on stale writes. Sensitive order operations use transactions and row locks; inventory products are locked in stable ID order. Buyer state changes are expressed as explicit desired activation state and performed under a lock. Payment capture racing with cancellation is retained as linked payment data while leaving fulfillment state unchanged.
- **Impact/choice:** Prevents stale saves from overwriting newer state and limits deadlock risk by stable lock ordering. Explicit activation makes retries idempotent and prevents a replayed toggle from reversing its first result.
- **Tests:** Unit suite passed. Integration suite includes stale-save conflict, activation replay, concurrent reservations, stock exhaustion, and cancellation/payment race, but skipped.
- **Result/evidence:** Code inspection plus 8 passing unit tests; database concurrency evidence is unavailable.
- **Limitations:** All order mutation call sites and PostgreSQL transaction behavior need staging concurrency tests. The backing JSON document model still depends on callers using the locked mutation APIs for critical state transitions.

### H-03 — Refund webhook durability and reconciliation

- **Original problem/root cause:** A webhook acknowledgment or refund provider call could precede durable event/intent tracking, making retries ambiguous and duplicate refunds possible.
- **Files/functions:** `backend/models/WebhookEvent.js`; `backend/models/Order.js` (`reserveRefund`, `updateRefundIntent`, refund claim/reconciliation and webhook handling); `backend/routes/orders.js` (webhook enqueue); `backend/routes/admin.js` (refund/reconciliation/event endpoints); `backend/server.js` (worker); integration tests.
- **Change/how it works:** Verified webhook payloads are durably enqueued before 202 acknowledgment, with event deduplication and retry state. Refund intent legs are persisted before provider calls; SUBMITTING/UNKNOWN/PROCESSING intents block duplicate issuance until reconciled. Admin routes require authentication and admin role. Admin refund/reconcile calls are rate limited and validate amount/note.
- **Impact/choice:** The durable queue allows retries after process failure and the pre-call intent prevents a timeout from being interpreted as safe to retry. A 202 indicates durable acceptance, not completion.
- **Tests:** Integration cases cover duplicate events, duplicate/concurrent refund request, pre-persisted intent mapping, malformed/unknown events, and retry pathways. They were skipped. Webhook signature logic was reviewed, not exercised against HTTP runtime.
- **Result/evidence:** Code inspection only for database/provider semantics; no webhook delivery or Razorpay refund was executed.
- **Limitations:** Queue polling, provider reconciliation, refund partial/full status mapping, and admin authorization need runtime tests. Monitoring/alerting for stuck events and refund intents is not established here.

### H-04 — Unpaid orders and advance payment recovery

- **Original problem/root cause:** Unpaid advance orders were omitted from order history, and retries did not consistently preserve reservation and payment intent state.
- **Files/functions:** `backend/routes/orders.js` (`GET /my`, payment start/resume); `backend/models/Order.js` (reservation lifecycle, intent reuse/expiry); `frontend/src/pages/MyOrders.jsx`, `Checkout.jsx`, `OrderConfirmation.jsx`; `backend/server.js` (reservation cleanup); integration tests.
- **Change/how it works:** Buyer order history includes unpaid orders. Payment resume reuses the order and checks the reservation/intent state. Expired reservations are handled by cleanup and state validation. Checkout retains an idempotency key across refresh and clears it after successful order creation.
- **Impact/choice:** Recovery operates on the original order and inventory reservation rather than creating a second order.
- **Tests:** Integration coverage includes resume/expiry and reservation checks but skipped. Frontend production build passed.
- **Result/evidence:** Build passed; runtime buyer flow was not exercised.
- **Limitations:** Reservation cleanup and retry behavior under multi-instance deployment need database-backed staging verification.

### M-01 — Frontend/backend port configuration

- **Original problem/root cause:** Development port configuration could diverge between Vite, Express, Docker Compose, and Nginx.
- **Files:** `frontend/vite.config.js`, `docker-compose.yml`, `frontend/nginx.conf`, `README.md`, `backend/server.js`.
- **Change/how it works:** Vite loads `VITE_BACKEND_PORT` through `loadEnv` with the documented default; Compose and Nginx retain the intended service topology and proxy routing.
- **Impact:** Reduces local configuration mismatch; port correctness in a running deployment is not verified.
- **Tests/result:** Frontend build passed. Docker and Nginx executables are unavailable; no container/proxy runtime test.
- **Limitations:** Confirm the chosen port and same-origin topology in deployment configuration.

### M-02 — 100% advance payment handling

- **Original problem/root cause:** A zero remaining balance could still enter the balance-payment workflow.
- **Files:** `backend/models/Order.js`, `backend/utils/india.js`, order routes, checkout/order frontend pages, unit/integration tests.
- **Change/how it works:** Payment split calculations normalize a 100% advance to zero balance; balance intent setup recognizes the completed leg rather than creating an unnecessary provider order.
- **Impact:** Avoids zero-value payment attempts and inconsistent order/payment status.
- **Tests/result:** Unit payment split test passed; DB integration test for persisted lifecycle was skipped.
- **Limitations:** Validate historical orders with existing legacy payment fields during staging.

### M-03 — Pricing slab validation

- **Original problem/root cause:** Invalid, overlapping, gapped, or malformed price quantity slabs could produce misleading or unsafe totals.
- **Files:** `backend/utils/priceSlabs.js`, `backend/models/Product.js`, `backend/routes/products.js`, `backend/routes/admin.js`, product/cart/checkout frontend pages, unit tests.
- **Change/how it works:** Shared backend validation checks ranges, overlaps, boundaries, and numeric values; price lookup rejects uncovered quantities. Frontend quantities and displayed pricing use the product's MOQ/pack rules.
- **Impact:** Backend validation remains authoritative rather than trusting client calculations.
- **Tests/result:** Unit tests for valid/invalid slabs and boundaries passed. Full API/database tests were not run.
- **Limitations:** Existing catalog data needs a staging audit before deployment; ensure data is corrected before write paths enforce the stricter rules.

### M-04 — Dashboard metrics

- **Original problem/root cause:** Dashboard totals mixed order states and could omit pending cancellation or count refunds inaccurately.
- **Files:** `backend/utils/dashboardMetrics.js`, `backend/routes/admin.js`, admin dashboard UI, unit tests.
- **Definitions:** Total orders counts stored orders; GMV/open request logic includes the documented eligible order states including cancellation-requested orders; active buyers counts active buyer accounts; total collected counts recorded paid payment legs and excludes amounts with confirmed processed refunds. Cancelled/returned amounts remain collected until a refund is actually processed.
- **Change/impact:** Centralizes calculations and exposes consistent definitions, reducing misleading dashboard interpretation.
- **Tests/result:** Unit metric cases passed. No production dataset or DB aggregate comparison was performed.
- **Limitations:** Definitions should be approved by the business owner and reconciled against accounting reports.

### M-05 — CSRF protection

- **Original problem/root cause:** Cookie-authenticated state-changing requests needed a defense against cross-site request forgery compatible with the frontend topology.
- **Files:** `backend/middleware/csrf.js`, `backend/server.js`, auth routes, `frontend/src/api/client.js`, tests, README.
- **Change/how it works:** Signed double-submit CSRF token is issued/validated for unsafe cookie-authenticated requests; the frontend client sends the token. Same-origin proxy assumptions are documented.
- **Impact:** Adds token validation alongside cookie attributes and origin controls.
- **Tests/result:** Pure signer and middleware unit cases passed. No browser/cookie deployment test was run.
- **Limitations:** Verify HTTPS, cookie domain/SameSite behavior, CORS origins, and login/logout behavior in the final deployment topology.

### M-06 — Proxy trust and backend exposure

- **Original problem/root cause:** Incorrect trust-proxy settings or directly exposed backend could allow spoofed client/protocol information.
- **Files:** `backend/server.js`, `docker-compose.yml`, `backend/middleware/security.js`, README.
- **Change/how it works:** Express trust depth is constrained for the documented single reverse-proxy hop; Compose does not publish the backend port directly. Forwarded IP handling is documented.
- **Impact:** Reduces spoofing surface when deployment matches the documented proxy chain.
- **Tests/result:** Config inspected; no Docker runtime or forwarded-header integration test (Docker unavailable).
- **Limitations:** Trust-hop count must match actual infrastructure; any direct ingress bypass invalidates the assumption.

### M-07 — Frontend Nginx security headers

- **Original problem/root cause:** Reverse proxy needed browser security headers without breaking Razorpay checkout or SPA routing.
- **Files:** `frontend/nginx.conf`, README.
- **Change/how it works:** Adds CSP directives for the app and Razorpay script/frame/API needs, content-type, frame, referrer, permissions, and HSTS max-age. HSTS omits includeSubDomains/preload and presumes TLS terminates upstream.
- **Impact:** Improves browser-side restrictions while limiting HSTS scope to the configured host.
- **Tests/result:** Config inspected; Nginx validation unavailable because `nginx` is not installed. CSP was not exercised in a browser.
- **Limitations:** Deploy only behind HTTPS; validate all checkout/asset origins and the generated headers in staging.

### M-08 — Buyer toggle handling

- **Original problem/root cause:** Toggle retries and UI failure states could produce duplicate/reversed activation changes or stale display state.
- **Files:** `backend/models/User.js`, `backend/routes/admin.js`, `frontend/src/pages/admin/AdminDashboard.jsx`, integration tests.
- **Change/how it works:** Admin uses an explicit PATCH activation command with a validated boolean. Backend checks admin authorization and buyer role, locks the row, and revokes token version only on active-to-inactive transition. UI has a busy state and reports request errors.
- **Impact:** Idempotent requests cannot toggle the state back on replay; deactivation invalidates existing token versions.
- **Tests/result:** Integration coverage added but skipped; frontend build passed.
- **Limitations:** End-to-end admin access and session revocation require runtime verification.

### M-09 — MOQ/pack-size quantity increments

- **Original problem/root cause:** Cart/product quantity controls could ignore per-product minimums and pack increments; client quantity could differ from backend inventory/totals.
- **Files:** `backend/utils/priceSlabs.js`, `backend/models/Product.js`, product/order routes, cart context, product cards/detail/list, cart/checkout pages, tests.
- **Change/how it works:** Product quantity validation enforces MOQ and increment rules on backend writes and uses consistent frontend increment/decrement behavior; inventory reservation aggregates quantities by product.
- **Impact:** Prevents unsupported quantities from reaching checkout and reduces stock math mismatch.
- **Tests/result:** Pure quantity unit tests passed. Order API/inventory integration tests skipped.
- **Limitations:** Verify existing cart payloads and imported catalog pack-size data in staging.

### M-10 — Checkout idempotency

- **Original problem/root cause:** Retries could create duplicate orders/reservations, and a client key could be replayed with a different payload.
- **Files:** `backend/utils/idempotency.js`, `backend/models/Order.js`, checkout route, `backend/config/db.js`, `frontend/src/pages/Checkout.jsx`, integration tests.
- **Change/how it works:** A unique buyer/key claim stores a canonical request hash, status, response/order reference, and expiry. Different payload reuse returns conflict; successful order and claim completion commit together with inventory reservation. Expired claims are deleted in batches; client key persists across refresh.
- **Impact:** Makes duplicate requests converge on one order and prevents key reuse for different carts.
- **Tests/result:** Unit hash/key tests passed; database uniqueness, concurrency, cleanup, and transaction tests were added but skipped.
- **Limitations:** Requires additive schema setup and database-backed concurrency validation before rollout.

## 3. Newly Discovered Bugs

| Severity | Bug/root cause | Affected files | Fix and verification | Remaining risk |
|---|---|---|---|---|
| High | Generic document saves could overwrite newer state after a stale read. | `backend/models/store.js` | Added `updated_at` compare-and-set and 409 stale-write response; DB integration case added, skipped. | Validate all critical update paths and conflict handling under PostgreSQL. |
| High | Cancellation/return could race with a verified balance capture, leaving the captured payment detached or changing fulfillment incorrectly. | `backend/models/Order.js`, order routes | Capture is recorded under row lock for permitted late capture states while fulfillment remains canceled/under review; integration case added, skipped. | Provider webhook/HTTP race needs staging test. |
| Medium | A replayed buyer activation toggle could reverse a prior operation. | User model/admin route/UI | Replaced toggle semantics with explicit boolean activation PATCH, lock and idempotent transition; integration case added, skipped. | Admin/session flow not run end-to-end. |
| Medium | Expired checkout idempotency claims could accumulate indefinitely. | `backend/models/Order.js`, `backend/server.js` | Added bounded batch expiry and hourly scheduled cleanup; integration case added, skipped. | Scheduler behavior in multi-instance runtime and DB load need observation. |
| Medium | Provider order response could be attached after the order intent/state changed during the external call. | `backend/models/Order.js`, `backend/routes/orders.js` | Attachment revalidates provider metadata and current order state under lock; stale response is not attached. Integration case added, skipped. | Timeout/reconciliation interactions need provider-backed test mode. |

## 4. Complete Change Inventory

The repository was already modified before this final review. The following inventory describes the current worktree changes reviewed in this pass; it does not claim every pre-existing line was authored during this pass.

### Backend models and database

- `backend/models/Order.js` — transaction-backed checkout claims, inventory reservations, payment intent/capture handling, cancellation/return, refunds, reconciliation, webhook transitions, and expiration helpers.
- `backend/models/store.js` — optimistic concurrency guard for generic document saves.
- `backend/models/Product.js` — product/price/quantity validation and inventory-related behavior.
- `backend/models/User.js` — buyer activation command and token-version transition.
- `backend/models/WebhookEvent.js` — durable event persistence, deduplication, processing, and retry state.
- `backend/config/db.js` — additive schema/index setup for checkout idempotency, webhook events, and supporting order state.

### Backend routes

- `backend/routes/orders.js` — checkout idempotency, payment start/resume/verification, durable webhook acceptance, order history, cancel/return operations.
- `backend/routes/admin.js` — admin authorization, metric definitions, buyer activation, refund intents, webhook/reconciliation operations, validation and rate limiting.
- `backend/routes/auth.js` — session/cookie/token revocation behavior and CSRF-compatible auth handling.
- `backend/routes/products.js` — validated product and pricing behavior.
- `backend/routes/reviews.js` — security/input handling adjustment.

### Backend middleware and utilities

- `backend/middleware/auth.js` — token version/status enforcement.
- `backend/middleware/security.js` — Helmet and security configuration including scoped HSTS policy.
- `backend/middleware/csrf.js` — signed double-submit CSRF token handling.
- `backend/utils/dashboardMetrics.js` — centralized dashboard calculations and state definitions.
- `backend/utils/idempotency.js` — canonical checkout request hashing/key support.
- `backend/utils/india.js` — payment amount split/calculation helpers.
- `backend/utils/priceSlabs.js` — pricing slab and product quantity validation.
- `backend/utils/gstCalculator.js`, `backend/utils/razorpay.js` — calculation/provider validation changes.
- `backend/server.js` — middleware topology, scheduled webhook/reservation/claim processing, shutdown cleanup.

### Tests

- `backend/test/remediation.test.js` — 8 pure unit tests for price slabs, payment split, quantity steps, dashboard definitions, idempotency hashing, and CSRF behavior.
- `backend/test/database.integration.test.js` — 7 isolated PostgreSQL integration tests for schema setup, checkout/payment concurrency and recovery, reservation/cancellation races, idempotency expiration, buyer state/stale saves, refunds and webhook replay.
- Integration suite requires explicit loopback TEST_DATABASE_URL, disposable opt-in, isolated random schema, and app database identity comparison. It was not run because required infrastructure was unavailable.

### Frontend

- `frontend/src/api/client.js` — CSRF header/cookie integration.
- `frontend/src/App.jsx`, `Navbar.jsx` — application/session behavior.
- `frontend/src/context/CartContext.jsx` — cart quantity and product rules.
- `frontend/src/components/ProductCard.jsx` — quantity controls.
- `frontend/src/pages/Cart.jsx`, `Categories.jsx`, `Home.jsx`, `ProductDetail.jsx`, `ProductList.jsx` — product quantity/pricing behavior.
- `frontend/src/pages/Checkout.jsx` — persistent checkout idempotency and payment state.
- `frontend/src/pages/MyOrders.jsx`, `OrderConfirmation.jsx`, `InvoicePage.jsx` — unpaid order recovery/history/payment state presentation.
- `frontend/src/pages/admin/AdminDashboard.jsx` — buyer state action, dashboard/refund administration states.
- `frontend/vite.config.js` — environment-aware backend port.

### Nginx, Docker, configuration, documentation

- `frontend/nginx.conf` — reverse proxy, SPA routing, and browser security headers/CSP.
- `docker-compose.yml` — internal backend exposure and proxy topology adjustments.
- `backend/.dockerignore` — excludes local-only content from backend build context.
- `backend/.env.example` — names required environment variables without credentials.
- `backend/package.json` — test script.
- `README.md` — environment, proxy, CSRF, schema and safe integration-test setup documentation.
- `backend/seed/seedData.js` — seed data adjustment; seed was not run.

Image/photo and SMTP/email paths were not intentionally modified.

## 5. Database and Payment Safety

- **Transactions/locking:** Critical order mutations use PostgreSQL transactions and row locks; inventory product locks are acquired in sorted ID order. Generic document save uses optimistic compare-and-set.
- **Checkout idempotency:** Buyer/key uniqueness, canonical payload hash, status/response/order references, expiry, and atomic order/reservation completion. A batch cleaner deletes expired claims.
- **Payment intent lifecycle:** Intent state is persisted before external provider operations; concurrent starts serialize; ambiguous results stay unresolved for reconciliation; provider response attachment validates order/amount/currency/receipt/current state.
- **Capture handling:** Signature and provider payment verification include expected amount; capture records reject association to a conflicting payment ID. Late capture during cancellation/return is retained for reconciliation without restoring fulfillment.
- **Refund lifecycle:** Refund intent legs are stored before provider calls; unresolved status prevents duplicate calls; amount is bounded by unrefunded captured legs; provider response/webhook/reconciliation update the persisted intent.
- **Webhook lifecycle:** Signature check precedes durable enqueue; duplicate event IDs are deduplicated; acknowledgment follows persistence; worker retries pending/failed events.
- **Reservations:** Stock is reserved transactionally, available stock subtracts reserved quantity, expiration cleanup is scheduled, and payment recovery validates reservation/order state.
- **Schema:** DB initialization adds supporting tables/indexes. Integration tests are designed to use an isolated schema and drop only that schema. No DDL was run against production or shared DB.
- **Unverified:** PostgreSQL behavior, constraints/index creation against the actual schema, lock contention, cleanup scheduling, provider timeouts, webhook retry, and reconciliation all require an isolated staging database and Razorpay test-mode credentials. No real payment credentials were read or reported.

## 6. Test Results

| Test | Result | Evidence | Notes |
|---|---|---|---|
| Backend unit tests | **Passed: 8** | `cd backend && npm test`; 15 total, 8 pass, 7 skip, 0 fail | Pure utility/middleware coverage. |
| Backend DB integration tests | **Skipped: 7** | Same test run; skip reason was missing safe test database | No PostgreSQL server/client, Docker runtime, or `TEST_DATABASE_URL` available. |
| Concurrency tests | **Skipped** | Integration cases implemented | No live isolated DB to execute row lock races. |
| Payment tests | **Partially passed / not runtime tested** | Pure split test passed; integration scenarios skipped | No Razorpay test-mode calls. |
| Refund tests | **Skipped** | DB integration cases implemented | Provider interactions not run. |
| Webhook tests | **Partially passed / not runtime tested** | CSRF/unit suite does not establish webhook HTTP runtime; DB event tests skipped | No signed webhook delivery test. |
| Authentication/authorization tests | **Partially tested** | CSRF pure middleware tests passed; DB activation test skipped | No end-to-end auth/admin runtime suite is configured. |
| Frontend tests | **Not available** | `frontend/package.json` defines no test script | No browser QA run. |
| Frontend production build | **Passed** | `cd frontend && npm run build`; Vite transformed 111 modules | Build output generated under ignored `frontend/dist`. |
| Syntax checks | **Passed** | `node --check` on changed backend/test files and Vite config | Does not establish runtime behavior. |
| Security dependency scan | **Passed with limitation** | `npm audit --offline --omit=dev --json` reported 0 vulnerabilities for backend and frontend | Offline cached advisory data only; not a live current advisory check. |
| Nginx configuration | **Blocked** | `nginx` executable unavailable | `nginx -t` not run. |
| Docker/Compose runtime | **Blocked** | Docker daemon/runtime unavailable | No container start or health check. |
| `git diff --check` | **Passed** | No whitespace errors reported | Worktree remains uncommitted. |
| Production/shared DB or real payment safety | **Not used** | Environment checked for test URL presence only; production values were not displayed | No DB connection, migration, seed, real payment/refund, commit, or deployment. |

No test result above should be interpreted as a full runtime verification.

## 7. Security Audit Results

- **Authorization:** Admin router is guarded by authentication and admin-role middleware; sensitive refund, buyer activation, reconciliation, and webhook-management routes are covered by that router boundary. Runtime authorization tests remain outstanding.
- **Authentication/session state:** Token version and active account checks support revocation/deactivation. Existing JWT/cookie configuration still needs verification with actual HTTPS deployment settings.
- **CSRF/CORS:** Signed double-submit mechanism is wired to the frontend API client; deployment assumes a documented same-origin reverse proxy. Browser-level validation is outstanding.
- **Payment/webhooks:** Payment amount/currency/provider metadata are checked; webhook signature validation precedes durable enqueue. Provider-specific integration remains untested.
- **SQL/data handling:** Queries are parameterized; transactional mutations and locks are used in critical paths. JSON document model and the full mutation call graph require DB-backed review/tests.
- **Proxy/TLS:** Trust depth is constrained and backend is not published in Compose; protection depends on the deployed proxy matching the documented topology. HSTS applies max-age without subdomain/preload flags and assumes TLS is enforced upstream.
- **Headers:** CSP allows required Razorpay integration origins; Nginx could not parse/test the config here. Browser compatibility is unverified.
- **Rate limiting/DoS:** Payment and refund/reconciliation sensitive operations have rate limits. Full route coverage and workload limits have not been stress tested.
- **Secrets:** No secrets were included in this report. `.env` contents were not printed. `.env.example` contains variable names/placeholders only. Dependency scan was offline and is not current assurance.
- **Residual security risks:** No live dependency advisory fetch, penetration test, browser CSRF/CSP test, proxy-header spoofing test, or auth endpoint runtime test was possible.

## 8. Production Deployment Checklist

### Verified and ready

- Frontend production build completes.
- Backend syntax checks and 8 pure unit tests pass.
- `git diff --check` passes.
- Test integration harness includes isolation guards and refuses non-loopback or non-disposable databases.

### Requires manual configuration

- Set required backend environment variables using secret management; do not reuse development credentials.
- Configure a dedicated production PostgreSQL database, backups, restore testing, monitoring, and migration/DDL rollout plan.
- Configure Razorpay live credentials and webhook secret in the provider and deployment secret store; validate amounts/currency and event subscriptions in staging first.
- Enforce HTTPS at the edge and confirm HSTS policy, cookie attributes, CORS/CSRF origins, host validation, and exact proxy hop count.
- Confirm Nginx CSP origins and route behavior against deployed assets and Razorpay checkout.
- Set monitoring/alerts for webhook backlog, unresolved payment/refund intents, reservation expiry failures, and database health.

### Requires runtime verification

- Start the full Compose topology in a staging environment and verify health checks, ports, forwarded headers, backend isolation, and graceful shutdown.
- Run all 7 DB integration tests against a newly created disposable loopback PostgreSQL database; preserve test logs and verify schema teardown.
- Exercise buyer/admin auth, CSRF, deactivation/revocation, checkout, inventory contention, payment capture, cancellation race, refund and webhook retry using mocks/Razorpay test mode.
- Run `nginx -t`, browser CSP/checkout tests, and current online dependency scan where network/tooling permits.
- Verify recovery procedures and accounting reconciliation against representative non-production data.

### Not ready

- Production rollout is blocked pending database-backed integration/concurrency verification and end-to-end staging validation of payment/webhook/refund recovery and deployment proxy configuration.

## 9. Remaining Issues

| Severity | Remaining issue | Risk/reason | Recommended action | Deployment blocked? |
|---|---|---|---|---|
| High | 7 PostgreSQL integration tests not executed. | Core locks, constraints, transaction boundaries, cleanup, and concurrent state transitions lack runtime evidence. | Provision disposable local/staging PostgreSQL, run full suite, inspect schema cleanup and results. | Yes |
| High | Razorpay test-mode payment/refund/webhook flows not executed. | Provider timeout, signature, retries, duplicate delivery, and reconciliation mapping unverified. | Run a controlled staging test-mode matrix without live credentials. | Yes |
| High | Docker/Nginx/proxy runtime not validated. | Container routing, forwarded-header assumptions, TLS/CSP/security headers may diverge. | Run Compose and `nginx -t`, then verify via browser/network in staging. | Yes |
| Medium | Auth/admin endpoints lack end-to-end runtime regression tests. | Unit tests do not prove role boundaries, cookies, token expiry/revocation, and CSRF across routes. | Add/run HTTP-level tests with isolated fixtures. | Yes for production sign-off |
| Medium | Offline dependency scan only. | Cached advisory metadata may miss current disclosures. | Run online audit/SCA when network is available and review remediation. | Yes for security sign-off |
| Medium | Full business regression/browser coverage is unavailable. | Cart, pricing, returns, invoices, and admin flows were not exercised in a browser. | Run staging smoke/regression checklist and correct any observed issues. | Yes |

## 10. Final Scorecard

| Area | Score | Basis |
|---|---:|---|
| Security | 6/10 | Improved CSRF, role enforcement, validation, proxy/header configuration; runtime and current dependency validation missing. |
| Payment reliability | 5/10 | Durable intent/webhook/reconciliation paths and unit coverage exist; provider/database failure tests not executed. |
| Order integrity | 6/10 | Row locks, stale-save detection, reservation and race handling implemented; DB concurrency unverified. |
| Database integrity | 5/10 | Additive schema and safeguards are present; no PostgreSQL server was available to validate them. |
| Concurrency safety | 5/10 | Critical paths use locking/CAS and tests are authored; execution evidence is absent. |
| Functional completeness | 6/10 | Major buyer/admin flows are implemented and frontend builds; no full runtime regression pass. |
| Test coverage | 5/10 | 8 unit tests pass and 7 integration tests are authored; integrations, browser tests, and HTTP auth tests did not run. |
| Deployment readiness | 3/10 | Build and syntax checks pass, but Docker/Nginx/runtime topology checks are blocked. |
| Overall production readiness | 4/10 | Material code hardening is in place, but critical runtime evidence is incomplete. |

## 11. Final Verdict

**NOT READY FOR PRODUCTION.** The code and unit-level checks show meaningful remediation, but the database-backed concurrency suite, provider test-mode matrix, authentication/authorization HTTP regression, and deployment/proxy runtime checks have not been executed. Complete those checks in an isolated staging environment before deployment approval.
