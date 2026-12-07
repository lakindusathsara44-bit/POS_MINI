# Universal POS Platform — Instructions

**Repository:** POS_MINI  
**Product:** Commercial Universal Point of Sale (POS)  
**Initial market:** Sri Lanka; keep the design country-configurable  
**Target businesses:** Grocery, supermarket, clothing, restaurant/café, pharmacy, wholesale, and service businesses  
**Purpose:** Both personal business use and commercial SaaS sales

> This file is the primary product and engineering instruction for AI coding agents and contributors. Follow it step by step. Do not attempt to build the entire platform in one unreviewed change.

---

## 1. Mandatory working rules

1. Inspect the repository before writing application code. Check its files, current stack, scripts, deployment setup, and existing work.
2. This repository is currently intended as a fresh project. If files or code have since been added, preserve and inspect them; never assume it is still empty.
3. Treat this document as the product specification, but do not interpret it as permission to make destructive changes.
4. Work in small, reviewable phases. Finish and test one phase before starting the next.
5. Before implementation, provide a short plan listing the files, schema changes, and tests expected.
6. Do not replace a working technology stack without explaining why and proposing a migration plan.
7. Do not claim that a feature, test, deployment, hardware integration, or compliance requirement is complete unless it has actually been verified.
8. Never commit API keys, passwords, service-role keys, private certificates, payment secrets, or real customer data.
9. Provide an `.env.example` containing placeholders only. Keep secrets in environment variables or the hosting provider's secret manager.
10. Keep business logic out of UI components. Use domain/application services for pricing, taxes, stock, refunds, permissions, and synchronization.
11. Validate all inputs on the server, even if frontend validation also exists.
12. Add automated tests for financial calculations, permissions, tenant isolation, inventory changes, and synchronization.
13. Document assumptions and unresolved questions. Ask before irreversible or financially significant changes.
14. Use clear TypeScript, accessible controls, responsive layouts, consistent naming, and maintainable modules.
15. Update this document or other project documentation when architecture or important behavior changes.

## 2. Product vision

1. Build one Universal POS core that can be configured for different business types.
2. Support two usage models:
   - **Single business:** the owner uses the POS for their own shop or company.
   - **Commercial SaaS:** the platform owner offers subscriptions to many independent businesses.
3. Use a multi-tenant architecture: each business's users, branches, products, customers, suppliers, stock, sales, settings, and reports must be isolated.
4. Support one or many branches per business.
5. Make desktop checkout the primary workflow, while supporting tablets and mobile devices.
6. Support Sinhala, English, and Tamil. Keep localization extensible for other languages.
7. Use LKR as the initial default currency, but make currency, country, timezone, date format, and locale configurable per tenant.
8. Make supported checkout operations offline-capable.
9. Keep an audit history for important financial, inventory, security, and administrative actions.
10. Prefer speed, clarity, reliability, and correct records over decorative effects.

## 3. Architecture decisions

### 3.1 Overall architecture

1. Start with a **modular monolith**, not microservices. Separate modules through clear interfaces so services can be extracted later if justified by scale.
2. Keep these logical layers distinct:
   - **Presentation:** pages, components, forms, navigation, accessibility.
   - **Application:** use cases such as complete sale, receive stock, refund sale, close shift.
   - **Domain:** products, pricing, taxes, payments, inventory, permissions, business rules.
   - **Infrastructure:** database, authentication, storage, printing, integrations, sync.
   - **Platform administration:** tenants, plans, subscriptions, entitlements, support controls.
3. Frontend code must not be trusted to enforce security, prices, tax, payment state, or stock correctness.
4. All financial operations that change multiple records must be performed transactionally on the server/database.

### 3.2 Recommended stack

Use these defaults unless repository inspection identifies a sound existing choice:

