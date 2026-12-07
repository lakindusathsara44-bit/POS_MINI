# Architecture Decisions — POS_MINI

This document records the initial technical direction. Decisions are provisional until validated by a working scaffold and reviewed before production.

## ADR-001 — Start as a modular monolith

**Status:** Proposed

**Decision:** Build one deployable application with clear module boundaries rather than microservices.

**Reasoning:**
- Lowest operational complexity for an early-stage product.
- Easier local development and testing.
- Keeps sales, payment records, and stock movements transactionally consistent.
- Modules can be extracted later if measurable scale or team boundaries justify it.

**Consequences:** Enforce boundaries in code; do not let UI components become the business-logic layer.

## ADR-002 — React, TypeScript, and Vite for the web client

**Status:** Proposed

**Decision:** Use React + TypeScript + Vite unless the initial scaffold reveals a concrete blocker.

**Reasoning:**
- Suitable for a responsive checkout application.
- Broad ecosystem and maintainable component architecture.
- Supports PWA delivery and desktop/mobile browsers.

**Consequences:** Add strict TypeScript settings, linting, formatting, and production-build checks from the beginning.

## ADR-003 — PWA first; optional desktop wrapper later

**Status:** Proposed

**Decision:** Deliver the primary POS as an installable PWA. Do not begin with a Windows-only executable.

**Reasoning:**
- One codebase can support Windows, Linux, Android, and modern browsers.
- A PWA is easier to distribute and update.
- A desktop companion can be added later if raw ESC/POS printing or hardware access requires it.

**Consequences:** Do not promise identical hardware behavior on every browser. Test real target devices.

## ADR-004 — PostgreSQL as the authoritative cloud database

**Status:** Proposed

**Decision:** Use PostgreSQL for central business data. Evaluate Supabase as the managed provider for database and authentication.

**Reasoning:**
- Relational transactions and constraints fit sales, payments, inventory, and multi-tenant records.
- SQL supports reporting and data integrity.
- Managed hosting can reduce early infrastructure work.

**Security requirements:**
- Tenant isolation must be enforced with database policies and server-side authorization.
- Never expose service-role credentials to the browser.
- Privileged workflows must run server-side.
- Test cross-tenant access denial before any pilot.

## ADR-005 — IndexedDB for offline local data

**Status:** Proposed

**Decision:** Use IndexedDB, with Dexie or a maintained equivalent, for permitted offline data and queued operations.

**Reasoning:** Browser local storage is not appropriate for a durable structured transaction queue.

**Consequences:**
- Define a tenant/device data boundary.
- Use unique operation IDs and idempotency keys.
- Define per-entity conflict policies.
- Do not assume offline devices can guarantee globally correct stock availability.
- Provide sync status and recovery UI.

## ADR-006 — Financial records use decimal-safe calculations and immutable history

**Status:** Accepted as a product invariant

**Decision:**
- Never use binary floating-point arithmetic for currency.
- Store currency code with monetary records.
- Snapshot sale descriptions, SKU, unit price, discount, tax, and totals at transaction time.
- Record stock changes as movements.
- Correct completed transactions with linked refund/void/adjustment records instead of silently editing history.

**Reasoning:** Historical sales must remain reproducible and auditable after catalogue or tax settings change.

## ADR-007 — Sri Lanka first, but country-configurable

**Status:** Accepted as a product direction

**Decision:** Default new tenant setup to Sri Lanka and LKR, but keep country, currency, timezone, locale, tax configuration, and receipt settings tenant-configurable.

**Consequences:** Do not hard-code unverified tax rates or claim legal compliance without qualified local review.

## ADR-008 — MVP is a vertical slice, not a module checklist

**Status:** Accepted

**Decision:** First prove: create business → add product → open shift → complete cash sale → issue receipt → view sale in report.

**Reasoning:** This validates the core data model and workflow before expanding to restaurant, pharmacy, wholesale, subscriptions, and advanced offline features.

## Decision review triggers

Revisit these decisions if:
- The existing repository or hosting constraints require a different framework.
- Real printer/scanner testing demonstrates that a desktop companion is necessary.
- Backend provider pricing, limits, or security requirements become unsuitable.
- Measured scale justifies separating a module into a service.
