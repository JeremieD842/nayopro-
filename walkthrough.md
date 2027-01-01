# Security Summary

**Reviewed Files**: `firestore.rules`, `storage.rules`, `server/serverContext.ts`, `server/nayoproCoreRoutes.ts`, `server/routes-admin-ops.ts`, `server/routes-ciel-ouvert.ts`, `src/components/NayoWalletDebtModule.tsx`, `src/components/NayoProtectionClaimsModule.tsx`
**Issues Resolved in Phase 1**: 10

### Issues Resolved (Phase 1)
| Area | File | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|
| Session Signing Secret Fallback | `server/serverContext.ts` | When `SESSION_SECRET` was unset and the vault key was unavailable, the server fell back to a predictable static string. | High | Fixed | Replaced with a random 32-byte in-memory secret (`crypto.randomBytes(32)`) and logged a security warning. |
| Admin Payment Double Validation & Lock Leak | `server/routes-admin-ops.ts` | Re-submitting an admin decision on an already-validated payment could extend the subscription again, and unexpected errors could leave a payment reference lock stuck. | High | Fixed | Rejected decisions on already-validated payments with HTTP 409, added cross-collection duplicate reference locking inside `try/finally`, and verified `saveDatabase()` succeeded before responding. |
| Commerce Escrow & Wallet Protections | `server/nayoproCoreRoutes.ts` | Sellers could mark unpaid orders as shipped, buyers could open duplicate disputes, test orders could reach release/refund logic, withdrawal rounding allowed sub-cent values, and refunds lacked a locked-escrow check. | High | Fixed | Required `escrowStatus === 'LOCKED'` for shipping, status updates, and refunds; blocked duplicate open disputes; excluded test orders from wallet credits; enforced >= $1.00 and 2-decimal precision on withdrawals; added audit logging and `saveDatabase()` rollback checks. |
| Uploaded Media Validation | `server/nayoproCoreRoutes.ts` | Commerce KYC photos, product photos, and dispute evidence photos did not enforce safe image MIME types or URL schemes. | Medium | Fixed | Restricted uploads to safe JPG/PNG/WebP base64 images or valid `https://` / relative paths. |
| Client-Only Fake Debt Settlement | `src/components/NayoWalletDebtModule.tsx` | Module loaded a demo debt record and marked debts as `PAYEE` / `VALIDE` purely inside browser `localStorage` without server verification. | High | Fixed | Removed the demo debt record and replaced browser-only settlement with a clear notice that server-side Mobile Money verification and Admin approval are required. |
| Client-Only Fake Claim Notification | `src/components/NayoProtectionClaimsModule.tsx` | Module loaded a demo claim record and displayed a confirmation claiming an automatic message had been sent to the vendor when nothing was sent. | Medium | Fixed | Removed the demo claim record and updated the confirmation to state clearly that the draft is stored locally only and no message was sent. |
| Privileged User Profile Fields & Admin Verification | `firestore.rules` | Owner profile updates did not block modifying privileged subscription, wallet, or verification fields; `isFounderAdmin()` did not check `email_verified`. | High | Fixed | Added `email_verified == true` to founder admin checks and blocked owner modification of role, status, subscription, wallet, verification, and session version fields on `users` and `utilisateurs`. |
| Payment Reference Pre-Poisoning | `firestore.rules` | Any signed-in user could write arbitrary standalone documents to `references_utilisees`. | High | Fixed | Restricted creation to strict field validation matching the app's atomic batch format and required an `abonnements` document created in the same batch via `existsAfter()`. |
| Directory Creation Ownership | `firestore.rules` | Any signed-in user could create `experts`, `entreprises`, `abonnes`, or `cvs` records without ownership checks or pending subscription enforcement. | Medium | Fixed | Added ownership checks (`isValidOwnCreate`) and prevented non-admin creation with active subscription or verified status. |
| Legacy Storage Upload Limits | `storage.rules` | Legacy paths (`users/`, `products/`, `orders/`, `public/`, `uploads/`) allowed unrestricted file sizes and types, and non-admins could overwrite or delete order files. | High | Fixed | Added size and media/PDF content-type restrictions across all legacy paths and restricted `orders/` updates and deletes to Admin only. |

