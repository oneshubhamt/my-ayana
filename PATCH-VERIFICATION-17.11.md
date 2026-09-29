# Phase 17.11 — Transaction failure-hygiene patch verification

## Audit finding

The de novo comprehensive Phase 17.10 QA found one root-cause defect in three transaction wrappers: a
synchronous IndexedDB request-queueing failure aborted and rolled back correctly, but the already-created
transaction completion promise was left unconsumed and could later reject as an unhandled promise rejection.

Affected methods:

- `AppDatabase.writeAtomically()`
- `AppDatabase.savePlaceVisitLifecycle()`
- `AppDatabase.deletePlaceVisitLifecycle()`

## Implementation

A single internal helper now performs the failure sequence:

1. attempt `transaction.abort()`;
2. await/drain the transaction completion promise;
3. return control so the caller rethrows the original error.

The same helper is also used by `replaceUserDataAtomically()` and `deleteTripAggregate()` to keep transaction
failure policy consistent.

## Verification

Fresh de-novo regression rerun against the patched runtime:

- full current + historical workflow suite: 162/162
- extended integrity/Inbox/status suite: 80/80
- v9/v10→v15 migration suite: 31/31
- all-store migration preservation suite: 95/95
- cross-version service regression: 34/34
- Phase 17.10 UI architecture runtime suite: 15/15
- actual AppDatabase transaction suite: 21/21

**Aggregate: 438/438 PASS.**

The three formerly failing checks now pass:

- `writeAtomically()` abort rejection is drained;
- `savePlaceVisitLifecycle()` abort rejection is drained;
- `deletePlaceVisitLifecycle()` abort rejection is drained.

Rollback remains intact in each injected-failure case.

Read-path regression remains Plan 14 / Travel 15 / Return 14 / Remember 17 / Today 16, with each required
repository read at most once per initial snapshot.

`index.html` and `styles.css` are unchanged from Phase 17.10. Database schema remains v15 / 20 stores / 20 indexes.

Live rendered-browser interaction is not certified because the installed Chromium process still fails to start
reliably in this environment.
