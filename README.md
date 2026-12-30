# Engineering standards

**v1.0.0 · [MIT](LICENSE)**

Share CI and release checks across applications while keeping deployment and publication under each project's control. The [v1 interface](contracts/v1.yml) covers three [composite actions](docs/actions.md) and ten [reusable workflows](docs/workflows.md).

## Start here

Follow the [release lifecycle](standards/release-lifecycle.md) from PR checks through main delivery, stable tags and optional deployment. Review [branch rules](standards/branching.md) and the [example pipeline](examples/lifecycle.yml) before adoption.

1. Select the affected artifact families below and review the [common rules](standards/ci-cd.md).
2. Read the [assessment](docs/assessment.md) for the differences between SGR Monitoring, ServiceDesk and Field Service.
3. Follow the [adoption guide](docs/adoption.md) for examples, compatible changes and rollback.
4. For a public caller, resolve the release and review the returned commit. Replace REVIEWED_SHA in the example with its full 40-character SHA.

```sh
git ls-remote https://github.com/florinpricopie/engineering-standards.git refs/tags/v1.0.0
```

For example, add this step to a public job that receives a version input.

```yaml
- uses: florinpricopie/engineering-standards/actions/validate-version@REVIEWED_SHA
  with:
    version: ${{ inputs.version }}
```

The action checks version syntax. The application still decides which commit may be released.

## Select a delivery profile

Use the ten common rules plus the rules for each output, as described in [ADR 003](docs/decisions/003-delivery-profiles.md).

| Deliverable | Profile | Evidence |
| --- | --- | --- |
| SGR and ServiceDesk demos | [Container](profiles/delivery/container.md) | Scanned images, clean archive tests and verified registry pulls |
| Field Service API | [AWS serverless](profiles/delivery/serverless-aws.md) | Portable SAM template, ZIPs and handler checks |
| Field Service client | [Mobile](profiles/delivery/mobile.md) | Signing identity and packaged application tests |

## Maintaining the baseline

When changing a rule, keep its identifier stable, add a passing and a failing example, and update the assessment for all applicable projects. Record any exception with its rationale, affected rule, owner and review trigger. Recheck the source revisions before treating the assessment as current.

## Verify a change

Use Node.js 24, npm, Bash, Python 3.9+, jq and sha256sum from the repository root.

```sh
npm ci --prefix .github --ignore-scripts
npm test --prefix .github
npm run check --prefix .github
npm audit --prefix .github --audit-level=moderate
```

**Private repositories run CI/CD locally only.** Use the commands above. Never dispatch GitHub Actions for private development. The [CI workflow](.github/workflows/ci.yml) and all ten reusable workflows require public visibility at job level, including manual runs. Skipped events may still appear in GitHub. See [CI-04](standards/ci-cd.md#local-execution-for-private-repositories).

The checks compare the thirteen interfaces with their contracts and test the adoption examples. They also cover local Markdown file targets, matching rule IDs, workflow permissions, action references, event conditions and the aggregate result. They do not check remote URLs, heading fragments or the current state of either application. See [Contributing](CONTRIBUTING.md) for the review process and [Changelog](CHANGELOG.md) for progress.
