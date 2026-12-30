#!/usr/bin/env bash
set -euo pipefail

version=0.77.0
case "$RUNNER_OS/$RUNNER_ARCH" in
  Linux/X64)
    suffix=64bit
    sha=c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6
    ;;
  Linux/ARM64)
    suffix=ARM64
    sha=fd74c0251b136a68532f1cdbe38c3a52c2da1b4f11b0b81f643babfbc36ca595
    ;;
  *)
    echo 'Trivy requires a Linux X64 or ARM64 runner' >&2
    exit 1
    ;;
esac

dir=$(mktemp -d "${RUNNER_TEMP:?}/trivy.XXXXXXXX")
cd "$dir"
curl --fail --silent --show-error --location --proto '=https' --retry 3 --max-time 120 \
  -o trivy.tgz "https://github.com/aquasecurity/trivy/releases/download/v$version/trivy_${version}_Linux-$suffix.tar.gz"
actual=$(sha256sum trivy.tgz)
if [[ ${actual%% *} != "$sha" ]]; then
  echo 'Trivy checksum mismatch' >&2
  exit 1
fi
tar -xzf trivy.tgz trivy
test -x trivy
rm trivy.tgz
printf '%s\n' "$dir" >> "$GITHUB_PATH"
