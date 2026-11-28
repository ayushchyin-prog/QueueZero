# QueueZero — Smart Campus Canteen Pre-Order, Digital Token & Real-Time Queue System

A full-stack campus canteen pre-ordering, digital token, QR verification, live kitchen queue, and analytics platform built with **React + TypeScript + Tailwind CSS + Framer Motion**, **Node.js + Express + Socket.IO**, **PostgreSQL + Prisma**, and an optional **Python FastAPI** demand forecasting microservice.

---

## Key Features

### Student Experience (`/menu`, `/cart`, `/checkout`, `/dashboard`, `/orders`, `/orders/:id/track`)
- **Smart Menu Browsing**: Filter by category, vegetarian-only toggle, availability, and debounced search.
- **Server-Verified Cart & Pricing**: Cart persistence with server-recalculated totals and 5% tax.
- **Atomic Pickup Slot Booking**: Slot capacity enforcement (`bookedCount < maxCapacity`) to prevent overbooking during peak hours.
- **Flexible Payment Modes**: Mock payment simulation (for local/hackathon demos), Cash at Counter, and Razorpay-ready adapter.
- **Digital Token & Signed QR Code**: Instant sequential tokens (`A101`, `A102`, ...) with HMAC-signed QR codes (no PII exposed).
- **Live Order Tracking**: Real-time timeline (`PLACED → RECEIVED → PREPARING → READY → COLLECTED`) and dynamic queue position / ETA over Socket.IO.
- **Rewards & Scratch Cards**: First-order rewards and gift scratch cards built into the checkout and dashboard flow.

### Public Now Serving Board (`/now-serving`)
- Zero-login kiosk/TV display showing active `READY` tokens and pickup counters in real time.

### Staff & Kitchen Operations (`/staff`, `/staff/kitchen`, `/staff/pickup`, `/staff/menu`, `/staff/inventory`, `/staff/waste`)
- **Kanban Queue Progression**: One-click transitions (`RECEIVED → PREPARING → READY`).
- **Kitchen Display System (KDS)**: Priority-sorted order queue for kitchen staff.
- **One-Time QR / Token Verification**: Blocks duplicate scans, expired tokens, and cancelled orders at pickup.
- **Live Menu & Inventory Sync**: Out-of-stock toggles with automatic item disabling when linked inventory reaches `0`.
- **Food Waste Logging**: Track waste by reason and view waste percentage analytics.

### Admin Portal & Analytics (`/admin/login`, `/admin`, `/analytics`)
- Dedicated admin/manager portal for canteen configuration, staff management, and operations oversight.
- Interactive **Recharts** dashboards for today's sales, 7-day revenue, peak hours, popular items, and tomorrow's demand forecast (powered by `apps/ai-service` when enabled, with built-in fallback).

---

## Monorepo Architecture

```text
smart-canteen/
├── apps/
│   ├── web/                 # React 18 + Vite + Tailwind + Framer Motion + TanStack Query + Recharts
│   ├── server/              # Express + TypeScript + Socket.IO + Prisma + JWT/RBAC + Vitest
│   └── ai-service/          # Optional Python FastAPI demand forecasting service
├── packages/
│   ├── database/            # Prisma Client singleton (@smart-canteen/database)
│   ├── shared/              # Order state machine, Socket.IO constants, role helpers (@smart-canteen/shared)
│   └── types/               # Shared TypeScript DTOs (@smart-canteen/types)
├── prisma/
│   ├── schema.prisma        # PostgreSQL schema
│   ├── migrations/          # Prisma SQL migrations
│   └── seed.ts              # Seed script (students, staff, manager, admin, menu, slots, orders)
├── scripts/
│   ├── local-pg.mjs         # Embedded PostgreSQL 18 launcher (no Docker required)
│   └── run-stack.mjs        # One-command launcher for PostgreSQL + API + Web
├── docker-compose.yml       # Full-stack Docker setup (Postgres, AI service, API, Web)
└── vercel.json              # Vercel build and rewrite configuration
```