- Frontend: React + TypeScript.
- Build tooling: Vite.
- UI: accessible, reusable component system with responsive layouts.
- PWA: web app manifest and service worker for installability and controlled caching.
- Local offline database: IndexedDB, preferably through a maintained wrapper such as Dexie.
- Server state: TanStack Query or an equivalent.
- Forms and validation: React Hook Form + Zod or equivalent.
- Central database: PostgreSQL.
- Backend: secure API/server functions; Supabase may be used for PostgreSQL, authentication, storage, and server functions if policies are correctly implemented.
- Tests: unit, integration, and end-to-end tests.
- CI: lint, type-check, test, and production build on pull requests.

Do not expose database service-role credentials or other privileged secrets in browser code.

## 4. Multi-tenant identity and access control

1. A business account is a **tenant**.
2. A tenant can have multiple branches and registers.
3. Users join tenants through explicit membership records.
4. A user may have memberships in more than one tenant where supported.
5. Every tenant-owned database record must include a tenant identifier.
6. Branch-specific records must also include a branch identifier where applicable.
7. Enforce tenant isolation at both database and server/API layers—not merely by filtering frontend queries.
8. If Supabase is selected, enable and test Row Level Security on every exposed tenant-owned table.
9. Platform administration must be separate from business administration.
10. Platform support access to tenant data must be limited, explicitly authorized, and audited.
11. Users must only see branches and actions permitted by their membership and permissions.
12. Provide business data export and account closure/deletion workflows, subject to applicable retention requirements.

### Initial roles

- **Platform Owner:** manages platform configuration, plans, subscriptions, and platform operations.
- **Business Owner:** manages their tenant, branches, users, settings, and business data.
- **Business Admin:** manages permitted business operations and configuration.
- **Manager:** manages assigned branches, staff, stock, and reports.
- **Cashier:** performs checkout and permitted returns/refunds.
- **Inventory Clerk:** receives, counts, and transfers stock.
- **Accountant:** views permitted financial records and exports.
- **Custom roles:** later allow permissions to be assigned individually.

Implement permission keys and policy checks. Do not scatter hard-coded role-name comparisons throughout the application.

## 5. Business onboarding and configuration

1. User registers or signs in.
2. User creates a business/tenant.
3. User selects business type, country, currency, timezone, and default language.
4. User creates the first branch.
5. User configures receipt details, numbering, and permitted payment methods.
6. User invites staff and assigns permissions.
7. User adds products manually or imports a validated CSV template.
8. User configures tax settings only after verifying the applicable rules.
9. User completes a test sale and checks the receipt before live operation.
10. Business type must enable defaults and optional modules; it must not permanently lock the tenant into one workflow.

## 6. Core platform modules

Build these shared modules:

1. Dashboard.
2. Products and services.
3. Categories, brands, units, and variants.
4. Sales and checkout.
5. Payments and split payments.
6. Customers.
7. Suppliers.
8. Inventory and stock movements.
9. Purchases and goods receiving.
10. Expenses.
11. Returns, refunds, and exchanges.
12. Cash registers and cashier shifts.
13. Reports and exports.
14. Staff, roles, and permissions.
15. Branches and stock transfers.
16. Business settings.
17. Audit log.
18. Offline synchronization status and conflict review.

## 7. Optional business-specific modules

Do not force every business type into the first MVP. Add these as optional modules after the shared POS core is stable.

### Grocery and supermarket

- Fast barcode checkout.
- Weighted items and units.
- PLU codes where required.
- Promotions and price rules.
- Batch and expiry tracking where needed.
- Reorder alerts and stock counts.

### Clothing and fashion

- Size, colour, style, and other product variants.
- Variant-specific SKU, barcode, price, and stock.
- Exchanges and configurable return policies.

### Restaurant and café

- Tables and table orders.
- Dine-in, takeaway, and delivery order types.
- Kitchen tickets and order status.
- Modifiers, add-ons, and notes.
- Split bills and service charges where configured.

### Pharmacy

- Batch and expiry tracking.
- Product-specific restricted workflows.
- Any legally required controls must be reviewed by qualified local professionals.
- Never claim regulatory compliance without a documented review.

### Wholesale and service businesses

- Bulk quantities and customer-specific pricing.
- Credit terms and customer statements where enabled.
- Service catalogue, appointments or job records, deposits, and completion tracking.

