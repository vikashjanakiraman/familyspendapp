# FamilySpend — Multi-User Group Expense & Spending Analytics App

FamilySpend is a mobile-first, multi-group expense management application designed for families, households, roommates, couples, and travel groups.

## Key Features

- **Authentication & Accounts**: Email/password registration, sign in/out, password reset flow, and profile management (`src/app/api/auth/*`).
- **Multi-Group Isolation**: Create multiple groups (`INR` default + multi-currency support), invite members via shareable invite links or email invitations, manage admin/member roles, leave groups, and enforce strict backend group membership checks on every API route.
- **Fast Expense Capture**: Record expenses in seconds with smart defaults (remembers last-used category & payment mode), separate **Paid by** vs **Entered by**, custom group-level categories, and optional receipt attachments.
- **Receipt Upload & Item-Level Tracking**: Upload/photograph bills (`uploads/receipts/`, authenticated image serving via `/api/receipts/[receiptId]/image`), add itemized lines (`quantity`, `unit`, `unit_price`, `total_price`, per-item `category`), flag bill-vs-items discrepancies, and prevent double-counting in all reports.
- **Reports & Spending Alerts**: Monthly overview, category breakdown, 6-month trend, payment-mode analysis, member-wise paid/entered contribution, daily & weekly Recharts trends, and automatic month-on-month **Spending Increase Alerts** (`> 20%` and `>= ₹500` comparing equivalent elapsed days when a previous-month baseline exists).
- **Supabase Ready**: Includes a complete PostgreSQL + Supabase Auth + RLS migration in [001_init.sql](file:///Users/vikashjanakiraman/expense_tracker/supabase/migrations/001_init.sql).

## Getting Started (Local)

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The SQLite database is automatically created at `data/familyspend.db` and receipt files are stored in `uploads/receipts/`.

## Mobile App & Access From Anywhere

FamilySpend is a **Progressive Web App (PWA)** with a web manifest, app icons, and service worker, so it can be installed directly onto iPhone (Safari → **Share → Add to Home Screen**) or Android (Chrome → **Install App**).

- **Zero-signup HTTPS access from your Mac:**
  ```bash
  brew install cloudflared
  cloudflared tunnel --url http://localhost:3000
  ```
  Open the generated `https://*.trycloudflare.com` link on your phone anywhere.
- **24/7 Cloud Hosting (Free Tier — Vercel + Supabase):**
  1. Create a free project on [Supabase](https://supabase.com), open **SQL Editor**, and run [001_init.sql](file:///Users/vikashjanakiraman/expense_tracker/supabase/migrations/001_init.sql).
  2. Copy your Supabase **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`) and **service_role key** (`SUPABASE_SERVICE_ROLE_KEY`) from **Project Settings → API** (see [.env.example](file:///Users/vikashjanakiraman/expense_tracker/.env.example)).
  3. Push this folder to GitHub and import it on [Vercel](https://vercel.com) (or run `npx vercel --prod`), adding those two environment variables in Vercel Project Settings.
- **Alternative Container Hosting:** Use the included [Dockerfile](file:///Users/vikashjanakiraman/expense_tracker/Dockerfile) and [render.yaml](file:///Users/vikashjanakiraman/expense_tracker/render.yaml) with a persistent `/data` volume.

## Running Tests & Build

```bash
npm run build
npm run test:e2e
```
