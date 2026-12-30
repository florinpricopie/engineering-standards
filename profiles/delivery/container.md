# Container delivery

Apply the [common standard](../../standards/ci-cd.md) to OCI images. Declare services, platforms, registry visibility and any offline archive. SGR and ServiceDesk require Linux AMD64 and ARM64, public GHCR pulls and downloadable demos.

| ID | Requirement | Acceptance check |
| --- | --- | --- |
| CTR-01 | Scan each runtime image before export. Block fixable High and Critical findings. Keep unfixed findings visible. For offline delivery load each archive on a clean runner, check platform and revision, then exercise the application. | Pass when every target runs the expected revision. Reject a missing ARM64 archive, a fixable High finding or an archive that only works with a warm image cache. |
| CTR-02 | Publish the verified images without rebuilding. Check manifest coverage and pull each service on every declared platform before announcing the release. Use anonymous access for public images and a separate read-only identity for private images. | Match pulled digests to verified builds. A public image requiring credentials blocks release creation. Record partial pushes before retrying. |

Keep registry write permission separate from GitHub Release write permission. Verify image access before creating the release. A private registry test must also confirm the intended access restriction.