## 8. Product catalogue

Each product should support applicable fields:

- Product name and description.
- SKU and barcode.
- Category and brand.
- Product type: stock item, non-stock item, or service.
- Unit of measure.
- Cost price and selling price.
- Tax category/configuration reference.
- Reorder threshold.
- Active/inactive status.
- Image.
- Variants such as size, colour, or pack.
- Batch/expiry tracking when enabled.
- Branch-specific price and stock settings where required.

Use a separate product-variant record whenever a variant has its own SKU, barcode, price, or stock balance. Do not treat all variants as one undifferentiated stock quantity.

## 9. Sales and checkout workflow

1. Identify the tenant, branch, register, cashier, and active shift.
2. Add items by barcode scanner, product search, or quick-access buttons.
3. Validate item status and the configured stock policy.
4. Calculate quantity, line discounts, order discounts, tax, and totals through one tested pricing service.
5. Support configured payment methods and split payments.
6. Record sale, sale lines, payment records, and stock movements atomically.
7. Generate a unique receipt number within the documented business scope.
8. Print or preview a receipt according to the user's permissions and device capabilities.
9. Show an unambiguous success or failure state.
10. Use idempotency keys to prevent duplicate sales when a user retries or a device reconnects.
11. A sale must not be marked paid if its payment operation failed.
12. Never silently edit a completed sale. Use linked void, refund, or correction records with audit history.

## 10. Returns and refunds

1. Locate and validate the original sale.
2. Check the user's permission and the configured return policy.
3. Select original sale lines and return quantities.
4. Calculate the permitted refund using the original transaction snapshots and policy.
5. Record the refund method, amount, reason, and responsible user.
6. Record stock disposition: sellable, damaged, or quarantine.
7. Link every return/refund to the original sale.
8. Preserve the original sale and audit trail; never delete it to represent a refund.

## 11. Inventory and purchasing

1. Treat stock movements as the auditable source of truth.
2. Record receipts, sales, returns, transfers, adjustments, and stock counts as distinct movement types.
3. Maintain a balance projection for fast display, but provide a way to reconcile it against the movement ledger.
4. Use transactions when updating stock movements and balances.
5. Support suppliers and purchase orders.
6. Receive goods against a purchase order or as a direct receipt.
7. Capture quantity, unit cost, supplier reference, and batch/expiry information where enabled.
8. Define and document the costing method before calculating profit.
9. Do not allow ordinary users to silently overwrite stock balances. Adjustments must have a reason and audit entry.
10. For offline multi-device sales, acknowledge that two devices may sell the last unit before synchronization. Flag conflicts for review rather than pretending global stock is guaranteed offline.

## 12. Cash registers and shifts

1. Open a shift with register, cashier, timestamp, and opening cash.
2. Record cash sales, cash refunds, paid-in, and paid-out movements separately.
3. Close the shift with counted cash.
4. Calculate expected cash and variance from recorded movements.
5. Require an explanation or manager approval when configured thresholds are exceeded.
6. Preserve the closing record and audit history; do not silently edit closed shifts.

## 13. Offline-first PWA and synchronization

Offline capability is a core requirement.

1. Cache the application shell and essential static assets through the service worker.
2. Store permitted tenant-scoped data in IndexedDB.
3. Keep local data isolated by tenant and device/session.
4. Store offline sales as durable local records with unique operation IDs and idempotency keys.
5. Use an outbox queue for operations awaiting server synchronization.
6. Show online/offline state, pending operations, sync failures, and last successful sync.
7. Retry safely with bounded backoff.
8. Server endpoints must be idempotent: retrying a request must not create duplicate sales, refunds, or payments.
9. Record device-created time and server-received time separately. Do not trust a device clock as the authoritative ordering source.
10. Define conflict handling per data type. Never apply blanket last-write-wins to money or stock movements.
11. Treat completed sales and stock movements as append-only events. Corrections create linked compensating records.
12. Define which operations are allowed offline. Cached product lookup and permitted cash sales may be supported; subscription changes, cloud reports, and some external payment operations may require internet.
13. Do not store full card data, payment credentials, or secrets in local browser storage.
14. Provide a recovery path for browser data deletion, device loss, and failed synchronization.
15. Test offline mode with multiple devices and realistic reconnect/retry scenarios before declaring it production-ready.