### Safeguards Verified Earlier
| Area | File | How It's Protected |
|---|---|---|
| Default Fallback Rule | `firestore.rules` | Unmatched paths default to `allow read, write: if false;`. |
| Secret Ad Field Protection | `firestore.rules`, `server.ts` | `hasSecretAdFields()` prevents non-admin access to targeting fields; public API strips all 6 secret fields. |
| Ciel Ouvert Server-Side Persistence | `server/cielOuvertFirestore.ts` | `ciel_ouvert_tables` and `ciel_ouvert_orders` are denied to direct browser clients and written only by the server. |
| LiveKit Token Scopes | `server/routes-ciel-ouvert.ts` | Tokens read credentials strictly from environment variables, limit TTL explicitly, and grant publish rights only to the table owner. |

## PoC Verification

### Double Validation of Admin Payment Decisions
#### Summary
| Field | Value |
|---|---|
| Issue Type | Duplicate Financial State Transition |
| Impact | High |
| Affected File | `server/routes-admin-ops.ts` (`POST /api/admin/payments/:id/decision`) |
| Test Scenario | Sending `decision: "VALIDER"` or `decision: "REFUSER"` twice for the same payment ID. |

#### How It Was Fixed
Checked `payment.status === 'Validé' || payment.statut === 'valide'` before processing, returned HTTP 409 immediately, serialized reference checks with `acquirePaymentRefLock` inside `try/finally`, and checked `saveDatabase()` before returning success.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | First `VALIDER` request runs on pending payment | Lock acquired, duplicate ref checked, saved to disk, returns 200 |
| 2 | Second `VALIDER` or `REFUSER` request runs on same payment | Returns HTTP 409 `PAYMENT_ALREADY_VALIDATED` |
| 3 | Unexpected error during processing | `finally` block always releases the reference lock |

#### Conclusion
**Fix Verified** - Verified via static code inspection, TypeScript compilation, and production build.

### Unpaid Order Shipping, Duplicate Disputes, and Client-Side Debt Settlement
#### Summary
| Field | Value |
|---|---|
| Issue Type | Financial Workflow Bypass & False Confirmation |
| Impact | High |
| Affected File | `server/nayoproCoreRoutes.ts`, `src/components/NayoWalletDebtModule.tsx`, `src/components/NayoProtectionClaimsModule.tsx` |
| Test Scenario | Attempting to ship an unpaid order, opening two disputes on one order, withdrawing sub-cent fractions, or settling a 20% vendor debt from the browser alone. |

#### How It Was Fixed
Enforced `escrowStatus === 'LOCKED'` and excluded test orders on server escrow transitions, rejected duplicate open disputes with HTTP 409, enforced integer-cent validation >= $1.00 on withdrawals, removed fake demo records from client wallet/claims modules, and blocked browser-only `PAYEE` settlement.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Seller calls `/ship` on `EN_ATTENTE_PAIEMENT` order | Returns HTTP 400 |
| 2 | Buyer calls `/dispute` twice on same locked order | Second call returns HTTP 409 |
| 3 | User submits withdrawal for `0.001` USD | Returns HTTP 400 |
| 4 | Vendor submits debt screenshot in browser | No local `PAYEE` write; user sees honest notice requiring server verification |

#### Conclusion
**Fix Verified** - Verified via TypeScript compilation, Vite build, server unit tests (5/5), ESLint rules validation, and Firestore contract tests (20/20).

### Privileged Field Tampering and Reference Poisoning in Security Rules
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthorized Write / Data Tampering |
| Impact | High |
| Affected File | `firestore.rules`, `storage.rules` |
| Test Scenario | Signed-in user attempts to modify `subscriptionStatus`/`verified`/`balanceUsd` on their profile, write a standalone `references_utilisees` record, or upload an unrestricted executable to Storage. |

