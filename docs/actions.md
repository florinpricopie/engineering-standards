# Composite actions

Examples assume a checkout of this repository and Bash. In a consumer, use a full commit SHA for the external action reference. No action requires a token or a write permission.

## [validate-version](../actions/validate-version/action.yml)

```yaml
- id: stable
  uses: ./actions/validate-version
  with:
    version: ${{ inputs.version }}
```

Reads a string and returns the same string as `steps.stable.outputs.version` only if it meets REL-01. Use a string input and keep the original value intact. The caller chooses the event source and enforces length, tag and commit policies. Invalid input fails without writing a version. This action runs offline.

## [verify-checksums](../actions/verify-checksums/action.yml)

```yaml
- uses: ./actions/verify-checksums
  with:
    directory: dist
    files: |
      api.zip
      client.apk
```

Requires Python 3.9+ and a flat directory containing an ASCII `SHA256SUMS`. Each line contains a 64-digit SHA-256 hexadecimal digest, two spaces (or space and asterisk), then the filename. Names start with an ASCII letter, digit or underscore and may also contain dots, pluses and hyphens.

Supply the expected names independently of the manifest. The sets must match exactly. Duplicate entries, symlinks, missing files and digest mismatches fail the step. Unlisted files such as release notes are ignored. Publish only verified files. Preserve a trusted copy of the manifest or its digest across transfers. Someone replacing both an archive and its manifest could otherwise pass the check.

## [install-trivy](../actions/install-trivy/action.yml)

```yaml
- uses: ./actions/install-trivy
- run: trivy --version
```

Requires Linux X64 or ARM64, curl, sha256sum, tar and network access to GitHub Releases. The installer uses the runner architecture even when the image target differs. It checks the archive against the pinned digest, extracts the executable into a unique runner temporary directory and adds it to PATH for subsequent steps. Scan commands, database updates and severity thresholds belong to the caller.

The initial pin matches SGR's Trivy 0.77.0. When upgrading, review [upstream checksums](https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_checksums.txt), update both digests and the version in [install.sh](../actions/install-trivy/install.sh), and verify both binaries in Linux. ServiceDesk currently runs a digest-pinned scanner container. Adopting the CLI would require a separate compatibility review.

## Verification

Run the [repository checks](../README.md). Local tests parse the manifests and execute the Bash steps with isolated runner files. The corrupt-download test replaces curl. After public adoption use a public repository rehearsal to check runner expression handling, output propagation, real downloads and PATH changes.