## 14. Initial database schema

Use UUID primary keys unless a documented reason requires otherwise. Store timestamps in UTC and render them using the tenant timezone. Use decimal/numeric types for money and precision quantities—never floating-point types for currency.

### Platform and identity

- `tenants`: id, name, slug, country_code, currency_code, timezone, default_locale, status, created_at.
- `tenant_members`: id, tenant_id, user_id, status, joined_at.
- `roles`: id, tenant_id nullable for platform roles, name, description.
- `permissions`: id, key, description.
- `role_permissions`: role_id, permission_id.
- `member_roles`: tenant_member_id, role_id.
- `branches`: id, tenant_id, name, code, address, phone, status.
- `registers`: id, tenant_id, branch_id, name, code, status.
- `devices`: id, tenant_id, branch_id, device_key_hash, label, last_seen_at, status.

### Catalogue

- `categories`: id, tenant_id, parent_id, name, code, status.
- `brands`: id, tenant_id, name.
- `units`: id, tenant_id, name, abbreviation, precision.
- `products`: id, tenant_id, name, description, product_type, category_id, brand_id, unit_id, tax_category_id, track_stock, track_batch, status.
- `product_variants`: id, tenant_id, product_id, sku, barcode, attributes_json, status.
- `branch_product_settings`: id, tenant_id, branch_id, product_variant_id, selling_price, reorder_level, active.
- `product_costs`: id, tenant_id, branch_id, product_variant_id, cost_amount, effective_at, source_reference.
- `product_images`: id, tenant_id, product_id, storage_path, sort_order.

### Inventory and purchasing

- `stock_balances`: tenant_id, branch_id, product_variant_id, quantity, reserved_quantity, updated_at.
- `stock_movements`: id, tenant_id, branch_id, product_variant_id, movement_type, quantity_delta, unit_cost, source_type, source_id, created_by, created_at.
- `stock_counts`: id, tenant_id, branch_id, status, counted_by, completed_at.
- `stock_count_lines`: id, stock_count_id, product_variant_id, expected_quantity, counted_quantity.
- `suppliers`: id, tenant_id, name, contact_details_json, status.
- `purchase_orders`: id, tenant_id, branch_id, supplier_id, status, reference.
- `purchase_order_lines`: id, purchase_order_id, product_variant_id, quantity, unit_cost.
- `goods_receipts`: id, tenant_id, branch_id, supplier_id, purchase_order_id nullable, reference, received_at.
- `goods_receipt_lines`: id, goods_receipt_id, product_variant_id, quantity, unit_cost, batch_id nullable.
- `product_batches`: id, tenant_id, branch_id, product_variant_id, batch_code, expiry_date, quantity_received.

### Sales and money

- `customers`: id, tenant_id, name, phone, email, address_json, status.
- `sales`: id, tenant_id, branch_id, register_id, cashier_user_id, receipt_number, status, subtotal, discount_total, tax_total, grand_total, currency_code, idempotency_key, device_created_at, server_created_at.
- `sale_lines`: id, sale_id, product_variant_id nullable, description_snapshot, sku_snapshot, quantity, unit_price, discount_amount, tax_amount, line_total.
- `payments`: id, tenant_id, sale_id, method, amount, currency_code, status, provider_reference nullable, paid_at.
- `refunds`: id, tenant_id, original_sale_id, refund_number, amount, reason, status, created_by.
- `refund_lines`: id, refund_id, original_sale_line_id, quantity, amount, stock_disposition.
- `cash_shifts`: id, tenant_id, branch_id, register_id, opened_by, opening_amount, closed_by, closing_amount, expected_amount, variance_amount, opened_at, closed_at, status.
- `cash_movements`: id, tenant_id, shift_id, movement_type, amount, reason, created_by, created_at.
- `expenses`: id, tenant_id, branch_id, category, amount, description, reference, expense_date, created_by.

