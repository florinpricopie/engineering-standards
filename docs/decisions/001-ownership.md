# ADR 001 — Share small checks and keep publication local

**Status** — Proposed

Both projects validate stable versions and deliver verified archives. Their job graphs, permissions and smoke tests differ. A single release workflow would need project-specific switches before either project could adopt it.

## Decision

Start with shared test cases. Extract a composite action once both projects demonstrate identical behavior for those cases. Use a reusable workflow only when an entire job has the same inputs, permissions and failure behavior in both applications.

Keep event filters, release eligibility, aggregate checks, image publication and GitHub Release creation in each application. Shared validation needs no secrets or write permissions. A caller pins each external dependency to a full commit SHA with a version comment and upgrades through review.

## Consequences

Each project retains some duplicate orchestration and controls its upgrade schedule. A regression in a shared check can block both projects after adoption. Reverting the caller reference restores the previous implementation. During adoption retain the original validator for fallback.

Keeping every check local remains an option if a shared action adds more maintenance than it saves.
