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

It includes a customer-facing web application and a separate Admin Dashboard, powered by a single OpenAPI-documented backend. Initial launch targets **Nigeria** (BVN/NIN + liveness and Nigerian payment rails), with provider-agnostic interfaces designed for regional expansion. All third-party integrations run strictly in **free sandbox/test mode** (no real money, no live PII).

## 🛠 Built With <a name="built-with"></a>

### Tech Stack <a name="tech-stack"></a>

<details>
  <summary>Client (Planned)</summary>
  <ul>
    <li><a href="https://react.dev/">React</a> + <a href="https://vitejs.dev/">Vite</a> (<a href="https://www.typescriptlang.org/">TypeScript</a>)</li>
    <li><a href="https://tailwindcss.com/">Tailwind CSS</a> + <a href="https://ui.shadcn.com/">shadcn/ui</a></li>
  </ul>
</details>

<details>
  <summary>Server (Planned)</summary>
  <ul>
    <li><a href="https://nestjs.com/">NestJS</a> (TypeScript modular monolith + OpenAPI via <code>@nestjs/swagger</code>)</li>
    <li><a href="https://github.com/timgit/pg-boss">pg-boss</a> (pay-cycle scheduling, webhook reconciliation, and async jobs)</li>
  </ul>
</details>

<details>
  <summary>Database (Planned)</summary>
  <ul>
    <li><a href="https://www.postgresql.org/">PostgreSQL</a> (double-entry ledger with <code>BIGINT</code> minor units, row-level locking, and idempotency constraints)</li>
  </ul>
</details>

<details>
  <summary>Sandbox Integrations (Nigeria Track — Provider-Agnostic Ports)</summary>
  <ul>
    <li><strong>Payments (<code>PaymentProvider</code> port):</strong> Paystack sandbox (virtual accounts / pay-in, bank account lookup, transfers, webhooks)</li>
    <li><strong>KYC &amp; Liveness (<code>VerificationProvider</code> port):</strong> Dojah, Smile ID, or Prembly sandbox (BVN or NIN + liveness; exact provider TBD during setup)</li>
    <li><strong>Notifications &amp; Observability:</strong> Free-tier transactional email sandbox + structured logging / Sentry</li>
  </ul>
</details>

### Key Features <a name="key-features"></a>

- **Regional KYC & Backend Eligibility Gating:** Email verification unlocks dashboard access and draft configuration of Wallets, Beneficiaries, and rules, while restricted financial actions remain blocked on the backend until Nigeria BVN/NIN + liveness (or configured international KYC) is approved.
- **Dedicated Salary Account & Deterministic Split Engine:** Each eligible user gets a virtual salary collection account and can set an expected monthly salary date (`1–31`, informational only). Confirmed salary arrivals (and manual **Run Now** triggers) evaluate active rules in priority order (`1–10`, oldest-first tie-breaker), with a maximum of one fixed-amount or percentage rule per destination (percentages always use the original confirmed salary amount). Rules exceeding remaining funds are recorded as `Skipped — Insufficient Funds`, and unallocated remainder stays in the salary account.
- **Double-Entry Ledger, Reconciliation & Admin Portal:** Integer minor-unit accounting (`kobo`/`cents`), idempotent transfers with webhook reconciliation, downloadable receipts, CSV/PDF statements, transactional emails, and a separate Admin Dashboard for user/KYC inspection and isolated test salary pay-ins.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LIVE DEMO -->

## 🚀 Live Demo <a name="live-demo"></a>

- Deployment pending — the repository is currently at the documentation/pre-scaffolding stage.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- GETTING STARTED -->

## 💻 Getting Started <a name="getting-started"></a>

> **Repository Status:** This repository currently contains project documentation and [LICENSE](./LICENSE). Application code (`apps/api`, `apps/web`) has not been scaffolded yet, so install, run, and test commands will be added once the workspace packages are created.

### Prerequisites

To build and run the planned full-stack workspace, you will need:

- Node.js (LTS) and a package manager (`pnpm` or `npm`)
- PostgreSQL (local or free-tier managed instance such as Neon or Supabase)
- Free sandbox accounts for Paystack, a Nigeria KYC/liveness provider (Dojah, Smile ID, or Prembly), and a transactional email provider

### Setup

Clone this repository to your desired folder:

```sh
git clone https://github.com/emarkees/paysplit.git
cd paysplit
```

### Install

_Pending project scaffolding (`apps/api` and `apps/web`)._

### Usage

_Pending project scaffolding. Once scaffolded, the NestJS backend will expose the OpenAPI specification consumed by the React + Vite frontend._

### Run tests

_Pending project scaffolding._

### Deployment

Target free-tier deployment architecture (Scope Appendix A):

- **Frontend:** Vercel or Netlify
- **Backend API & Worker:** Render or Railway
- **Database:** Neon or Supabase (PostgreSQL)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- AUTHORS -->

## 👥 Authors <a name="authors"></a>

👤 **Adeyemi Olusola**

- GitHub: [@emarkees](https://github.com/emarkees)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- FUTURE FEATURES -->

## 🔭 Future Features <a name="future-features"></a>

Items outside v1 scope or pending production confirmation:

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
