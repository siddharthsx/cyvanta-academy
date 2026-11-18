# Mobile module-card wrapping fix

## Root cause
The legacy `@media (max-width: 520px)` rule assigned `width:100%` to `.module-meta` and `flex: 1 1 calc(100% - 55px)`, while the newer card layout used a non-wrapping horizontal flex row. The combination left flex sizing and the old `overflow-wrap:anywhere` behaviour able to collapse the text column to an extremely narrow width. The old `.module-side` rule also reserved a full row and left padding.

## Fix
- Added a narrowly scoped phone breakpoint override for module and lesson rows.
- Kept cards in a single horizontal flex row.
- Set the number badge to a fixed flex basis.
- Let the text column consume remaining width using `flex: 1 1 0%` and `width:auto`.
- Restored normal word wrapping; long words can still break at safe boundaries.
- Neutralised legacy full-width module-side sizing and padding.
- Applied the same layout protection to lesson rows.

## Validation
- Eight Node regression suites passed, including the new targeted mobile flex-overflow test.
- Both inline JavaScript blocks passed `node --check`.
- ZIP integrity passed.
- Browser screenshot QA is still outstanding; no deployed or physical-device visual test is claimed.
