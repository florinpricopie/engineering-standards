# Contributing

Start from current main and keep each change focused on one rule, decision or tool. Use English for project files. Use a short commit subject such as `docs: clarify release eligibility` or `ci: test private dispatch`.

## Review a standard

1. Explain which consumer behavior motivates the change. Link to evidence at a specific commit.
2. Keep the first column of standard tables named `ID` and the assessment column named `Rule`. Use a unique identifier such as `CI-04`. Keep common rules in the standard and artifact rules under `profiles/delivery/`. Update the assessment in the same change. Fill each project cell with evidence, a gap or `N/A` for an unrelated artifact family.
3. Include passing and failing examples. For a change to adoption or release policy, add a decision record with status, context, decision and consequences.
4. Describe compatibility and rollback for each affected consumer. Keep proposals marked as proposed until reviewed.

## Review a tooling change

Run the [local checks](README.md) before submitting. Include a regression test that fails before the fix. Update npm dependencies from the repository root with `npm install --prefix .github --ignore-scripts --save-exact package-name@version` and review both manifest and lockfile. Verify the upstream tag when updating an action SHA.

The workflow policy checks the current job names and command sequence. Update the policy and its negative tests together when intentionally changing this contract. For private repositories run all checks locally and report the revision and results. Never dispatch Actions on private branches. Follow [CI-04](standards/ci-cd.md#local-execution-for-private-repositories) for every new job.

## Pull request evidence

Summarize the affected rules, files and consumers. List commands run, results, remaining risks and any checks skipped. Avoid private repository links and sensitive data in material intended for public use.

## Release review

Review changes to [component contracts](contracts/v1.yml) under the [compatibility policy](docs/adoption.md#compatibility-policy). Update the [distribution list](contracts/source-files.txt) intentionally. After installing the locked dependencies, run `npm run rehearse --prefix .github -- "$(mktemp -d)/build"` twice and compare the resulting SHA256SUMS files. Never add generated archives to the source manifest.

Use the [branch and review policy](standards/branching.md) and [PR checklist](examples/pull-request.md). Confirm compatibility with existing pinned callers before selecting a version.
