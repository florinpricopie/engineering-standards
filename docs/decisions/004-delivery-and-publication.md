# ADR 004 — Separate main delivery from release publication

**Status** — Proposed for v1

## Context

ServiceDesk and SGR verify demo packages during CI. Their versioned packages carry application-specific metadata and follow different tag eligibility rules. Private repositories run checks locally.

## Decision

Use the [branch policy](../../standards/branching.md) for change review. Let the application own the event, required CI summary, artifact targets and publication jobs. Reusable delivery jobs accept only public main pushes. The caller must require successful CI on that revision. Run the shared read-only eligibility check for a new stable tag and keep the [project revision policy](002-release-eligibility.md).

## Consequences

A merge can produce scanned artifacts without granting write permissions. A passing eligibility job is insufficient to publish. Applications still need to verify the complete target set, provenance, smoke results and current tag before promotion. When embedding a version changes the bytes, repeat checks on the final versioned build. A consumer can revert a component pin independently of other projects.
