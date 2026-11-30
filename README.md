# Ecomsentrix

Multi-tenant Bangladesh e-commerce SaaS — storefront + merchant ERP + super-admin control plane.
Angular 21 (zoneless, SSR, PWA) + Firebase (Auth, Firestore) + Express `/api/v1` proxies.

> **New here, or starting a fresh AI Studio session?**
> Read [`AI-STUDIO-HANDOFF.md`](./AI-STUDIO-HANDOFF.md) first — the whole system in about a minute,
> including the copy-paste prompt that gets a model up to speed without reading the codebase.

## Surfaces

| Route | What |
|---|---|
| `/`, `/signup`, `/login` | public SaaS landing, onboarding, auth |
| `/super-admin` | control plane: tenants, packages, features, billing queue, CMS, fonts |
| `/admin/*` | merchant store admin + ERP (orders, catalog, accounts, suppliers, fraud shield, marketing) |
| `/store/:slug/*` | customer storefront (cart, COD checkout, live fraud check, policies, blog) |

Full route tree: [`src/app/app.routes.ts`](src/app/app.routes.ts).

## Run locally (dev)

```bash
npm install
npx ng serve            # http://localhost:3000
```

`npm run dev` uses bash-only syntax and breaks on Windows — use `npx ng serve`.
Production-ish: `npm run build && npm run serve:ssr:app`.

Optional server keys (`.env`, see `.env.example`): e-mail OTP, fraud-checker providers, SMS/WhatsApp.
Missing keys degrade gracefully — a blank `RESEND_API_KEY` shows the OTP on screen.

## Firebase

Project `master-pilot-bdrm3`, named database
`ai-studio-ecomsentrixsaas-d5971594-dd8d-41e3-b997-33a5152407a9`.
Config is committed in `firebase-applet-config.json`, so a fresh import connects to the same live data.
Security rules: `firestore.rules` (deployed). Schema: `firebase-blueprint.json`.

## Docs

- [`AI-STUDIO-HANDOFF.md`](./AI-STUDIO-HANDOFF.md) — start here
- [`PROGRESS.md`](./PROGRESS.md) — phase checklist, what is done / next
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — locked V1/V2 scope and security design
- [`PROJECT_PLAN.md`](./PROJECT_PLAN.md) — 62-module benchmark spec
