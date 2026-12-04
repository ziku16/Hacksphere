# ReliefOps AI

ReliefOps AI is a frontend-only operations control center for a flood relief response. The current screen is the overview shell and design-system foundation for the Hacksphere 2026 build.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL` to the backend base URL. Development-only mocks are enabled with `NEXT_PUBLIC_USE_MOCKS=true`; production always uses the API client.

## UI foundation

- Next.js App Router, React, TypeScript, Tailwind CSS, and Lucide React.
- Centralized semantic tokens in `tailwind.config.ts` and `app/globals.css`.
- Reusable dashboard primitives in `components/dashboard.tsx`.
- Typed API client and operation services in `lib/api/`.
- Mock operational data is explicitly labeled in the footer and is intended only for interface development.

The page is responsive, supports a collapsible desktop sidebar, mobile navigation, overview / five-day plan tabs, and a notification popover. Backend wiring and live data are intentionally out of scope for this pass.
