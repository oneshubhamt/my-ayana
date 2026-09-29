> Phase 17.11 makes no persisted-data/schema changes; the v15 data architecture remains unchanged.

# Ayana — Phase 17.11 Data Architecture

This is an implementation-only corrective pass derived from a de novo audit of Phase 17.8.
Testing and regression certification are intentionally deferred to a separate pass.

## Scope

1. Trip-local Expense defaults and Travel Habit mutation dates.
2. Canonical TripMoneySettings backfill for legacy Money.
3. Explicit legacy non-two-decimal currency policy.
4. Restore requires canonical TripMoneySettings for Money-bearing Trips.
5. Restore numeric limits match normal writes.
6. Auto-created ExpenseCategory commits atomically with its first Money record.
7. Reusable integrity analysis covers references, uniqueness and lifecycle invariants.
8. Legacy `foundation-health` metadata is scrubbed.
9. Legacy one-trip `ticket`/`booking` Documents are inferred as trip-owned.

## Schema

- IndexedDB version: **15**
- Stores: **20**
- Indexes: **20**
- Persisted field slots: **152**
- Reference edges: **24**

The version bump is required for corrective transformation only; the physical schema inventory is
unchanged.

## Temporal correction

`MoneyService.createExpense()` derives its omitted date from the owning Trip timezone. The Money
quick-entry date field uses the same Trip-local date. Travel Habit mutations use the exact Trip-local
operational date represented by the rendered Travel catalog, falling back to a fresh Trip-local date
only when that catalog date is unavailable.

## Legacy Money migration

For v15 upgrade:

- collect Trips with CategoryBudget, Expense or Payable records;
- if a Trip lacks `TripMoneySettings`, create it inside the upgrade transaction;
- use the legacy global default as the best available historical currency meaning;
- normalize syntactically invalid existing setting codes to the best available legacy/supported code;
- if the legacy global default is not supported by the current two-decimal model, set the future
  global default to `INR` while retaining the legacy code on historical Trips that need it.

### Legacy currency policy

Historical non-two-decimal Trip currencies are not converted. They remain readable/exportable/
restorable but Money mutations are blocked until the Trip's Money records are cleared and a supported
two-decimal currency is selected. This avoids silently changing the meaning of historical amounts.

## Restore boundary

Restore now shares normal-write limits:

- Money: `0 < amount <= 1,000,000,000,000`
- TripItem quantity: integer `1..9999`

A backup with CategoryBudget, Expense or Payable data for a Trip but no `TripMoneySettings` fails the
central integrity analysis before any write. Trip Money settings may carry a three-letter legacy
currency so historical backups remain round-trippable; the backed-up global default must still be a
supported two-decimal currency.

## Atomic ExpenseCategory lifecycle

Category lookup now prepares a new category without persisting it. When a new category is required,
the category and its Expense/CategoryBudget/Payable (plus first TripMoneySettings when needed) are
committed in one IndexedDB transaction. A downstream write failure therefore cannot leave the new
category behind.

## Unified integrity boundary

`Data.Integrity.analyze(data)` checks:

- all 24 reference edges;
- three current IndexedDB unique constraints;
- canonical Item/ExpenseCategory/Document label conflicts;
- Document ownership shape;
- canonical TripMoneySettings presence for Money-bearing Trips;
- HabitCheckIn/Itinerary/Payable cross-trip consistency;
- orphan Place and ExpenseCategory convenience entities.

`Data.ReferentialIntegrity` remains an alias for compatibility only. Restore consumes the unified
integrity result instead of maintaining duplicate uniqueness/cross-trip logic.

## Legacy hygiene and Documents

The v15 upgrade deletes the historical `foundation-health` key and any abandoned temporary
`foundation-health:*` probe. For legacy Documents, a `ticket` or `booking` referenced from exactly one
Trip is inferred as trip-owned. Records referenced from multiple Trips or otherwise ambiguous remain
reusable.


## Phase 17.11 transaction patch

No persisted-data shape changes are made. The patch only hardens IndexedDB transaction failure handling so
synchronous request-queueing errors abort, drain transaction completion, and then rethrow the original error.
The database remains v15 / 20 stores / 20 indexes / 152 persisted field slots / 24 reference edges.
