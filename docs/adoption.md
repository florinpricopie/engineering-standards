# Adopting v1

The [v1 interface](../contracts/v1.yml) defines the v1.0.0 contract. Keep private repository checks local under [CI-04](../standards/ci-cd.md#local-execution-for-private-repositories).

## Start with one change

1. Record the consumer revision, existing job names, permissions, pass and fail cases, and required artifacts. Choose a [delivery profile](../README.md#select-a-delivery-profile).
2. In the standards checkout install the locked dependencies and run the [local checks](../README.md#verify-a-change). From the consumer root run the following command with the absolute path to the reviewed standards checkout.

   ```sh
   node "$STANDARDS/.github/scripts/workflow-policy.mjs" .github/workflows
   ```

3. Compare behavior against the same source revision, lockfiles, reports and archive digests. Exercise failure paths with disposable files. Do not copy tokens or publish artifacts. Review every unexpected difference before replacing a local check.
4. For a public consumer only, replace every `REVIEWED_SHA` in the selected example with the same full 40-character commit SHA from a reviewed public release. Merge the selected jobs into the existing workflow. Include their IDs in its aggregate check. Keep existing application tests and expected skips.
5. Roll back by reverting the consumer change or restoring its previously verified SHA. Repeat local validation and check that required jobs and outputs are still present.

## Select the integration

| Starting point | Adopt first | Keep in the application |
| --- | --- | --- |
| [Node.js](../examples/node.yml) | Workflow policy, npm audit per lockfile, JavaScript analysis | SGR's 120-character version limit, trusted-event checks, MQTT and telemetry tests |
| [.NET with a web client](../examples/dotnet.yml) | Stable version syntax and frontend audit | Manual C# CodeQL build, SDK selection, NuGet, EF migrations and database rollback |
| Multi-platform releases | [Archive checksums](actions.md#verify-checksums) and native Trivy installation | Trusted filename list, source revision, registry identity and promotion order |

Examples live outside the workflows directory and cover only the selected jobs. The Node example assumes a root lockfile. SGR needs five separate audit targets. Give parallel uploads unique names. Use [image-scan](workflows.md#hand-off-an-image) only when a separate archive transfer is acceptable.

## Compatibility policy

The versioned surface includes component paths, required inputs, types, defaults, outputs, permissions and documented pass/fail behavior. The [action guide](actions.md) and [workflow guide](workflows.md) describe runtime prerequisites. No inherited secrets are required.

- **Patch** fixes a defect within the documented contract, including rejecting malformed input already excluded by the rules.
- **Minor** adds a component or an optional input that preserves existing defaults and behavior.
- **Major** removes or renames a component or input, changes a default, adds a mandatory permission or changes a passing case into a failure under a new rule.

Update the contract, migration notes, examples and regression tests in the same review. Keep the v1 contract available when introducing a new major. Track each consumer's pinned revision independently.
