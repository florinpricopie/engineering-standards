# Mobile delivery

Apply the [common standard](../../standards/ci-cd.md) to each declared mobile target. Record application ID, release version, build number, supported API version and distribution channel. Android APK, Android App Bundle and iOS IPA are separate outputs when selected.

| ID | Requirement | Acceptance check |
| --- | --- | --- |
| MOB-01 | Check package identity, version, build number and signing identity against the intended channel. Keep signing credentials outside the artifact and logs. | Pass when package metadata and signer match the channel. Reject a debug signer for production or a reused store build number. |
| MOB-02 | Exercise the packaged app or its traceable installable derivative on a supported device or emulator. Record the input digest, platform, API revision and test result. | Pass a critical user flow on the candidate. Reject evidence from a different build or only from a development client. |

For an AAB, test APKs generated from the verified bundle. For iOS use an appropriately provisioned device build. A rehearsal may use a test identity and isolated backend. Recheck production signing and the final candidate before distribution. Store submission is a separate authorized operation.

For Field Service, retain the Expo Go and Maestro suite as early feedback. Exercise sign-in, opening a work order and attaching a photo on the packaged client as release evidence.
