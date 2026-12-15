<a name="readme-top"></a>

<div align="center">
  <h3><b>PaySplit</b></h3>
  <p>Automated salary-partitioning &amp; fintech ledger platform built as a responsive Web App + installable Mobile PWA powered by a NestJS OpenAPI backend.</p>
</div>

<!-- TABLE OF CONTENTS -->

# 📗 Table of Contents

- [📖 About the Project](#-about-the-project)
  - [🧭 Approach &amp; Architectural Choices](#-approach--architectural-choices)
  - [🛠 Tool-Choice Writeup](#-tool-choice-writeup)
  - [Key Features](#key-features)
  - [🚀 Live Demo &amp; Video Walkthrough](#-live-demo--video-walkthrough)
- [💻 Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Setup](#setup)
  - [Install](#install)
  - [Database Setup &amp; Migrations](#database-setup--migrations)
  - [How to Run](#how-to-run)
  - [Run Checks &amp; Tests](#run-checks--tests)
  - [Deployment](#deployment)
- [👥 Authors](#-authors)
- [🔭 Future Features](#-future-features)
- [🤝 Contributing](#-contributing)
- [⭐️ Show your support](#-show-your-support)
- [🙏 Acknowledgments](#-acknowledgments)
- [❓ FAQ](#-faq)
- [📝 License](#-license)

<!-- PROJECT DESCRIPTION -->

# 📖 PaySplit <a name="about-project"></a>

**PaySplit** automatically distributes confirmed incoming salary payments into internal goal-based **Wallets** and external **Beneficiaries** according to prioritized user-defined split rules, backed by a double-entry financial ledger and real sandbox integrations.

It ships both a responsive **Desktop Web App** and an installable **Mobile PWA** (`apps/web`) backed by an OpenAPI-documented NestJS modular monolith (`apps/api`). Initial launch targets **Nigeria** (BVN/NIN + facial liveness and Nigerian payment rails), using port-and-adapter abstractions designed for multi-region expansion. All third-party integrations run strictly in **free sandbox/test mode** (no real money, no live PII).

---

## 🧭 Approach & Architectural Choices <a name="approach"></a>

PaySplit was designed around **correctness under financial failure modes**, **zero contract drift between backend and frontend**, and **free-tier deployability without external infrastructure bloat**:

1. **Integer Minor-Unit Double-Entry Ledger (`BIGINT` Kobo/Cents):**
   All monetary balances and transfers are stored as exact integer minor units (`BIGINT`) rather than floating-point numbers, preventing rounding drift. Every salary receipt, wallet split, wallet-to-salary transfer, and beneficiary payout records balanced debit/credit entries with PostgreSQL row-level locks (`SELECT ... FOR UPDATE`) and database-enforced idempotency keys (`Idempotency-Key`) so webhook retries or duplicate clicks never double-credit or double-debit funds.
2. **Deterministic Priority Split Engine:**
   Active split rules evaluate deterministically in ascending `priority` (`1` highest to `10` lowest) with oldest-first tie-breaking. Percentages always compute against the original confirmed salary baseline, while rules that exceed remaining available funds are recorded transparently as `skipped_insufficient_funds` without stalling lower-priority rules; unallocated remainder stays safely in the salary collection account.
3. **Hexagonal Ports & Adapters for Sandboxes (Payments, KYC, Email):**
   Core domain services depend only on clean TypeScript interfaces (`PaymentProvider`, `VerificationProvider`, `EmailProvider`), allowing deterministic local/CI execution via `SandboxPaymentAdapter`, `SandboxNigeriaAdapter`, `SandboxInternationalAdapter`, and `ConsoleEmailAdapter`, while swapping cleanly via environment variables to live sandboxes: **Paystack** / **HePaid** (payments), **Dojah** (BVN/NIN + selfie liveness), and **ZeptoMail** / **Resend** (email OTP over HTTPS instead of SMTP ports blocked by free-tier hosts).
4. **Contract-First End-to-End Type Safety (`OpenAPI -> TypeScript`):**
   NestJS DTOs validated with `zod` (`nestjs-zod`) generate the canonical `apps/api/openapi.json` Swagger spec (`@nestjs/swagger`). `apps/web` generates `src/api/schema.d.ts` directly from that spec (`openapi-typescript`) and executes every request through a typed `openapi-fetch` client—catching API mismatches at compile time.
5. **PostgreSQL-Backed Background Worker (`pg-boss`):**
   Scheduled pay-cycle reminders, transfer status reconciliation, and monthly ledger summaries run on `pg-boss` directly inside PostgreSQL, avoiding the operational overhead and cost of provisioning a separate Redis cluster on free-tier hosting.
6. **Progressive Onboarding & Defense-in-Depth Security:**
   Email verification grants immediate access to explore the dashboard and create draft Wallets/Beneficiaries/rules, while `KycApprovedGuard` gates live virtual-account provisioning and financial execution until KYC + liveness passes. Customer and Admin sessions use isolated JWT secrets (`JWT_ACCESS_SECRET` vs. `ADMIN_JWT_ACCESS_SECRET`), passwords use Argon2id, sensitive PII (BVN/NIN/IDs) is encrypted at rest with AES-256-GCM (`PII_ENCRYPTION_KEY`), and Pino redacts tokens/secrets from structured logs.
7. **Unified Responsive Web + Mobile PWA UI:**
   A single React + Vite codebase serves both Figma's `1440px` Desktop web layout (`md+`) and `390px` Mobile PWA layout (`< md`) with an offline service worker (`vite-plugin-pwa`), avoiding code duplication across platforms.

---

## 🛠 Tool-Choice Writeup <a name="tool-choice"></a>

| Layer | Choices Used | Why Chosen |
| :--- | :--- | :--- |
| **Language** | **TypeScript** (`5.9`, strict mode across monorepo) | Prevents type mismatches across monetary math (`bigint` / minor-unit strings), state transitions, and API contracts. |
| **Monorepo & Package Manager** | **pnpm Workspaces** (`pnpm@11.22.0`) | Fast deterministic lockfile, strict dependency isolation, and native workspace filtering (`--filter @paysplit/api`, `--filter @paysplit/web`). |
| **Frontend Framework & Build** | **React 19** + **Vite 8** + **`vite-plugin-pwa`** | Instant HMR during Figma UI iteration, fast production bundling, and out-of-the-box PWA manifest + Workbox service worker generation. |
| **Styling & UI Primitives** | **Tailwind CSS v4** + **shadcn/ui** (`Radix Slot`) + **Lucide Icons** | Utility-first styling makes Figma-exact tokens (colors, gradients, radii, responsive desktop vs. mobile breakpoints) clean and composable without heavy CSS runtime overhead. |
| **Client State & API Layer** | **TanStack Query** + **`openapi-typescript`** + **`openapi-fetch`** | Caching/revalidation paired with zero-runtime-overhead TypeScript client generation directly from NestJS's OpenAPI schema. |
| **Backend Framework & Validation** | **NestJS v11** (Express 5) + **Zod** (`nestjs-zod`) + **`@nestjs/swagger`** | Clean modular dependency injection for financial domains, single-source Zod runtime validation + OpenAPI schema generation, and Express-compatible webhook raw-body verification. |
| **Database & ORM** | **PostgreSQL** + **Drizzle ORM** + **`drizzle-kit`** | ACID row-level locking (`SELECT ... FOR UPDATE`), relational constraints for double-entry bookkeeping, and SQL-transparent typed migrations with minimal ORM magic. |
| **Background Jobs & Security** | **`pg-boss`**, **Argon2id**, **AES-256-GCM**, **Helmet**, **Throttler**, **Pino** | Durable PostgreSQL job scheduling without Redis, memory-hard password hashing, field-level PII encryption, HTTP security headers, rate limiting, and structured PII-redacted logs. |
| **Sandbox Integrations** | **Paystack**, **HePaid**, **Dojah**, **ZeptoMail API**, **Resend API**, plus deterministic **Sandbox Adapters** | Covers Nigerian virtual accounts/payouts/webhooks, BVN/NIN + facial match KYC, and HTTPS transactional email delivery (avoiding Render's blocked outbound SMTP ports `465`/`587`) while keeping `pnpm test:e2e` 100% deterministic offline. |
| **Quality & Testing** | **Jest**, **Supertest**, **ESLint** (`typescript-eslint`, `jsx-a11y`, `react-hooks`), **Stylelint** | Full unit + integration/E2E coverage over ledger invariants and webhook replay safety, plus strict JS/TS/accessibility/CSS linting (`--max-warnings=0`). |
| **Hosting Platforms** | **Vercel** (`apps/web`), **Render** (`apps/api`), **Supabase** (PostgreSQL) | Zero-cost free tiers with automated PR preview/production deploys, HTTPS out of the box, and seamless CORS + managed Postgres SSL connectivity. |

### Key Features <a name="key-features"></a>

- **Regional KYC & Backend Eligibility Gating:** Email verification unlocks dashboard access and draft configuration of Wallets, Beneficiaries, and rules, while financial execution remains gated by `KycApprovedGuard` until Nigeria BVN/NIN + facial liveness (or international ID KYC) is approved.
- **Dedicated Salary Account & Deterministic Split Engine:** Eligible users receive a virtual salary collection account and configure fixed or percentage rules (`1–10` priority) plus manual **Run Now** execution previews.
- **Double-Entry Ledger, Receipts, Statements & Analytics:** Integer minor-unit accounting, idempotent transfers, downloadable JSON/PDF receipts, CSV/PDF account statements, real-time cash-flow analytics, notifications, and isolated Admin oversight endpoints.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LIVE DEMO -->

## 🚀 Live Demo & Video Walkthrough <a name="live-demo"></a>

- **Live App (Web & Mobile PWA):** [https://paysplit-one.vercel.app/](https://paysplit-one.vercel.app/)
- **Live Video Walkthrough:** <!-- Paste your Loom / YouTube / Google Drive demo video URL below -->
  `[Watch PaySplit Demo Video](ADD_YOUR_LIVE_VIDEO_LINK_HERE)`

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- GETTING STARTED -->

## 💻 Getting Started <a name="getting-started"></a>

### Prerequisites

- **Node.js** `>= 20` (tested on `v26.x`)
- **pnpm** `11.22.0` (`corepack enable` or `npm i -g pnpm@11.22.0`)
- **PostgreSQL** (local instance or managed database on Supabase / Neon)
- Optional free sandbox credentials in `apps/api/.env`: Paystack, HePaid, Dojah, ZeptoMail, and Resend (built-in deterministic sandbox adapters work immediately when `PAYMENT_PROVIDER=sandbox`, `KYC_NIGERIA_PROVIDER=sandbox`, and `EMAIL_PROVIDER=console`)

### Setup

Clone the repository and create local environment files from the templates:

```sh
git clone https://github.com/emarkees/paysplit.git
cd paysplit
cp .env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Update `apps/api/.env`:
- Set `DATABASE_URL` to your PostgreSQL connection string (`postgresql://postgres:postgres@localhost:5432/paysplit`).
- Set 32+ character secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `ADMIN_JWT_ACCESS_SECRET`.
- Set a 64-character hex string for `PII_ENCRYPTION_KEY`.
- Leave `PAYMENT_PROVIDER=sandbox`, `KYC_NIGERIA_PROVIDER=sandbox`, and `EMAIL_PROVIDER=console` for zero-config local development (email verification OTPs log directly to the API terminal).

Verify `apps/web/.env`:
- `VITE_API_BASE_URL=http://localhost:4000`

### Install

```sh
pnpm install
```

### Database Setup & Migrations

Apply all Drizzle SQL migrations against your PostgreSQL database:

```sh
pnpm --filter @paysplit/api db:migrate
```

*(Optional)* Seed an initial `super_admin` account:

```sh
SEED_ADMIN_EMAIL=admin@paysplit.local SEED_ADMIN_PASSWORD="StrongAdminPassword!123" pnpm --filter @paysplit/api db:seed-admin
```

*(If modifying schema files under `apps/api/src/db/schema/`, generate a new migration with `pnpm --filter @paysplit/api db:generate`.)*

### How to Run

Start the NestJS API server (`http://localhost:4000`, Swagger UI at `http://localhost:4000/docs`) and React + Vite PWA frontend (`http://localhost:5173`) in separate terminals:

```sh
# Terminal 1 — Backend API + pg-boss worker
pnpm dev:api

# Terminal 2 — Web & Mobile PWA client
pnpm dev:web
```

Regenerate the canonical OpenAPI schema and frontend TypeScript client types after backend DTO/route changes:

```sh
pnpm --filter @paysplit/api openapi:export
pnpm --filter @paysplit/web gen:api
```

### Run Checks & Tests

```sh
# Lint JS/TS (--max-warnings=0) and CSS
pnpm lint

# Workspace TypeScript typecheck
pnpm typecheck

# Full workspace build (NestJS dist + Vite PWA bundle)
pnpm build

# Unit tests
pnpm test

# Backend E2E test suite
pnpm test:e2e
```

### Deployment

Production / staging free-tier architecture:

- **Database:** [Supabase](https://supabase.com/) (managed PostgreSQL with SSL)
- **Backend API & `pg-boss` Worker (`apps/api`):** [Render](https://render.com/) Web Service
  - Build command: `pnpm install && pnpm --filter @paysplit/api build`
  - Start command: `pnpm --filter @paysplit/api db:migrate && pnpm --filter @paysplit/api start:prod`
  - Health check path: `/api/v1/health`
  - Email delivery: Uses HTTPS **ZeptoMail API v1.1** (`EMAIL_PROVIDER=zeptomail`) or **Resend** (`EMAIL_PROVIDER=resend`) to avoid free-tier outbound SMTP port blocks (`465`/`587`).
- **Frontend Web & Mobile PWA (`apps/web`):** [Vercel](https://vercel.com/) (`https://paysplit-one.vercel.app/`)
  - Set `VITE_API_BASE_URL` to the deployed Render API URL and add the Vercel origin to `CORS_ORIGINS` and `APP_WEB_URL` on Render.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- AUTHORS -->

## 👥 Authors <a name="authors"></a>

👤 **Adeyemi Olusola**

- GitHub: [@emarkees](https://github.com/emarkees)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- FUTURE FEATURES -->

## 🔭 Future Features <a name="future-features"></a>

Items outside v1 scope or pending production confirmation:

- [ ] **Admin Portal UI Screens:** Dedicated web interface views consuming the already-implemented isolated Admin JWT & governance endpoints.
- [ ] **Additional Regional Adapters:** Multi-country `VerificationProvider` and `PaymentProvider` implementations beyond the initial Nigeria sandbox suite.
- [ ] **Expanded Funding & Schedules (Post-v1):** Linking existing personal bank accounts as alternative salary sources, non-salary inflow splitting, manual external Wallet funding, and non-monthly schedules.
- [ ] **Production Provider Finalization (PRD §14):** Confirming live virtual account providers, salary-credit classification rules, and statement branding specs.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTRIBUTING -->

## 🤝 Contributing <a name="contributing"></a>

Contributions, issues, and feature requests are welcome!

Feel free to check the [issues page](../../issues/).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- SUPPORT -->

## ⭐️ Show your support <a name="support"></a>

If you find this project helpful, please give it a ⭐️!

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- ACKNOWLEDGEMENTS -->

## 🙏 Acknowledgments <a name="acknowledgements"></a>

- [Talent Nation](https://build.talentnation.ai) for the PaySplit practical project scope and product requirements framework.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- FAQ -->

## ❓ FAQ <a name="faq"></a>

- **Does PaySplit move real money or use live user PII?**

  - No. All payment, virtual account, KYC, liveness, and email integrations run strictly in provider sandbox/test modes.

- **Does setting an expected salary date automatically trigger a split?**

  - No. The expected monthly salary date (`1–31`) is an informational planning estimate only. Automatic splits run only after a qualifying salary payment is confirmed and available.

- **What happens if remaining salary is less than a rule's requested amount?**

  - PaySplit evaluates active rules in ascending priority order (`1` highest to `10` lowest) against remaining available funds. If a rule cannot be funded in full, it is recorded as `Skipped — Insufficient Funds` rather than partially executed, evaluation continues for lower-priority rules, and any remaining balance stays in the salary collection account.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LICENSE -->

## 📝 License <a name="license"></a>

This project is [MIT](./LICENSE) licensed.

<p align="right">(<a href="#readme-top">back to top</a>)</p>