#### How It Was Fixed
Blocked privileged field mutations on user profile updates, enforced `existsAfter()` batch integrity on `references_utilisees` creates, added `email_verified == true` to founder admin checks, and enforced file type and size limits on legacy Storage paths.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User updates own doc changing `subscriptionStatus` to `ACTIF` | Denied by `hasNoPrivilegedUserFieldChange()` |
| 2 | User creates standalone `references_utilisees` doc without `abonnements` doc | Denied by `existsAfter()` |
| 3 | User uploads disallowed file type or overwrites `orders/` file in Storage | Denied by updated `storage.rules` |

#### Conclusion
**Fix Verified** - Passed `npx eslint firestore.rules` and `firestore.rules.test.ts` contract suite (20/20). Rules have NOT been deployed to production (dev-only awaiting founder authorization).

## Phase 2 — Public PII Protection & Form Hardening

### Issues Resolved (Phase 2)
| Area | File | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|
| Public CV & WhatsApp Scraping | `firestore.rules`, `src/lib/firestoreSync.ts`, `src/components/JobsView.tsx` | `cvs/{id}` allowed public reads including plaintext `whatsapp` numbers; `cvFromDoc()` returned them unconditionally; `JobsView.tsx` displayed them publicly. | Critical | Fixed | Restricted `cvs/{id}` reads to Admin or owner only; attached `ownerUid` on create; scoped `subscribeCvsPaginated()` to Admin/owner; stripped `whatsapp` in `cvFromDoc()` for non-admins; updated confirmation notice. |
| Public Subscriber Registry | `firestore.rules`, `src/lib/firestoreSync.ts` | `abonnes/{id}` allowed unauthenticated public reads exposing subscriber statuses, dates, names, and matricules. | High | Fixed | Restricted `abonnes/{id}` reads to Admin or owner only; skipped public `fetchOnlineSubscribers(false)` when not Admin signed in. |
| Directory PII & Inactive Profile Exposure | `firestore.rules`, `src/lib/firestoreSync.ts`, `src/components/ExpertsView.tsx` | `experts/{id}` and `entreprises/{id}` allowed public reads of non-active profiles and did not block legacy contact/KYC fields; `providerFromDoc()` and `fetchOnlineEntreprises()` returned phone/WhatsApp publicly. | High | Fixed | Added `hasPrivatePiiFields()` and `isPublicActiveDirectoryDoc()` requiring `ACTIF` and no phone/WhatsApp/email/KYC/address fields; filtered `subscribeExpertsPaginated()` by `ACTIF` in Firestore; stripped contacts for non-admins; enforced pending status for non-admin direct submissions. |
| Server Public Sanitizers | `server/store.ts` | `sanitizePublicProvider()` omitted `whatsapp`/`telephone`/legacy KYC keys; `sanitizePublicCielOuvertTable()` returned `sellerPhone` and `transactionRef`. | High | Fixed | Stripped `whatsapp`, `telephone`, `voterCardRef`, `idDocPhotoUrl`, `verificationVideoUrl` from public provider responses and stripped `sellerPhone` and `transactionRef` from public Ciel Ouvert table responses. |
| Subscription Proof Hash Spoofing | `server/routes-pubs.ts` | `rawProofHash || serverProofHash` trusted a client-supplied hash over the server SHA-256 hash, allowing duplicate-screenshot bypass. | High | Fixed | Always prefer `serverProofHash` over client-supplied `rawProofHash`. |
| Bibliotheque Fake Purchase & Input Limits | `server/routes-bibliotheque.ts`, `src/components/BibliothequeView.tsx` | `/api/bibliotheque/buy` accepted client `amount` and falsely confirmed paid book purchases without verified payment; `/books` and `/view` lacked rate limits and strict media checks. | High | Fixed | Enforced server-side book prices and returned HTTP 402 (`PAYMENT_VERIFICATION_REQUIRED`) for paid books (free books only directly); added rate limits, signature image validation, cover URL validation, server-derived viewer keys, and replaced `window.alert()` with inline feedback. |

### Phase 2 Verification Note
- `firestore.rules` and `storage.rules` remain **UNDEPLOYED** in production, prepared locally awaiting separate founder authorization after verification on the real Admin account.

