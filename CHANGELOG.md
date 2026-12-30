# Changelog

## v1.0.0

First public release under the MIT license.

- Three composite actions validate stable versions, verify SHA-256 manifests and install Trivy.
- Ten reusable workflows cover policy, security, language builds, delivery and release eligibility.
- Delivery profiles describe container, AWS serverless and mobile evidence.
- The [v1 interface](contracts/v1.yml) records inputs, outputs and permissions. Follow the [adoption guide](docs/adoption.md) to pin a revision and test it before rollout.

Applications retain responsibility for smoke tests, deployment and publication. Private CI/CD runs locally.
