# FINORA — Smart Budget Tracking System

FINORA is an Angular + Express + Microsoft SQL Server application for personal finance in **EGP**. Users track income, expenses, monthly budgets, savings goals, reports, and notifications.

## Architecture

- `frontend/` — Angular 22 standalone app (router, reactive forms, HTTP interceptor, route guards, Chart.js)
- `backend/` — Express API: routes → controllers → services → repositories → SQL Server. JWT auth, parameterized `mssql`/`msnodesqlv8` queries, recurring scheduler
- `database/` — SQL Server schema (`BudgetTrackerDB`) plus additive migrations

Ownership is always taken from the verified JWT `sub` claim. Monetary values use `DECIMAL(19,2)`.

## 1. Database

1. Install SQL Server Express (Windows Authentication) and ODBC Driver 17 for SQL Server.
2. In SSMS, run `database/BudgetTrackerDB_SQLServer.sql`.
3. Run `database/migrations/001_password_reset_and_job_runs.sql`.
4. Optional demo data: `node --env-file=.env scripts/create-demo-user.js` from `backend/`, then run `database/FINORA_Demo_Seed.sql`. The seed does not insert passwords and skips rows that already exist. Default login is `demo@finora.local` / `DemoPass123!` unless `DEMO_PASSWORD` is set.

Example trusted connection:

```text
Driver={ODBC Driver 17 for SQL Server};Server=DESKTOP-4QSLVGF\SQLEXPRESS;Database=BudgetTrackerDB;Trusted_Connection=Yes;
```

## 2. Backend

```bash
cd backend
npm install
copy .env.example .env
```

Set `JWT_SECRET` and `DB_CONNECTION_STRING` in `.env`. Do not commit `.env`.

```bash
npm run dev
```

Health check: `http://localhost:5000/api/health`

API tests (server must be running):

```bash
node --env-file=.env scripts/api-test.js
```

## 3. Frontend

```bash
cd frontend
npm install
npm start
```

Open `http://localhost:4200`. Production build:

```bash
npm run build
```

API URL: `frontend/src/environments/environment.ts`.

## API endpoints

### Auth
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `POST /api/auth/forgot-password` returns 503 until `SMTP_HOST` and `SMTP_FROM` are set. Reset tokens are not created or logged without a delivery provider.
- `POST /api/auth/reset-password`

### Dashboard
- `GET /api/dashboard/summary`
- `GET /api/dashboard/trends`
- `GET /api/dashboard/spending-by-category`
- `GET /api/dashboard/recent-transactions`
- `GET /api/data` (legacy combined snapshot used by the original UI)

### Finance
- `GET|POST /api/expenses`, `GET|PUT|DELETE /api/expenses/:id`
- `GET|POST /api/income`, `GET|PUT|DELETE /api/income/:id`
- `GET|POST /api/budgets`, `PUT|DELETE /api/budgets/:id`
- `GET /api/categories`

### Goals
- `GET|POST /api/goals`
- `GET|PUT|DELETE /api/goals/:id`
- `POST /api/goals/:id/contributions`
- `GET /api/goals/:id/contributions`

### Reports
- `GET /api/reports/overview`
- `GET /api/reports/cash-flow`
- `GET /api/reports/categories`
- `GET /api/reports/budget-performance`
- `GET /api/reports/savings`
- `GET /api/reports/export.csv`
- `GET /api/reports/export.html` (escaped HTML for print-to-PDF)

### Settings / notifications
- `GET|PUT /api/settings/profile`
- `PUT /api/settings/password`
- `PUT /api/settings/preferences`
- `PUT /api/profile` (legacy combined profile + preferences)
- `GET /api/notifications`
- `PATCH /api/notifications/:id/read`
- `PATCH /api/notifications/read-all`
- `DELETE /api/notifications/:id`

## Recurring transactions

Creating an expense or income with `recurring: true` and `frequency` (`DAILY|WEEKLY|MONTHLY|YEARLY`) writes a schedule. A backend interval job generates due rows inside SQL transactions. Duplicate generation is blocked by unique indexes on `(Recurring*ID, date)`.

- `GET /api/recurring`
- `PUT /api/recurring/:kind/:id` edits name, amount, frequency, next date, and optional end date
- `PATCH /api/recurring/:kind/:id` with `{ "active": true|false }` pauses or resumes
- `DELETE /api/recurring/:kind/:id` archives the schedule
- `GET /api/recurring/runs` returns recent job history

## Security

- bcrypt password hashes
- JWT from `JWT_SECRET`
- Auth rate limiting
- Security headers and CORS limited to `CLIENT_ORIGIN`
- Parameterized SQL only
- Resource ownership checks
- Passwords and reset tokens are never returned in JSON
