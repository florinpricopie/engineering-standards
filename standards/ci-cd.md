# CI and release standard

Apply these rules across artifact formats. Select [container](../profiles/delivery/container.md), [AWS serverless](../profiles/delivery/serverless-aws.md) or [mobile](../profiles/delivery/mobile.md) per deliverable. See [ADR 003](../docs/decisions/003-delivery-profiles.md) for combined releases.

See the [release lifecycle](release-lifecycle.md) for event handling and artifact handoff.

## Pull requests and continuous integration

| ID | Requirement | Acceptance check |
| --- | --- | --- |
| CI-01 | Default to read-only repository access. Pin external actions and reusable workflows to full commit SHAs. Disable persisted checkout credentials unless explicitly required. | Inspect expanded YAML, including anchors. A mutable external action reference or unexplained write permission fails review. |
| CI-02 | Expose a single `CI summary` check. Require every applicable dependency to succeed. Maintain an explicit list of expected skips by event and visibility. | Exercise success, failure, cancellation and unexpected skip. Only success and the exact expected skip set pass. A missing required job fails policy tests. |
| CI-03 | Test the actual workflow conditions and permissions. Cover public PRs, external contributions, manual runs and tag events. | Change a permitted event or broaden a write permission in a test fixture. The policy suite must detect the change. |
| CI-04 | Run CI/CD exclusively on the local machine for private repositories. Do not dispatch GitHub Actions, including self-hosted runners, manual rehearsals or reusable jobs. Require explicit public visibility before any Actions job starts. | Simulate private, internal and missing visibility for pushes, PRs, tags, dispatch and workflow calls. Every job must skip, including summaries and publication. Verify applicable public jobs still run. |
| SEC-01 | Audit dependencies for each ecosystem and preserve reports. Document blocking thresholds. For npm block moderate or higher. Fail on scanner errors or incomplete reports. | A complete clean report passes. Moderate npm findings or an empty scanner response fail. |
| SEC-02 | Run CodeQL for supported application languages in public repositories. Review alerts separately from job completion. | Check language coverage and the public run result. A successful analysis alone does not establish zero alerts. |

### Local execution for private repositories

Keep the same thresholds and record the revision, commands and outcomes locally. Use local containers for platform checks and simulate publication with isolated fixtures. Do not submit a release, deploy, upload artifacts or request hosted scans during a rehearsal. Record unavailable checks as pending. A skipped run provides no validation evidence.

For workflows shared with a public checkout, start every job condition with `github.event.repository.visibility == 'public'`. A summary can prepend `always() &&`. Append restrictions with `&&` and group any alternatives in parentheses. Apply the guard on both sides of reusable workflow calls. Job guards prevent runner allocation but GitHub may still display skipped events.

## Delivery and release

| ID | Requirement | Acceptance check |
| --- | --- | --- |
| REL-01 | Accept stable `vMAJOR.MINOR.PATCH` only. Components use ASCII decimal digits without leading zeroes except zero itself. | Accept `v0.0.0` and `v12.3.40`. Reject `1.2.3`, `v01.2.3`, `v1.2.3-rc.1`, build metadata and surrounding whitespace. |
| REL-02 | Rehearse validation and assembly without publishing or deploying. For these projects only a new, non-forced stable tag in the designated public repository can publish. Enforce the declared [commit policy](../docs/decisions/002-release-eligibility.md). | Simulate dispatch, fork, private repository, deletion, forced update, mismatched revision and valid tag. Only the eligible tag reaches publication. |
| REL-03 | Require a successful CI summary. Record version, source commit, target and SHA-256 for each candidate. Verify transferred artifacts in a clean environment and promote the tested build. | A matching candidate with passing profile checks qualifies. A missing target, changed digest or untested rebuild blocks promotion. |
| REL-04 | Limit write access to dedicated publication jobs. Recheck tag identity and checksums before publishing release notes and artifacts. Keep deployment separately authorized. | A matching tag and verified assets allow publication. A moved tag or damaged asset blocks it. Record partial publications before retrying. |

The application owns the test commands, supported services, event exceptions and release jobs. See the [assessment](../docs/assessment.md) for evidence and outstanding checks.
