# From pull request to release

This is the target lifecycle for the [common rules](ci-cd.md). It describes decisions a consumer must make. Installing the standards or merging a PR does not enable publication. The application owns its triggers, required checks, artifact targets and credentials.

## Events and outcomes

| Event in a public project | Required work | Furthest permitted outcome |
| --- | --- | --- |
| Feature push | Optional fast feedback. Avoid duplicating an open PR run. | CI feedback |
| PR opened, updated or reopened | Test the proposed merge, including applicable build, security, integration and packaging checks. Require review and a passing CI summary before merge. | Merge eligibility |
| Push to main after merge | Run CI on the exact new main SHA. Build, scan and verify each target in a clean environment. | Verified candidate for that SHA |
| Manual rehearsal | Exercise CI, assembly and negative cases in isolation. | Local or public rehearsal report |
| New stable tag | Resolve the tag, apply the project revision policy, run CI on that commit and verify the release artifacts. | Publish verified assets and release notes |
| Deployment request | Select a published digest, check environment approval and record the previous digest. | Deploy, smoke test and roll back on failure |

Under CI-04 private development uses local commands and isolated fixtures exclusively. Internal or unknown visibility also blocks hosted jobs. Never grant a PR publication credentials or promote PR artifacts, including those from forks. A failed, cancelled, absent or unexpectedly skipped required check stops progression. A passing PR run cannot substitute for CI on main.

## Handoff between workflows

1. Keep the event entry point in the application. Prefer a dependent delivery job in the same run with an explicit successful CI summary and a main push condition. Packaging tests may run inside CI. Keep the final candidate decision downstream of the summary to avoid a dependency cycle.
2. For separate runs, verify the upstream repository, workflow identity, event, main branch, successful conclusion and exact run ID. Check out the recorded head SHA. Never use the latest artifact by name or resolve a moving branch to recover that SHA.
3. Store the source SHA, target, artifact name, digest and originating run with each result. A main candidate can be unversioned. Bind the release version to the exact verified bytes before promotion. Reject missing platforms, mismatched identities and changed checksums.
4. If the tag changes embedded version data or the earlier artifact expired, assemble a fresh candidate from the eligible tagged commit and repeat all applicable checks. Publish those tested bytes without rebuilding. Recheck tag identity immediately before writing. A manual run cannot publish.
5. For [containers](../profiles/delivery/container.md), verify registry pulls and digests before announcing the GitHub Release. Record partial writes before retrying. Deployment requires separate authorization. ServiceDesk and SGR demos end at publication.

## Application examples

| Decision | ServiceDesk | SGR Monitoring |
| --- | --- | --- |
| Branch CI | All branch pushes and PRs | Main pushes and PRs |
| Demo checks in normal CI | verify-demo after browser tests | delivery calls delivery.yml |
| Release CI | validate calls ci.yml | checks calls ci.yml with release_check, then build calls delivery.yml |
| Eligible tag commit | Current main tip | Commit reachable from main |
| Adoption gap | Identify and retain verified main candidates separately from CI results | Distinguish normal demo checks from full release platform verification |

Both examples assemble versioned assets during tag processing. Check each application’s current workflow before adoption. Branch protection, artifact retention and deployed environments require separate evidence. See [eligibility](../docs/decisions/002-release-eligibility.md).

## Local acceptance checks

Run `node --test .github/tests/lifecycle.test.mjs` from the repository root. The [reference model](../.github/tests/lifecycle.test.mjs) exercises synthetic event and evidence combinations without invoking Actions. Its inputs represent verified facts. It cannot authenticate an event, fetch an artifact or enforce repository settings. Test the actual consumer conditions as required by CI-03 before adoption.

See [ADR 004](../docs/decisions/004-delivery-and-publication.md) for ownership and [branch protection and recovery](branching.md) for review requirements, version selection and hotfixes.
