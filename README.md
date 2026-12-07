# POS Mini

An offline-first, multilingual point-of-sale foundation for businesses in Sri Lanka and beyond.

## Current phase
Phase 1 establishes the application shell, responsive navigation, PWA configuration, local IndexedDB storage and quality checks. Sales, inventory and account workflows are being built incrementally; current module screens are not represented as completed features.

## Technology
- React + TypeScript + Vite
- PWA support with Workbox service-worker generation
- Dexie.js over IndexedDB for device-local data and offline workflows
- ESLint and TypeScript checks in GitHub Actions

## Run locally
```bash
npm install
npm run dev
```

## Validate
```bash
npm run lint
npm run typecheck
npm run build
```

## Data architecture
IndexedDB is the local database on each browser/device. It supports offline product data, sales records and a durable sync outbox. It is not a shared SaaS database: a central PostgreSQL service and authenticated sync API will be added in a later phase. No cloud provider or credentials are configured yet.

Money is represented as integer minor units to avoid floating-point currency calculations. Tenant and branch identifiers are included in business records so later sync can enforce server-side ownership and isolation.

## SEO and security
The application includes a descriptive title, description, crawl directives, Open Graph metadata, a web manifest and responsive layouts. Browser storage is device-local and is not a secure backup. Do not store payment-card secrets or privileged credentials in IndexedDB. Server-side authorization and tenant isolation are required before multi-user SaaS use.