### Configuration and SaaS

- `tax_categories`: id, tenant_id, name, code, configuration_json, active.
- `payment_methods`: id, tenant_id, name, method_type, enabled.
- `receipt_templates`: id, tenant_id, branch_id nullable, configuration_json.
- `business_settings`: id, tenant_id, setting_key, setting_value_json.
- `audit_logs`: id, tenant_id nullable, actor_user_id, action, entity_type, entity_id, metadata_json, created_at.
- `plans`: id, name, price, currency_code, interval, active.
- `plan_features`: id, plan_id, feature_key, limit_value.
- `subscriptions`: id, tenant_id, plan_id, status, billing_period, current_period_start, current_period_end.
- `tenant_usage`: id, tenant_id, metric_key, period_start, period_end, usage_value.
- `sync_operations`: id, tenant_id, device_id, operation_id, operation_type, status, received_at, result_json.

### Database implementation rules

1. Refine this logical schema before generating migrations; do not create every table in one unchecked migration.
2. Add foreign keys, unique constraints, check constraints, and indexes deliberately.
3. Enforce unique receipt numbers within the selected tenant/branch/register scope.
4. Define SKU and barcode uniqueness scope and enforce it.
5. Use database transactions for sale completion, payment recording, refunds, receiving, and stock movements.
6. Store sale-line description, SKU, unit price, discount, tax, and totals as transaction-time snapshots.
7. Keep sale and stock movement history append-only.
8. Index tenant_id, branch_id, created_at, receipt_number, barcode, and common reporting filters.
9. Review every tenant-owned table for row-level access policies before exposing it to clients.
10. Add migration and rollback/recovery notes for every schema change.

## 15. Pricing, tax, and financial correctness

1. Use one central pricing service for checkout, quotes, refunds, and reports.
2. Use decimal arithmetic and explicit rounding rules.
3. Store currency code with financial records.
4. Store tax and price snapshots on completed sale lines so later configuration changes do not alter historical receipts.
5. Support inclusive/exclusive tax only where configured and legally appropriate.
6. Support line and order discounts with permission controls.
7. Prevent invalid negative totals unless a specific documented workflow allows them.
8. Separate sales revenue, payments collected, refunds, expenses, and cost of goods in reporting.
9. Do not label revenue as profit. Calculate gross profit only where reliable cost data exists and disclose missing cost data.
10. Keep payment status separate from sale status.
11. Have a qualified Sri Lankan accountant/tax professional verify local tax, invoice, and record-retention requirements before commercial production. Do not hard-code unverified tax rates.

## 16. Hardware, barcode, and receipt printing

1. Barcode scanners that send keyboard input should work in the checkout search/input workflow.
2. Put printer support behind an adapter so the application is not tied to one model.
3. Support common 58 mm and 80 mm receipt layouts where the browser/device path permits.
4. Browser print preview is the baseline. For reliable raw ESC/POS or silent printing, evaluate an optional local print bridge or desktop companion.
5. Do not promise silent/direct printing from every browser; browser security and device support vary.
6. Support compatible cash drawers through printer/hardware interfaces where available.
7. Allow configurable receipt logo, header, footer, contact details, tax details, and QR/barcode fields.
8. A printer failure must not lose or duplicate a completed sale. Allow safe reprinting with an audit event if appropriate.
9. Test actual target printers, scanners, and devices before claiming compatibility.

## 17. Security, privacy, and reliability

1. Use secure authentication and session handling.
2. Authorize every sensitive operation on the server.
3. Enforce tenant and branch isolation in database policies and APIs.
4. Validate and sanitize user input.
5. Rate-limit authentication and sensitive endpoints.
6. Use HTTPS in production.
7. Store uploaded files privately by default and use time-limited access where needed.
8. Audit refunds, voids, price changes, permission changes, stock adjustments, shift closure, and support access.
9. Never log passwords, tokens, payment secrets, or unnecessary personal data.
10. Configure automated backups and test restoration regularly.
11. Monitor errors, failed sync operations, and unusual financial events.
12. Define retention, export, and deletion policies appropriate to applicable law.
13. Return user-friendly errors without leaking stack traces or sensitive implementation details.
14. Perform a security review before production and after significant authentication or permission changes.

