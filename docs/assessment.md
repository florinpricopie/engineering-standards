# CI and release assessment

This is a static review of three project snapshots. The links below identify the exact inputs. The review did not execute workflows, inspect repository settings, audit every helper script or verify live registry access.

| Project | CI | Delivery | Publication | Supporting documentation |
| --- | --- | --- | --- | --- |
| SGR Monitoring | [CI](https://github.com/florinpricopie/sgr-monitoring/blob/24f90bfabb7565972867deacc6a6e1170da05ca8/.github/workflows/ci.yml) | [Delivery](https://github.com/florinpricopie/sgr-monitoring/blob/24f90bfabb7565972867deacc6a6e1170da05ca8/.github/workflows/delivery.yml) | [Release](https://github.com/florinpricopie/sgr-monitoring/blob/24f90bfabb7565972867deacc6a6e1170da05ca8/.github/workflows/release.yml) | [CI guide](https://github.com/florinpricopie/sgr-monitoring/blob/24f90bfabb7565972867deacc6a6e1170da05ca8/docs/ci-cd.md) · [Releases](https://github.com/florinpricopie/sgr-monitoring/blob/24f90bfabb7565972867deacc6a6e1170da05ca8/docs/releases.md) |
| ServiceDesk | [CI](https://github.com/florinpricopie/servicedesk/blob/a58b05e38bf62e16c89bbd4399d2c1f17a788d96/.github/workflows/ci.yml) | [Browser and verify-demo jobs](https://github.com/florinpricopie/servicedesk/blob/a58b05e38bf62e16c89bbd4399d2c1f17a788d96/.github/workflows/ci.yml) | [Release](https://github.com/florinpricopie/servicedesk/blob/a58b05e38bf62e16c89bbd4399d2c1f17a788d96/.github/workflows/release.yml) | [CI guide](https://github.com/florinpricopie/servicedesk/blob/a58b05e38bf62e16c89bbd4399d2c1f17a788d96/docs/ci-cd.md) · [Releases](https://github.com/florinpricopie/servicedesk/blob/a58b05e38bf62e16c89bbd4399d2c1f17a788d96/docs/releases.md) |
| Field Service | [CI](https://github.com/florinpricopie/field-service-mobile-java-aws/blob/023db370e9d91d1850213c2b406b241795f82d23/.github/workflows/ci.yml) | [SAM template](https://github.com/florinpricopie/field-service-mobile-java-aws/blob/023db370e9d91d1850213c2b406b241795f82d23/template.yaml) and [Expo app](https://github.com/florinpricopie/field-service-mobile-java-aws/blob/023db370e9d91d1850213c2b406b241795f82d23/apps/mobile/app.json) | No release workflow in snapshot | [Mobile testing](https://github.com/florinpricopie/field-service-mobile-java-aws/blob/023db370e9d91d1850213c2b406b241795f82d23/docs/mobile-testing.md) |

## Evidence against the [draft standard](../standards/ci-cd.md)

**Observed** means the workflow shows the control. **Documented** means some behavior relies on the project guide or a delegated script. **Review** identifies a specific unresolved check. None of these labels certifies runtime behavior.

**Gap** means the reviewed workflow lacks evidence for an applicable rule. **N/A** means the artifact family is outside scope. Field Service uses [AWS serverless](../profiles/delivery/serverless-aws.md) for its API and [mobile](../profiles/delivery/mobile.md) for its client. Both other projects use [container](../profiles/delivery/container.md).

| Rule | SGR Monitoring | ServiceDesk | Field Service |
| --- | --- | --- | --- |
| CI-01 | Observed. Read default, SHA references, checkout credentials disabled. | Observed. Same pattern. The actionlint Docker image uses a version tag, outside the action SHA rule. | Observed. Read-only default, actions pinned, credentials disabled. |
| CI-02 | Observed. 15 dependencies. External PRs skip realtime and integration. Release checks skip ordinary delivery. | Observed. 8 dependencies. Only CodeQL is expected to skip outside public runs. | Gap. Separate verify and mobile-e2e jobs without an aggregate check. |
| CI-03 | Documented. Node 24 policy tests and simulated release commands. Confirm mutation coverage. | Documented. Node 22 policy tests, actionlint and ShellCheck. Confirm mutation coverage. | Gap. No workflow policy test step. |
| CI-04 | Gap at snapshot. Private dispatch enabled. | Gap at snapshot. Manual dispatch bypasses the visibility guard. | Review. Check all jobs and manual paths before adoption. |
| SEC-01 | Documented. npm across application and CI dependencies. Verify malformed reports with fixtures. | Documented. npm and NuGet. Verify malformed reports with fixtures. | Gap. Maven verification and npm install lack an explicit blocking audit policy. |
| SEC-02 | Observed. Public JavaScript/TypeScript analysis. | Observed. Public JavaScript/TypeScript and C# analysis. | Gap. No CodeQL job in the reviewed YAML. Repository settings unknown. |
| REL-01 | Documented. Delegated to `release-version.sh`. | Observed. Inline Bash regular expression. | Gap. No stable release tag validator. |
| REL-02 | Review. Dispatch rehearses. Tag ancestry is checked. The prepare condition excludes forced and deleted events but lacks an explicit creation check. | Observed. Explicit creation guard and equality with current main at validation time. | Gap. Manual CI does not assemble a release candidate. |
| REL-03 | Observed. Release calls CI then delivery per platform. Assembly delegates to a script. | Observed. CI produces verified archives. Assembly compares each transferred digest. | Gap. No verified ZIP bundle or signed mobile artifact transfer. |
| REL-04 | Documented. Separate writers with tag and checksum checks. | Observed. Separate writers. Release job checks tag and checksums. | Gap. No release publication or tag recheck. |
| CTR-01 | Documented. Three images scanned, telemetry exercised on both platforms. | Documented. Two images scanned, archived demo exercised on both platforms. | N/A |
| CTR-02 | Review. Separate anonymous pull job. Confirm digest comparison. | Review. Pull checks inside package job. Confirm anonymous access and digest comparison. | N/A |
| AWS-01 | N/A | N/A | Review. SAM lint, build and HTTP checks for Java 21. Verify all six handlers against the final package. |
| AWS-02 | N/A | N/A | Gap. CodeUri points to source. No clean extraction of a portable release bundle. |
| MOB-01 | N/A | N/A | Gap. No signed application package or channel verification. |
| MOB-02 | N/A | N/A | Gap. Maestro runs in Expo Go on Android. Uploaded reports are test evidence for the development client only. |

## Implications

- Keep push filters local. SGR listens on main and ServiceDesk on all branches. Both also support pull requests and manual runs.
- Preserve the local summary job and its output. The SGR and ServiceDesk release workflows consume `summary == 'success'`, but their dependency lists and skip rules differ. A generic check that accepts all skipped jobs would weaken both.
- Test explicit creation semantics in SGR before claiming equivalence with ServiceDesk. The YAML difference alone does not demonstrate an unintended publication.
- Keep MQTT and telemetry checks in SGR. Keep ticket creation, EF migrations, NuGet and database rollback checks in ServiceDesk.
- For Field Service, first aggregate verify and mobile-e2e. Then verify the SAM bundle and the installable app separately. Docker Compose provides test dependencies and does not add a container release target.
