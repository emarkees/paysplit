<a name="readme-top"></a>

<div align="center">
  <h3><b>PaySplit</b></h3>
  <p>A fintech salary-allocation platform built to PaySplit PRD (v1.2) and Talent Nation Scope (v0.1)</p>
</div>

<!-- TABLE OF CONTENTS -->

# 📗 Table of Contents

- [📖 About the Project](#-about-the-project)
  - [🛠 Built With](#-built-with)
    - [Tech Stack](#tech-stack)
    - [Key Features](#key-features)
  - [🚀 Live Demo](#-live-demo)
- [💻 Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Setup](#setup)
  - [Install](#install)
  - [Database Setup & Migrations](#database-setup--migrations)
  - [Usage](#usage)
  - [Run tests](#run-tests)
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

It includes a customer-facing web/PWA application and a separate Admin Dashboard, powered by a single OpenAPI-documented NestJS backend (`apps/api`). Initial launch targets **Nigeria** (BVN/NIN + liveness and Nigerian payment rails), with provider-agnostic ports designed for regional expansion. All third-party integrations run strictly in **free sandbox/test mode** (no real money, no live PII).

## 🛠 Built With <a name="built-with"></a>

### Tech Stack <a name="tech-stack"></a>

<details>
  <summary>Client (apps/web — Scaffolded, PWA Ready)</summary>
  <ul>
    <li><a href="https://react.dev/">React</a> + <a href="https://vitejs.dev/">Vite</a> (<a href="https://www.typescriptlang.org/">TypeScript</a>)</li>
    <li><a href="https://tailwindcss.com/">Tailwind CSS v4</a> + <a href="https://ui.shadcn.com/">shadcn/ui</a></li>
    <li><a href="https://tanstack.com/query">TanStack Query</a> + <code>openapi-fetch</code> / <code>openapi-typescript</code></li>
    <li><a href="https://vite-pwa-org.netlify.app/">vite-plugin-pwa</a> (Progressive Web App manifest &amp; service worker)</li>
  </ul>
</details>

<details>
  <summary>Server (apps/api — Implemented)</summary>
  <ul>
    <li><a href="https://nestjs.com/">NestJS v11</a> (TypeScript modular monolith + OpenAPI via <code>@nestjs/swagger</code> &amp; <code>nestjs-zod</code>)</li>
    <li><a href="https://orm.drizzle.team/">Drizzle ORM</a> + <a href="https://github.com/timgit/pg-boss">pg-boss</a> (pay-cycle reminders, transfer reconciliation, and monthly summaries)</li>
    <li>Helmet, strict CORS allowlist, Argon2id hashing, AES-256-GCM PII encryption, Pino PII redaction, and rate limiting</li>
  </ul>
</details>

<details>
  <summary>Database</summary>
  <ul>
    <li><a href="https://www.postgresql.org/">PostgreSQL</a> (22-table schema with <code>BIGINT</code> minor-unit double-entry ledger, row-level locking, and idempotency constraints)</li>
  </ul>
</details>

<details>
  <summary>Sandbox Integrations (Provider-Agnostic Ports)</summary>
  <ul>
    <li><strong>Payments (<code>PaymentProvider</code> port):</strong> <code>SandboxPaymentAdapter</code> &amp; <code>PaystackPaymentAdapter</code> (virtual accounts / pay-in, bank lookup, transfers, HMAC webhooks)</li>
    <li><strong>KYC &amp; Liveness (<code>VerificationProvider</code> port):</strong> <code>SandboxNigeriaAdapter</code>, <code>SandboxInternationalAdapter</code> &amp; <code>DojahNigeriaAdapter</code> (BVN or NIN + liveness + HMAC webhooks)</li>
    <li><strong>Notifications (<code>EmailProvider</code> port):</strong> <code>ConsoleEmailAdapter</code> &amp; <code>ResendEmailAdapter</code></li>
  </ul>
</details>

### Key Features <a name="key-features"></a>

- **Regional KYC & Backend Eligibility Gating:** Email verification unlocks dashboard access and draft configuration of Wallets, Beneficiaries, and rules, while restricted financial actions remain blocked on the backend (`KycApprovedGuard`) until Nigeria BVN/NIN + liveness (or international KYC) is approved.
- **Dedicated Salary Account & Deterministic Split Engine:** Eligible users receive a virtual salary collection account and can set an expected monthly salary date (`1–31`, informational only). Confirmed salary arrivals and manual **Run Now** triggers evaluate active rules in priority order (`1–10`, oldest-first tie-breaker), with at most one fixed-amount or percentage rule per destination (percentages always use the original confirmed salary amount). Rules exceeding remaining funds are recorded as `skipped_insufficient_funds`, and unallocated remainder stays in the salary account.
- **Double-Entry Ledger, Reconciliation & Admin Portal:** Integer minor-unit accounting (`kobo`/`cents`), idempotent transfers with `pg-boss` webhook/status reconciliation, downloadable JSON/PDF receipts, CSV/PDF statements, JSON data export, deduplicated notifications, and an isolated Admin Dashboard for user/KYC inspection and test salary pay-ins.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LIVE DEMO -->

## 🚀 Live Demo <a name="live-demo"></a>

- Deployment pending — configure Render (API), Neon/Supabase (PostgreSQL), and Vercel/Render Static Site (Web).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- GETTING STARTED -->

## 💻 Getting Started <a name="getting-started"></a>

### Prerequisites

- **Node.js** `>= 20` (tested on `v26.5.0`)
- **pnpm** (`11.22.0`)
- **PostgreSQL** (local PostgreSQL or free-tier managed instance on Neon / Supabase)
- Optional free sandbox credentials: Paystack, Dojah, and Resend (built-in deterministic sandbox adapters work out of the box when `PAYMENT_PROVIDER=sandbox`, `KYC_NIGERIA_PROVIDER=sandbox`, `EMAIL_PROVIDER=console`)

### Setup

Clone this repository and configure environment variables:

```sh
git clone https://github.com/emarkees/paysplit.git
cd paysplit
cp .env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Update `apps/api/.env` with your `DATABASE_URL` and 32+ character JWT secrets / 64-hex-char `PII_ENCRYPTION_KEY`.

### Install

```sh
pnpm install
```

### Database Setup & Migrations

Run Drizzle migrations against your PostgreSQL database:

```sh
pnpm --filter @paysplit/api db:migrate
```

*(Optional)* Seed an initial `super_admin` user:

```sh
SEED_ADMIN_EMAIL=admin@paysplit.local SEED_ADMIN_PASSWORD="StrongAdminPassword!123" pnpm --filter @paysplit/api db:seed-admin
```

*(If modifying schema files under `apps/api/src/db/schema/`, generate a new migration with `pnpm --filter @paysplit/api db:generate`.)*

### Usage

Start the backend API (`http://localhost:4000`, Swagger/OpenAPI at `http://localhost:4000/docs`):

```sh
pnpm dev:api
```

Start the React + Vite PWA frontend (`http://localhost:5173`):

```sh
pnpm dev:web
```

Export the canonical OpenAPI schema and regenerate frontend TypeScript types:

```sh
pnpm --filter @paysplit/api openapi:export
pnpm --filter @paysplit/web gen:api
```

### Run tests

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:e2e
```

### Deployment

Recommended free-tier hosting architecture:

- **Database:** [Neon](https://neon.tech/) or [Supabase](https://supabase.com/) (PostgreSQL)
- **Backend API & `pg-boss` Worker (`apps/api`):** [Render](https://render.com/) Web Service
  - Build command: `pnpm install && pnpm --filter @paysplit/api build`
  - Start command: `pnpm --filter @paysplit/api db:migrate && pnpm --filter @paysplit/api start:prod`
  - Health check path: `/api/v1/health` (or `/api/v1/health/ready`)
- **Frontend PWA (`apps/web`):** [Vercel](https://vercel.com/) or Render Static Site (set `VITE_API_BASE_URL` to your deployed Render API URL and add the frontend URL to `CORS_ORIGINS` and `APP_WEB_URL` on Render)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- AUTHORS -->

## 👥 Authors <a name="authors"></a>

👤 **Adeyemi Olusola**

- GitHub: [@emarkees](https://github.com/emarkees)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- FUTURE FEATURES -->

## 🔭 Future Features <a name="future-features"></a>

Items outside v1 scope or pending production confirmation:

- [ ] **Figma UI Implementation:** Full customer onboarding/KYC, dashboard, Wallets, Beneficiaries, split rules/Run Now, receipts/statements, and Admin Portal screens.
- [ ] **International KYC & Payment Adapters:** Additional regional `VerificationProvider` and `PaymentProvider` adapters beyond the initial Nigeria launch.
- [ ] **Mobile Application:** Native/cross-platform mobile client consuming the canonical OpenAPI backend.
- [ ] **Expanded Funding & Schedules (Post-v1):** Linking existing personal bank accounts as alternative salary sources, non-salary inflow splitting, manual external Wallet funding, and non-monthly schedules.
- [ ] **Production Provider Finalization (PRD §14):** Confirming production virtual account providers, salary-credit identification rules, Wallet-to-salary-account movement support/fees, and statement specifications.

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

- [Talent Nation](https://build.talentnation.ai) for the PaySplit assessment scope and product requirements framework.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- FAQ -->

## ❓ FAQ <a name="faq"></a>

- **Does PaySplit move real money or use live user PII?**

  - No. All payment, virtual account, KYC, liveness, and email integrations run strictly in provider sandbox/test modes.

- **Does setting an expected salary date automatically trigger a split?**

  - No. The expected monthly salary date (`1–31`) is an informational planning estimate only. Automatic splits run only after a qualifying salary payment is confirmed and available.

- **What happens if remaining salary is less than a rule's requested amount?**

  - PaySplit evaluates active rules in ascending priority order (`1` highest to `10` lowest) against remaining available funds. If a rule cannot be funded in full, it is skipped (`Skipped — Insufficient Funds`) rather than partially executed, evaluation continues for lower-priority rules, and any remaining balance stays in the salary collection account.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LICENSE -->

## 📝 License <a name="license"></a>

This project is [MIT](./LICENSE) licensed.

<p align="right">(<a href="#readme-top">back to top</a>)</p>
