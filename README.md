# POS Mini

An offline-first, multilingual point-of-sale application foundation for businesses in Sri Lanka and beyond.

## Current implementation
- Responsive React + TypeScript + Vite application shell.
- Sinhala, English and Tamil language selection in the workspace shell.
- Business profile setup with country code, currency code and IANA time zone.
- Product catalogue: create, edit, search and remove/archive products.
- SKU and barcode duplicate checks within the active business.
- Integer minor-unit money storage for currency-safe price and cost values.
- Local IndexedDB storage through Dexie, with schema versioning.
- Opening stock and stock adjustments are recorded in a stock movement ledger.
- PWA manifest, offline asset caching, SEO metadata and GitHub Actions checks.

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
IndexedDB is the local database for each browser/device. It is suitable for offline-first operation and is used here for business settings, products and stock history. It is not a shared SaaS database or a backup service. Clearing browser data or losing a device can remove local records.

A future hosted PostgreSQL database and authenticated sync API are still required for multi-device sharing and SaaS operation. Do not put payment-card secrets or privileged credentials in browser storage. Server-side authorization and tenant isolation must be implemented before multi-user SaaS launch.

## Financial and inventory rules
- Money is stored as integer minor units, not binary floating-point currency amounts.
- Product SKU and barcode uniqueness is checked within the active local business.
- Opening stock and stock edits produce append-only stock movement entries.
- Products with sales or stock history are archived rather than physically deleted.
- Product records include tenant identifiers; these are not a substitute for server-side tenant authorization.

## SEO and interface
The app includes a descriptive page title, meta description, Open Graph metadata, crawl directives, web manifest and responsive layouts. The interface avoids promotional notices and generated-content labels. Features not yet implemented are not presented as working workflows.
