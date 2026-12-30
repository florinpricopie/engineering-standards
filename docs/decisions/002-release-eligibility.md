# ADR 002 — Separate version syntax from commit eligibility

**Status** — Proposed

A valid version string says nothing about the revision it names. SGR allows a commit reachable from main. ServiceDesk requires the current tip of main when validating a tag.

## Decision

Preserve both existing policies during adoption. For new projects propose the current main tip as the default. A project that needs to release an earlier tested revision can document the ancestry policy. Changing either existing project requires a separate review.

| Tagged revision at validation | Current tip | Reachable from main |
| --- | --- | --- |
| Current main commit | Allow | Allow |
| Earlier ancestor of main | Reject | Allow |
| Unmerged divergent commit | Reject | Reject |

These results assume all other [release requirements](../../standards/ci-cd.md) pass. Manual runs never publish. A tag that no longer resolves to the tested commit blocks publication even if the new target would otherwise qualify.

## Consequences

A tip-only project can reject a queued tag if main advances before validation. An ancestry check needs enough Git history and can select older workflow code. Each application must test its policy independently of the shared version parser.
