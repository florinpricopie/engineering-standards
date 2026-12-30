# Branches, review and recovery

Use short-lived branches from an updated main. Examples include feat/ticket-history, fix/report-timeout and hotfix/missing-asset. Keep main releasable. Delete merged branches after confirming that the merge contains the intended change. Follow the [lifecycle](release-lifecycle.md) for events and [CI-04](ci-cd.md#local-execution-for-private-repositories) for visibility.

## Public repository configuration

- Protect main against deletion, force pushes and direct writes. Require a PR, resolved conversations, an up-to-date branch and the unique **CI summary** check from the expected GitHub Actions app. Run it on every PR, including documentation changes. Verify its exact displayed name with a trial PR before making it mandatory.
- Require one independent approval when a reviewer is available. Dismiss stale approvals on changes. For a sole maintainer document the exception, use a self-review checklist and retain mandatory CI. Revisit when another maintainer joins. Review changes to permissions, dependencies and release jobs explicitly.
- Record purpose, affected targets, tests, security impact and rollback in the PR. Reject failed, cancelled or unexpectedly skipped checks. Squash merge after review. A new push requires fresh evidence. Enable a merge queue only after CI also handles merge_group.
- Restrict creation of v* tags to release maintainers. Prevent updates and deletion. Check the source SHA and [eligibility policy](../docs/decisions/002-release-eligibility.md) before tagging.

These are proposed settings. Repository owners verify enforcement separately. In private development keep the same review evidence locally, record the tested commit or diff, commands and results, and avoid required hosted checks. Never dispatch Actions to satisfy a private policy. Approved transfers to the public repository use its own reviewed revision.

## Version and recovery decisions

| Change | Example from v1.2.3 | Required evidence |
| --- | --- | --- |
| Compatible fix or hotfix | v1.2.4 | Regression test and unchanged caller contract |
| Backwards-compatible feature | v1.3.0 | Existing calls pass and new inputs have safe defaults |
| Breaking input, output or permissions change | v2.0.0 | Migration guide, updated examples and explicit consumer opt-in |

Apply stable syntax from REL-01. Check the next version against the intended release line and existing tags before creation. Keep consumers on reviewed full commit SHAs.

For an urgent fix, branch from current main, reproduce the failure, fix it and follow the same PR and delivery checks. If main contains unsafe changes, revert them through review first. A maintenance line needs a separately approved eligibility policy. Never force-move a tag to repair a release.

For a bad standards upgrade, restore the previous reviewed SHA by PR and rerun consumer checks. For an application incident, pause promotion, record affected digests and partial registry writes, verify data compatibility and obtain environment approval before restoring the last known good digest. Smoke-test recovery. If data migration prevents rollback, use a reviewed forward fix. Document the incident and issue a new patch.