## 18. Reports and analytics

Initial reports:

- Sales by date range, branch, cashier, and product.
- Payment method summary.
- Discounts, returns, and refunds.
- Stock on hand and low-stock list.
- Stock movement history.
- Purchases and supplier summaries.
- Expenses.
- Cashier shift reconciliation.
- Gross profit estimate when cost data is reliable.
- Best-selling and slow-moving products.

Reports must respect tenant/branch permissions. Paginate large datasets and generate large exports server-side where appropriate.

## 19. UI/UX requirements

1. Build a professional business application, not a promotional landing page.
2. Prioritize a fast checkout screen with large touch targets and clear totals.
3. Support desktop, tablet, and mobile layouts.
4. Support keyboard navigation, barcode scanner input, and visible focus states.
5. Keep navigation and interaction patterns consistent across modules.
6. Implement loading, empty, error, offline, and pending-sync states.
7. Confirm destructive and financially significant actions.
8. Provide searchable, filterable, paginated data tables.
9. Ensure Sinhala, English, and Tamil text does not break layouts.
10. Make receipt layouts configurable.
11. Avoid decorative animations that slow down checkout.
12. Never communicate payment, stock, or error status using colour alone.

## 20. Testing requirements

### Unit tests

- Price, discount, tax, and rounding calculations.
- Refund calculations.
- Stock movement and balance calculations.
- Permission evaluation.
- Receipt number generation.
- Offline queue, idempotency, and conflict rules.

### Integration tests

- Complete sale transaction.
- Split payment.
- Sale with stock movement.
- Refund with stock disposition.
- Purchase receiving.
- Shift opening and closing reconciliation.
- Tenant isolation and database policies.
- Synchronization retry and duplicate prevention.

### End-to-end tests

- Owner onboarding.
- Create product and variant.
- Cashier opens a shift and completes checkout.
- Receipt preview/print flow.
- Offline sale followed by synchronization.
- Refund workflow.
- Manager report access.
- User in tenant A attempting to access tenant B data.

A phase is not complete until its relevant tests pass, production build succeeds, migrations are reviewed, and no known critical security or financial correctness issue remains.

## 21. Development roadmap

### Phase 0 — Repository audit and project foundation

1. Inspect the repository and report its actual state.
2. Confirm framework, hosting, database, and deployment constraints.
3. Record major architecture decisions.
4. Define the first MVP vertical slice.
5. Configure formatting, linting, type checks, tests, and CI.

**Deliverable:** A documented and working development foundation.

### Phase 1 — Identity and business foundation

1. Authentication.
2. Tenant/business creation.
3. Branch creation.
4. Membership, roles, and permissions.
5. Database migrations and tenant isolation.
6. Business settings and localization foundation.

**Deliverable:** An owner can securely create and manage a business and branch.

### Phase 2 — Catalogue and inventory

1. Categories, products, variants, units, and barcodes.
2. Branch pricing and stock.
3. Stock movement ledger and balance projection.
4. Suppliers.
5. Basic purchasing and goods receiving.

**Deliverable:** A business can maintain products and stock reliably.

### Phase 3 — Checkout MVP

1. Registers and cashier shifts.
2. Product search and barcode input.
3. Cart and pricing.
4. Discounts and configurable tax.
5. Cash payment recording and payment method configuration.
6. Transactional sales and stock movements.
7. Receipt numbering, preview, and supported printing.
8. Returns/refunds with audit trail.

**Deliverable:** A pilot shop can complete, receipt, and review test sales.

### Phase 4 — Offline-first operation

1. PWA installation.
2. IndexedDB local data.
3. Durable offline cash-sale queue.
4. Idempotent synchronization.
5. Conflict review and recovery UI.
6. Multi-device offline/reconnect testing.

