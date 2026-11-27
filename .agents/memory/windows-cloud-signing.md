---
name: Windows cloud signing choice
description: Operator-selected managed publisher signing for Windows Jacob releases.
---

Use Microsoft Artifact Signing Public Trust as the selected setup route for
Windows Jacob publisher signing, subject to provider eligibility and identity
validation.

**Why:** The operator selected “No, set up cloud signing” after the managed
Microsoft service was recommended instead of a locally held certificate.

**How to apply:** Establish the authorized Azure subscription and confirm
recurring charges before creating billable signing resources. Provider identity
validation requires the operator. This choice does not authorize publication,
replacement of installed applications, or treating a signature as native
workflow acceptance. Keep cloud application hosting independent of the signing
provider; selecting Azure signing does not migrate the White Label Google host.
