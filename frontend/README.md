# Booking Platform — Web

The React frontend for the booking platform. It talks to the NestJS gateway through a small typed API layer and can run fully against MSW fixtures for UI work.

![Resource detail with availability picker](docs/resource-detail.png)

## Stack

- React 19 + TypeScript (strict) + Vite
- React Router data router
- TanStack Query for server state
- Zustand for the session and theme
- React Hook Form + Zod for forms and validation
- Tailwind CSS with CSS-variable design tokens (light/dark)
- Radix Dialog for accessible modal/drawer primitives
- GSAP + `@gsap/react` for purposeful motion
- Luxon for timezone and DST-safe formatting
- MSW for mock mode; Vitest + Testing Library for component tests; Playwright for flows

## Run

```bash
npm ci
npm run dev          # http://localhost:5173, proxies /api -> http://localhost:3000
```

Mock mode (no backend required):

```bash
VITE_USE_MOCKS=true npm run dev
```

Demo accounts: `demo@example.com / demo1234`, `admin@example.com / admin1234`.

## Routes

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Landing, how it works, featured resources |
| `/resources` | Public | Search + type filters |
| `/resources/:id?date&slot` | Public | Availability picker, summary and confirm |
| `/login`, `/register` | Guest | Auth with `next` return path |
| `/bookings/:id/confirmed` | User | Ticket + honest email timeline |
| `/me/bookings` | User | Upcoming/past, cancel, reschedule |
| `/admin` | Admin | KPI dashboard |
| `/admin/resources` | Admin | Create, pause, reactivate |
| `/admin/bookings` | Admin | All bookings, filter, cancel |
| `*` | Public | Animated 404 |

The selected date and slot live in the URL, so they survive refresh and the login redirect.

## Auth model

- Access token lives only in module memory (`src/lib/api/client.ts`), never `localStorage`.
- Refresh token is an `httpOnly` cookie set by the gateway; requests use `credentials: 'include'`.
- Boot calls `/auth/refresh` then `/auth/me`; protected routes wait for that restore.
- Concurrent `401`s share one refresh promise (single-flight) and retry once.
- Logout clears the cookie and wipes the query cache.

## API layer

`src/lib/api/client.ts` exposes `apiRequest<T>()` with typed `AppError` mapping. Feature modules own their endpoints:

- `auth.ts`, `resources.ts`, `bookings.ts`, `admin.ts`
- Query keys are centralised per feature (`resourceKeys`, `bookingKeys`, `adminKeys`).

Types in `src/lib/api/types.ts` mirror `backend/libs/contracts`. Generate them from OpenAPI once the gateway exposes Swagger.

## Motion

Motion is loaded once in `src/lib/motion/gsap.ts` and used through `useGSAP` with scoped selectors:

- landing hero timeline + scroll reveals
- staggered resource cards
- slot enter and conflict shake
- confirm button pending → success state
- route page transition
- shared `prefers-reduced-motion` handling in `usePrefersReducedMotion`, `useReveal`, `useStaggerIn`

Animations never delay the click path: the confirm mutation drives state, animation only reflects it.

## Tests

```bash
npm run typecheck
npm test                    # 28 unit/component tests
npm run build
npm run test:e2e            # Playwright, starts Vite in mock mode
```

Playwright uses the installed Chrome locally (`channel: 'chrome'`). On CI, install Chromium and remove/override the channel.

Covered by unit/component tests:

- timezone formatting and DST repeated hour
- Zod login/register schemas
- API error mapping
- slot grouping, duration, accessible labels
- SlotGrid keyboard navigation and empty state
- ConfirmButton idle/pending/success/error semantics

Covered by Playwright (mock API):

1. browse → resource → pick date/slot → login redirect → confirm → ticket, asserting the slot selection survives login.
2. admin login → dashboard.

## Design notes

- Warm off-white canvas, deep ink, indigo accent, Fraunces display + Inter UI.
- Cards, drawers and summaries share the same radius and shadow tokens.
- Slot grid is a single `radiogroup` with roving tab index; unavailable slots are disabled and labelled.
- Status is never communicated by colour alone: badges include text, unavailable slots say "Booked".
- No layout-shifting images: resource art is CSS gradient + icon, so ScrollTrigger positions stay stable.

## Known limitations

- MSW mock mode keeps state in memory; refresh works via a localStorage session marker, not real cookies.
- The confirmation timeline stops at "email on its way" because the backend has no delivery-status endpoint. It does not fake completion.
- No image assets or Storybook yet.
- Admin resource creation supports one weekly rule per resource; the backend model supports many.
