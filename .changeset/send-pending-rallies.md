---
"volleybro": patch
---

### Changed

#### Record

- Send pending match records from any signed-in page, including after reopening the app or reconnecting.

#### Auth

- Send pending records before sign-out and let the recorder retry, cancel, or keep remaining records on this device.

### Fixed

#### Record

- Keep the rally’s recorder and editor when another member retries saving a set result.

#### Auth

- Keep the current page and account data when sign-out fails and show why the user is still signed in.
