# POS Mini

An offline-first, multilingual point-of-sale application for businesses in Sri Lanka and beyond.

## Current implementation
- Responsive React + TypeScript + Vite application shell.
- Sinhala, English and Tamil language selection in the workspace and cashier.
- Business profile setup with country code, currency code and IANA time zone.
- Product catalogue: create, edit, search and remove/archive products.
- SKU and barcode duplicate checks within the active business.
- Integer minor-unit money storage for currency-safe price and cost values.
- Local IndexedDB storage through Dexie, with schema versioning.
- Opening stock, supplier purchases, manual stock adjustments and completed-sale stock movements are recorded.
- Supplier directory with business-scoped records and protected deletion when purchase history exists.
- Purchase receiving updates stock, weighted-average cost, immutable purchase snapshots, stock ledger and sync outbox atomically.
- Stock movement history and low-stock inventory view.
- Cashier: product search, SKU/barcode scanner input, cart quantities and stock limits.
- Cash checkout with change calculation and a print-friendly receipt.
- Sale, sale items, stock deductions, stock ledger entries and sync outbox are written in one IndexedDB transaction.
- Sale records retain business, product and price snapshots for historical receipts.
- Unique receipt/idempotency indexes prevent duplicate local sale records.
- Vite-generated PWA manifest scoped to the GitHub Pages project path, offline asset caching, SEO metadata and GitHub Actions checks.

## Run locally
```bash
npm install
npm run dev
```

## Validate
```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Cashier workflow
1. Create a business and add products with prices and opening stock.
2. Open **Sales**, search products or scan a barcode/SKU, then add items to the cart.
3. Enter the cash received. The checkout is enabled only when the cash covers the amount due.
4. Complete the sale and print the receipt from the receipt dialog.

Purchases are recorded against a supplier and optional supplier invoice/reference number. Purchase receiving increases stock and recalculates weighted-average unit cost; manual stock adjustments require a reason and cannot reduce stock below zero. Purchase and adjustment records remain local to this browser/device until a hosted sync service is implemented.

The first cashier release supports cash payments only. It does not connect to card terminals, bank/payment gateways, fiscal devices or cash drawers. Discounts, tax calculation, weighted quantities and customer credit are not included in this stage. Cashier shifts and cash reconciliation are available locally. Returns & Refunds provides receipt-based item selection, remaining-quantity validation, reason capture, restock/damaged disposition, refund preview and cash refund recording. It requires an open cashier shift. No tax rate or tax-compliance claim is assumed. Browser printing opens the system print dialog; silent printing is not promised.

The initial local branch identifier is a device-local default. Multi-branch selection and cross-device branch synchronization are not implemented.

## Data architecture
IndexedDB is the local database for each browser/device. It supports offline-first operation for business settings, products, sales and stock history. It is not a shared SaaS database or a backup service. Clearing browser data or losing a device can remove local records.

A future hosted PostgreSQL database and authenticated sync API are still required for multi-device sharing and SaaS operation. The sale outbox is a local sync queue foundation; no cloud synchronization service is connected yet. Do not put payment-card secrets or privileged credentials in browser storage. Server-side authorization and tenant isolation must be implemented before multi-user SaaS launch.

## Financial and inventory rules
- Money is stored as integer minor units, not binary floating-point currency amounts.
- Checkout validates active products, whole-number quantities, available stock and sufficient cash.
- Sale, sale lines, product stock deductions, stock movements and outbox event commit atomically in IndexedDB.
- Purchase, purchase lines, stock additions, weighted-average cost updates, stock movements and outbox event commit atomically in IndexedDB.
- Manual stock adjustments require a reason, use signed whole-number deltas and reject negative resulting stock.
- Receipt records retain immutable product name, SKU and unit-price snapshots.
- Receipt numbers and sale idempotency keys have tenant-scoped unique indexes.
- Product SKU and barcode uniqueness is checked within the active local business.
- Products with sales or stock history are archived rather than physically deleted.
- Local browser data is not a substitute for server-side tenant authorization or backups.

## SEO and interface
The application includes a descriptive page title, meta description, Open Graph metadata, crawl directives, web manifest and responsive layouts. The interface avoids promotional notices and generated-content labels. Features not yet implemented are not presented as working workflows.
