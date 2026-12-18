# Agri-Tech web portal (Next.js)

Buyer marketplace and administrator dashboard. Talks only to the Django API described in `../docs/API_CONTRACT.md`.

## Run

```bash
npm install
cp .env.example .env.local      # PowerShell: Copy-Item .env.example .env.local
npm run dev                     # http://localhost:3000
```
The backend must be running on the address in `NEXT_PUBLIC_API_URL` (default `http://localhost:8000/api/v1`).

## Check

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Pages

| Role | Page | Path |
|---|---|---|
| all | Login, register | `/login`, `/register` |
| buyer | Dashboard | `/dashboard` |
| buyer, admin | Marketplace with search, filters, sorting, pagination | `/marketplace` |
| buyer, admin | Listing details: photos, grade, origin, GPS, stock | `/marketplace/[id]` |
| admin | Dashboard, agent approval, batches (grade manually, publish) | `/admin`, `/admin/agents`, `/admin/batches` |
| all | Profile | `/profile` |

Field agents are refused by the portal and sent to the mobile app. Role checks in the browser only decide what is shown; the backend enforces every permission.

## Code layout

- `app/` pages (App Router). `(portal)/layout.tsx` holds the sidebar and the login/role guard.
- `lib/api.ts` fetch wrapper: JWT header, one automatic token refresh, the shared error format.
- `lib/auth.tsx` login state; `lib/types.ts` types matching the API contract; `lib/format.ts` money and dates.
- `components/` shared UI (cards, badges, loading, error and empty states), order tables and order detail.

Week 6 build: order, escrow and analytics pages are added in weeks 7–9.
