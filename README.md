# HealthMonitor

HealthMonitor is a modular healthcare appointment and follow-up manager. It provides patient booking, doctor consultations, administrative doctor scheduling, validated AI summaries, notification jobs, and Google Calendar synchronization.

## Stack

- React, Vite, TypeScript, Tailwind CSS
- Express, TypeScript, Zod
- PostgreSQL and Prisma
- Redis and BullMQ
- OpenAI, Nodemailer, and Google Calendar adapters

## Local setup

Prerequisites: Node.js 20+, Docker Desktop, and npm.

```powershell
docker compose up -d
npm install
npm install --prefix server
npm install --prefix client
npm run prisma:generate --prefix server
npm run prisma:push --prefix server
npm run seed
npm run dev
```

The application runs at `http://localhost:5173`. The API health endpoint is `http://localhost:5000/api/health`.

The Compose database uses port `5433`; keep `DATABASE_URL` in `server/.env` aligned with that port. Copy `.env.example` values into `server/.env` and replace integration placeholders before using live SMTP, OpenAI, or Google services.

## Workers

Run workers in separate terminals:

```powershell
npm run worker:notifications --prefix server
npm run worker:calendar --prefix server
```

## Demo accounts

- Admin: `admin@healthmonitor.com` / `Admin@123`
- Doctor: `sarah.jenkins@healthmonitor.com` / `Doctor@123`
- Patient: `patient.john@example.com` / `Patient@123`

Admin accounts are created through seed/protected setup, not public registration.

## Verification

```powershell
npm run build
npm test
```

The concurrency test proves that simultaneous requests cannot create two active appointments for the same doctor/date/start time. PostgreSQL owns the partial unique active-slot index through the Prisma migration in `server/prisma/migrations`.

## Features and current limitations

Appointment state is persisted in PostgreSQL. Holds expire after ten minutes, and booking, cancellation, rescheduling, and leave cancellation preserve database history. AI output is validated with Zod; source symptoms, clinical notes, and prescriptions remain available when AI is unavailable. Email and calendar work is asynchronous and retryable through BullMQ.

Live SMTP and Google Calendar operation require provider credentials and OAuth consent configuration. Automated tests use local fallbacks or mocks and do not claim live provider delivery.

Detailed design material is in `docs/architecture.md`, `docs/database.md`, `docs/booking-concurrency.md`, `docs/failure-handling.md`, `docs/llm-prompts.md`, and `docs/google-calendar.md`.
