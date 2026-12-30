# AWS serverless delivery

Apply the [common standard](../../standards/ci-cd.md) to a SAM application. For Field Service the proposed release contains a portable SAM template and the Lambda ZIP files it references. Functions may share one archive. Record runtime, architecture and handler for each function.

| ID | Requirement | Acceptance check |
| --- | --- | --- |
| AWS-01 | Lint the SAM template, build for the declared architecture and test handlers through representative API requests. Check every function against the packaged template and its code. | Pass when every handler resolves and the API smoke test succeeds. Reject a missing handler, an incompatible native dependency or an undeclared architecture. |
| AWS-02 | Verify template and package checksums after unpacking in a clean directory. Resolve every local CodeUri within the bundle. Include parameter names and examples without live credentials. | Pass when the extracted bundle works without the source checkout. Reject an absent ZIP, a source-only path such as apps/api/ or a secret value in the example. |

For a rehearsal, run SAM validation and exercise the extracted package locally with isolated data. For an authorized deployment, stage those same verified ZIPs in S3, retain the resulting template and review the CloudFormation change set. Record stack and artifact revisions for rollback. Publishing a downloadable bundle does not require updating a stack.

For image functions substitute a verified image digest for the ZIP checks and apply the [container profile](container.md). Keep template validation and handler checks.
