# ADR 003 — Select delivery profiles per artifact

**Status** — Proposed

SGR and ServiceDesk publish images and offline archives. Field Service tests a Java Lambda API and an Expo client in one repository. A repository-wide container requirement would impose irrelevant registry checks on both outputs.

## Decision

Apply the [common rules](../../standards/ci-cd.md) to each release. Select a delivery profile for each independently distributed artifact family. Record its targets, evidence and publication destination before building. Languages and frameworks determine build commands. The distribution format determines verification.

- A SAM application with ZIP functions uses the serverless profile. Docker used by SAM local does not select the container profile.
- For a SAM application with image functions, apply SAM template and handler checks plus container image checks. Use immutable image digests in place of ZIP references for those functions.
- A mobile client uses its own profile even when it shares a repository and release tag with an API. For a combined release require both sets of evidence before publishing. Independent releases may proceed separately with documented API compatibility.

## Consequences

Common checks can share implementations. Each consumer retains target selection, credentials and deployment. A new artifact family requires a profile and assessment rows. Unsupported targets must be explicitly excluded from the declared release scope. A missing required check is a gap.

This supersedes the container-only scope of the initial draft. Existing container obligations move to [container](../../profiles/delivery/container.md). [Ownership](001-ownership.md) and [commit eligibility](002-release-eligibility.md) remain unchanged.
