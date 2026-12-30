# Reusable workflows

Private consumers run checks locally under [CI-04](../standards/ci-cd.md#local-execution-for-private-repositories). These ten public-only GitHub.com workflows accept only `workflow_call`. Applications select events, targets and expected skips, then include all applicable jobs in their own CI summary. No shared job publishes an image or release. No inherited secrets are required.

## Call contracts

| Workflow | Inputs | Behavior |
| --- | --- | --- |
| [workflow-policy](../.github/workflows/workflow-policy.yml) | None | Checks the caller's top-level workflow files for explicit read-only defaults, full external action and workflow SHAs, disabled checkout credential persistence and named secret forwarding. Runs actionlint against the caller's checkout. |
| [dependency-audit](../.github/workflows/dependency-audit.yml) | `directory` defaults to the repository root. `report-name` defaults to npm-audit. | One npm lockfile per call. Audits production and development dependencies without installing them. Moderate or higher findings, command errors and incomplete summaries fail the job. |
| [codeql](../.github/workflows/codeql.yml) | Required `language` is javascript-typescript, csharp or java-kotlin. | One language per call. Uses build mode none. The Java option is for Java sources only. Keep explicit builds local where generated code, Kotlin or build configuration matters. Review alerts separately. |
| [image-scan](../.github/workflows/image-scan.yml) | Required `artifact` and `sha256`. | Downloads a single image archive from this run, verifies the file digest, then scans it with Trivy. Requires OS package coverage. Blocks fixable High and Critical vulnerabilities. |

Both scanner jobs attempt to retain full JSON reports for seven days even on failure. Give each parallel call a unique report or artifact name. A scanner failure can leave no usable report. NuGet report retention, custom Maven profiles, integration checks and release-specific permissions remain local.

The policy baseline deliberately requires exactly `contents: read` at workflow scope. Job-level permission exceptions and local composite implementations still need consumer review. Keep existing application policy tests. Two files use [GitHub job context properties](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#job-context) to check out the standards source at the called revision. The identity guard fails if those fields are missing. The [actionlint configuration](../.github/actionlint.yaml) scopes two unsupported property diagnostics in version 1.7.12 to these files. Tests verify the checkout expressions.

## Example caller jobs

These relative paths are for a public in-repository rehearsal. For other repositories replace each local workflow path with the accessible standards repository path and a reviewed full commit SHA. A consumer must be able to read the standards checkout with its own token. Use a public reviewed revision for public consumers. Do not copy private references into public workflows.

```yaml
permissions:
  contents: read

jobs:
  policy:
    if: github.event.repository.visibility == 'public'
    uses: ./.github/workflows/workflow-policy.yml
  audit:
    if: github.event.repository.visibility == 'public'
    uses: ./.github/workflows/dependency-audit.yml
    with:
      directory: .github
      report-name: audit-ci-tools
  codeql:
    if: github.event.repository.visibility == 'public'
    permissions:
      contents: read
      actions: read
      security-events: write
    uses: ./.github/workflows/codeql.yml
    with:
      language: javascript-typescript
```

Choose the caller's lockfile directory. Use a matrix for additional lockfiles or languages. Before enabling advanced CodeQL analysis check the repository's existing setup and keep the caller's public-only condition where applicable.

## Hand off an image

In the producer job, export a single service and platform with `docker save --output image.tar "$IMAGE"`. Compute the lowercase SHA-256 of that file before upload and expose it as a job output. Upload the file at the artifact root under a unique name. The upload action's digest of the artifact envelope is different from the required file digest.

```yaml
  scan:
    if: github.event.repository.visibility == 'public'
    needs: build
    uses: ./.github/workflows/image-scan.yml
    with:
      artifact: backend-arm64
      sha256: ${{ needs.build.outputs.image_sha256 }}
```

The scan uses [install-trivy and verify-checksums](actions.md) from the called revision. It reads the archive directly. The runner architecture selects the scanner binary. Keep the same verified file and digest for downstream packaging. Require scan success before promoting that file. Images without an OS package result require a separately reviewed policy.

## Rehearsal checklist

1. Run the [local checks](../README.md) and actionlint. Tests execute the workflow shell steps with controlled scanner reports.
2. After adoption in a public repository, on an authorized GitHub Actions run, verify the called revision, report downloads, language-specific CodeQL categories and the image transfer for both platforms.
3. Exercise a mismatched digest and an audit failure. Verify downstream publication remains blocked. Compare existing and candidate results before replacing any local job.

## Build, delivery and release eligibility

Use the [application example](../examples/lifecycle.yml) or [Java example](../examples/java.yml) as fragments. Replace REVIEWED_SHA with a reviewed full public revision. Keep a single CI summary covering all required jobs, including existing application checks. Restrict CI to ordinary PRs, branch pushes and trusted rehearsals. Never run untrusted code under pull_request_target. Use repository-relative paths and reviewed constants for inputs.

| Callable workflow | Inputs and behavior |
| --- | --- |
| [ci-node](../.github/workflows/ci-node.yml) | Set directory (default .), node-version (24) and test-script (test). Requires package-lock.json and build and test scripts. ServiceDesk uses Node 22. Both pilot frontends support test:integration. Keep coverage, code generation and browser tests separately. |
| [ci-dotnet](../.github/workflows/ci-dotnet.yml) | Supply solution and tests paths. Requires global.json. Restore with NuGet audit, build Release and test the selected project from the solution. Keep architecture, integration, coverage and detailed audit reports. |
| [ci-java](../.github/workflows/ci-java.yml) | Java 21 and Maven verify using pom (default pom.xml). Add project-specific integration profiles separately. |
| [delivery-container](../.github/workflows/delivery-container.yml) | Required context, dockerfile and service. Choose arch amd64 (default) or arm64. Pull current bases, build one native Linux image, check revision and platform, export image.tar and invoke the same-revision image scan. |
| [delivery-serverless](../.github/workflows/delivery-serverless.yml) | Supply template (default template.yaml). Lint and build a Java 21 SAM project with SAM CLI 1.175.0. Archive the build tree as sam.tar.gz. Inspect the built template and test functions before preparing deployment ZIPs. |
| [release](../.github/workflows/release.yml) | Set repository to a fixed owner/name and policy to tip (default) or ancestry. Validate a new stable tag and the checked-out Git history. Return version and revision. Keep the SGR length cap in the caller. |

Call delivery only after successful main CI. Both delivery workflows return artifact and sha256 and retain the same-run upload for seven days. The digest covers the file inside the upload. Check the workflow result before using outputs. For a matrix, consume each named artifact separately and retain its digest per target. A single matrix output cannot represent all targets. Keep versioned builds, application smoke tests, detailed release metadata and publication in the application. Recheck the live tag before any write. The release workflow cannot publish or deploy.
