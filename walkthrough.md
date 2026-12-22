# Security Summary

**Reviewed Files**: `firestore.rules`, `firebase-blueprint.json`, `src/lib/firestoreSync.ts`, `server.ts`
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Default Fallback Rule | `firestore.rules` | 18 | The catch-all rule allowed broad access for the founder account instead of denying unmatched paths by default. | High | Fixed | Replaced with `match /{document=**} { allow read, write: if false; }`. |
| Hardcoded Founder Email | `firestore.rules` | 11, 1736 | The Boss email address was written directly inside the rules file. | High | Fixed | Removed all email strings, API keys, and codes from `firestore.rules`; admin checks use the `admins` collection (and founder UID). |
| Secret Ad Zone Exposure | `firestore.rules`, `src/lib/firestoreSync.ts` | 1300–1420 | Public queries could read ad documents containing secret targeting fields (`zone_secrete`, `continent_secret`, `pays_secret`, `province_secrete`, `ville_secrete`, `allProvinces`). | High | Fixed | Added `hasSecretAdFields()` blocker across `publications`, `pubs`, `videos`, `images`, `publicites`, `campagnes_publicitaires`, `panneau_publicitaire`, and `produits_marche`; locked `campagnes_publicitaires` and `panneau_publicitaire` reads to Admin only; public clients receive filtered, secret-stripped ads from `/api/public/bootstrap`. |
| User Record Isolation | `firestore.rules` | 1711–1776 | Signed-in users could not properly read/update their own `users` / `utilisateurs` profile by Firebase Auth UID. | Medium | Fixed | Restricted `users` and `utilisateurs` reads/updates strictly to `request.auth.uid == userId` (no cross-user reads, no listing, no role/status escalation) or Admin. |
| Missing Auth on Catalog Writes | `firestore.rules` | 1213, 1542 | `produits_marche` allowed unauthenticated creation; `publications` restricted creation to admins without owner rules. | High | Fixed | Required `isSignedIn()` for creating `publications`, `publicites`, and `produits_marche`, enforced `ownerUid`/`sellerId == request.auth.uid` for updates/deletes (or Admin), and blocked secret targeting fields on non-admin writes. |
| Missing Moderation Rules | `firestore.rules` | 2192–2232 | `signalements` and `remarques_clients` had no dedicated ruleset blocks. | Medium | Fixed | Added validated blocks requiring sign-in to create and Admin-only access to read, update, or delete. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Server-Side Ad Filtering | `server.ts:3033–3048` | `/api/public/bootstrap` filters by visitor zone and strips all 6 secret targeting fields before sending JSON (`SECRET_LEAKED: 0`). |
| Admin Registry | `firestore.rules:1075–1090` | `admins` reads and writes are restricted strictly to authenticated Admins verified in the `admins` collection. |
| Secrets & Email 2FA | `firestore.rules`, `server/nayoproCoreRoutes.ts` | Zero Resend keys, admin codes, or Boss email in Firestore rules; Email-only 2FA (10 min, zero OTP shown on screen) remains unchanged. |
| Rules Static Validation | `firestore.rules` | Passed `npx eslint firestore.rules` and deployed via Firebase Rules deploy. |

## PoC Verification

### Public Read of Secret Ad Targeting Fields
#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive Field Exposure in Public Reads |
| Impact | High |
| Affected File | `firestore.rules:1299–1420`, `src/lib/firestoreSync.ts:2011–2056` |
| Test Scenario | Unauthenticated visitor queries `/publicites`, `/campagnes_publicitaires`, or `/panneau_publicitaire` directly, or calls `/api/public/bootstrap`. |

#### How It Was Fixed
Blocked non-admin reads on `campagnes_publicitaires` and `panneau_publicitaire`, blocked non-admin reads/writes on any `publicites` or `publications` document carrying secret targeting fields via `hasSecretAdFields()`, and routed public visitors through `/api/public/bootstrap`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Anonymous client queries `campagnes_publicitaires` or `panneau_publicitaire` | Rejected (`allow get/list: if isAdmin()`) |
| 2 | Anonymous client queries `publicites` containing `zone_secrete` | Rejected (`!hasSecretAdFields(resource.data)` fails) |
| 3 | Client fetches `/api/public/bootstrap` | All 6 secret fields stripped (`SECRET_LEAKED: 0 []`) |

#### Conclusion
**Fix Verified** - No unauthenticated or non-admin user can read secret ad zone fields from Firestore or public API responses.

### Cross-User Profile Access & Escalation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthorized Read/Modify of Other Users |
| Impact | High |
| Affected File | `firestore.rules:1710–1776` |
| Test Scenario | Signed-in user A tries to `list` `/users`, `get` `/users/userB`, or `update` their own doc to set `role: "ADMIN"`. |

#### How It Was Fixed
Enforced `request.auth.uid == userId` on `get`, `create`, and `update`, restricted `list` and `delete` to `isAdmin()`, and locked `role` and `status` unchanged during self-updates.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User A calls `list` on `/users` | Rejected (`allow list: if isAdmin()`) |
| 2 | User A calls `get` on `/users/userB` | Rejected (`request.auth.uid == userId` is false) |
| 3 | User A calls `update` on `/users/userA` with `role: "ADMIN"` | Rejected (`incoming().role == existing().role` and `affectedKeys().hasOnly(...)` fail) |

#### Conclusion
**Fix Verified** - Users can only read and update permitted profile fields on their own UID document.
