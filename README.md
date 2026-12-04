# ReliefOps AI

ReliefOps AI is an AI operations command center for a flood relief response. The frontend includes the command center, message intelligence, five-day plan, conflicts and decisions, AI trace, and system health workspaces. The backend provides deterministic planning, SQLite persistence, provenance, and Google Gemini-assisted fact extraction.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL` to the backend base URL. Development-only mocks are enabled with `NEXT_PUBLIC_USE_MOCKS=true`; production always uses the API client.

To run the backend, copy `backend/.env.example` to `backend/.env`, set `GOOGLE_API_KEY`, then run:

```bash
cd backend
npm install
npm run build
npm start
```

The backend listens on `http://localhost:3001`. When `GOOGLE_API_KEY` is left as the placeholder, the explicit `mock-model` provider is used and traces are labeled accordingly.

## UI foundation

- Next.js App Router, React, TypeScript, Tailwind CSS, and Lucide React.
- Centralized semantic tokens in `tailwind.config.ts` and `app/globals.css`.
- Modular workspace views in `components/reliefops/` with a shared command-center shell in `components/dashboard.tsx`.
- Typed API client and operation services in `lib/api/`.
- Mock operational data is explicitly labeled in the footer and is intended only for interface development.

The page is responsive, supports a collapsible desktop sidebar, mobile navigation, real section navigation, TXT intake, single-message updates, export, trace inspection and health reporting. Live mode consumes the existing API contract and development mode is isolated behind the mock adapter.