**Deliverable:** Supported checkout operations work offline and synchronize safely.

### Phase 5 — Business management

1. Customers and suppliers.
2. Expenses.
3. Cash reconciliation.
4. Reports and exports.
5. Staff and branch management.
6. Audit log.

**Deliverable:** A business can manage and review day-to-day operations.

### Phase 6 — Universal business extensions

1. Grocery enhancements.
2. Clothing variants and exchanges.
3. Restaurant tables and kitchen workflow.
4. Pharmacy batch/expiry workflows after compliance review.
5. Wholesale and service workflows.

**Deliverable:** Optional business workflows built on the same stable core.

### Phase 7 — Commercial SaaS

1. Plans and subscriptions.
2. Feature entitlements and usage limits.
3. Trial, upgrade, and cancellation flows.
4. Billing integration after provider selection.
5. Platform administration.
6. Controlled customer support access.
7. Backup, restore, monitoring, and incident procedures.

**Deliverable:** A limited commercial pilot with controlled tenant onboarding.

### Phase 8 — Production readiness

1. Qualified security review and penetration testing.
2. Load, backup, and recovery testing.
3. Real printer/scanner/device compatibility testing.
4. Local tax, accounting, and legal review.
5. User acceptance testing with pilot businesses.
6. Support documentation and release checklist.

**Deliverable:** Production release only after pilot feedback and release gates pass.

## 22. First MVP — strict scope

Do not attempt to build every optional module at the beginning. The first usable MVP must include:

1. Secure sign-in.
2. One tenant with one or more branches.
3. Owner, manager, and cashier permissions.
4. Product catalogue with SKU and barcode.
5. Basic categories and variants.
6. Stock balances and stock movement ledger.
7. Fast checkout.
8. Cash payment recording.
9. Configurable additional payment methods, without pretending to process card payments.
10. Receipt preview and supported printing.
11. Basic returns/refunds.
12. Daily sales and stock reports.
13. Offline cash sales with safe synchronization.
14. Sinhala and English initially, with Tamil-ready localization.
15. Audit history for critical actions.

The first pilot must be able to complete a full day of sales, close its shift, and reconcile the records before the team expands scope.

## 23. Definition of done

A feature is complete only when all applicable conditions are met:

- User workflow is implemented and manually checked.
- Server-side permission checks exist.
- Tenant isolation is tested.
- Inputs are validated.
- Loading, error, empty, and offline states are handled.
- Audit requirements are implemented.
- Appropriate unit, integration, and end-to-end tests pass.
- Desktop and mobile layouts are checked.
- Documentation is updated.
- Production build succeeds.
- No secrets or real customer data are committed.
- Known limitations are documented honestly.

## 24. Required AI-agent execution sequence

When asked to work on this repository:

1. Read this `Instructions.md` completely.
2. Inspect the current repository state and existing implementation.
3. Identify the current phase from the roadmap.
4. Report the intended changes and any assumptions before making broad changes.
5. Implement only the next agreed phase or vertical slice.
6. Add or update migrations and tests alongside the feature.
7. Run lint, type-check, tests, and production build.
8. Fix failures caused by the change; do not hide or skip failing checks.
9. Review the diff for secrets, accidental deletions, tenant-isolation gaps, and financial correctness.
10. Summarize files changed, behavior implemented, checks run, known limitations, and the next safe step.
11. Do not deploy, merge, or make irreversible production changes unless explicitly requested and authorized.

### First task after reading this file

Start with **Phase 0: Repository Audit**. Do not generate the entire POS immediately. Inspect the repository, identify the actual starting point, then propose the smallest working vertical slice:

**Create business → add product → open cashier shift → complete cash sale → issue receipt → view sale in report.**

Only after this slice is sound should offline synchronization and additional business modules be expanded.

---

**North-star principle:** Build one secure, offline-capable POS core with configurable business workflows. Make financial records trustworthy first; add business breadth and commercial SaaS features only on top of that foundation.