---

## Prerequisites

- **Node.js** `>= 20.0.0` and **npm**
- *(Optional)* **Docker** if running via `docker compose` instead of the built-in embedded PostgreSQL
- *(Optional)* **Python 3.11+** if running `apps/ai-service` standalone

---

## Quick Start (Local Development)

### 1. Configure Environment

```bash
cp .env.example .env
```

> The default `.env.example` is preconfigured to work out of the box with `npm run db:local` / `npm run dev:stack`. Update `ADMIN_EMAIL` and `ADMIN_PASSWORD` as needed before seeding.

### 2. Install Dependencies & Initialize Database

```bash
npm install
npm run db:generate
```

Start the local embedded PostgreSQL database (or your own PostgreSQL / Docker instance):

```bash
npm run db:local
```

In a second terminal, apply migrations and seed the database:

```bash
npm run db:migrate
npm run db:seed
```

### 3. Run the Application

Run the full local stack (PostgreSQL + API + Vite Frontend) with one command:

```bash
npm run dev:stack
```

Or if PostgreSQL is already running, start just the API and Web servers:

```bash
npm run dev
```

- **Frontend (Web)**: `http://localhost:5173`
- **Now Serving Display**: `http://localhost:5173/now-serving`
- **Backend API**: `http://localhost:5000`
- **API Health Check**: `GET http://localhost:5000/health` → `{"status":"ok"}`

> **Windows PowerShell note**: If PowerShell blocks `npm.ps1` due to execution policy, use `npm.cmd` (e.g., `npm.cmd run dev:stack`).

---

## Development Demo Accounts

Seeded by `prisma/seed.ts` for local development only (**do not use in production**):

| Role | Email / Username | Password | Login Route |
| :--- | :--- | :--- | :--- |
| **Student** | `student1@campus.edu` | `CampusDevPassword!2026` | `/login` |
| **Staff** | `staff1@campus.edu` | `CampusDevPassword!2026` | `/login` |
| **Manager** | `manager@campus.edu` | `CampusDevPassword!2026` | `/login` or `/admin/login` |
| **Admin** | `ADMIN_EMAIL` in `.env` (default `ankit@campus.edu`) | `ADMIN_PASSWORD` in `.env` | `/admin/login` |

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev:stack` | Start embedded PostgreSQL, API server, and Vite frontend together |
| `npm run dev` | Start API server (`:5000`) and Vite frontend (`:5173`) concurrently |
| `npm run build` | Build `@smart-canteen/types`, `shared`, `database`, `server`, and `web` |
| `npm run start` | Run compiled production Express server (`apps/server/dist/index.js`) |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) across server and web |
| `npm run test` | Run Vitest unit & integration test suites (`server` and `web`) |
| `npm run db:local` | Start embedded PostgreSQL 18 on port `5432` |
| `npm run db:generate` | Generate Prisma Client from `prisma/schema.prisma` |
| `npm run db:migrate` | Apply Prisma migrations (`prisma migrate deploy`) |
| `npm run db:migrate:dev` | Create/apply development Prisma migrations |
| `npm run db:seed` | Seed sample campus canteen data |

---

## Docker & Deployment

### Docker Compose (Full Stack)

```bash
docker compose up --build
```

Services exposed:
- **Web**: `http://localhost:3000`
- **Server API**: `http://localhost:5000`
- **AI Forecasting Service**: `http://localhost:8000`
- **PostgreSQL**: `localhost:5432`

### Vercel

`vercel.json` deploys the Vite frontend and Express API as public services, with `/api/*` and `/health` routed to the API. The FastAPI forecasting service is internal and is reached by the API through Vercel's `AI_SERVICE_URL` service binding. Set your production `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`, and `CLIENT_URL` in the Vercel project environment variables.
