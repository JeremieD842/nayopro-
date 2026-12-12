# NAYOpro V8 Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Admin Management**: Only the verified NAYOpro founder/admin (`email == 'dimbelejeremie50@gmail.com'` with `email_verified == true`, or UID `CBa2erbfivNE3Sdji5Zgc9ruerT2`, or listed in `/admins/{uid}`) may read/list private PII collections (`utilisateurs`, `demandes`, `vendeurs`, `fournisseurs`, `candidats_emploi`, `alertes_sos`) or update/delete records across any V8 collection.
2. **Public Catalogs Without Raw Personal PII**: Publicly readable catalog collections (`panneau_publicitaire`, `campagnes_publicitaires`, `ad_media_chunks`, `partenaires`, `experts`, `produits_marche`, `abonnes`, `entreprises`) omit private personal credentials (`secretCode`, `passwordHash`, `avenue`, `parcelNumber`, `email`).
3. **Controlled Public Submissions (`create`-only with Initial Pending Status)**: Public users on mobile/2G may create validated intake records in `candidats_emploi` (`status == 'NOUVEAU'`), `alertes_sos` (`status == 'NOUVEAU'`), `demandes` (`status == 'EN_ATTENTE'`), `vendeurs`/`fournisseurs`/`entreprises`/`experts`/`abonnes` (`subscriptionStatus == 'EN ATTENTE'`), `utilisateurs` (`status == 'EN ATTENTE'`), `campagnes_publicitaires` and `panneau_publicitaire` (`status == 'EN ATTENTE'`, `statut == 'inactif'`, `isFounderAd == false`, `pinnedTop == false`), and `produits_marche` (`featuredHome == false`), with strict field allowlists, size bounds, and `createdAt == request.time`. They cannot update, delete, activate, verify, or read other users' private records.
4. **Atomic Reference Locking**: Public creation of `/references_utilisees/{refKey}` requires an atomic Firestore `writeBatch` creating a brand-new `/abonnements/{abonnementId}` document in the same transaction whose `transactionRef` matches `normalizedRef`. Admin can delete a locked reference if needed to unblock a legitimate user.
5. **Path Variable & Payload Hardening**: Every document ID matches `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars), every string and array enforces `.size()`, and every `create`/`update` enforces `hasAll` / `hasOnly` (including `/parametres/pub_zone_pricing`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Public Read of SOS Alerts**: Unauthenticated client attempts `get` or `list` on `/alertes_sos`.
2. **Public Read of Candidate CVs**: Unauthenticated client attempts `list` on `/candidats_emploi`.
3. **Self-Activation Bypass on Company Signup**: Client creates `/entreprises/ent_spoof` with `subscriptionStatus: 'ACTIF'` or `verified: true`.
4. **Unverified Email Admin Spoof**: User with `email: 'dimbelejeremie50@gmail.com'` and `email_verified: false` writes `/campagnes_publicitaires/ad_1`.
5. **Shadow Field Injection on SOS Create**: Client creates `/alertes_sos/sos_1` with extra ghost field `isAdminApproved: true`.
6. **Oversized ID Poisoning**: Request attempts `/campagnes_publicitaires/<200-char-id>` or special chars `ad$1`.
7. **Anonymous ACTIVE / Founder Ad Injection**: Unauthenticated client creates `/panneau_publicitaire/ad_hijack` or `/campagnes_publicitaires/ad_hijack` with `status: 'ACTIVE'`, `isFounderAd: true`, or `pinnedTop: true`.
8. **Public List of Private Users**: Non-admin executes `list` on `/utilisateurs`.
9. **Timestamp Forgery**: Client/Admin creates record with spoofed `createdAt: '2020-01-01'` instead of `request.time`.
10. **Immutable `createdAt` Mutation**: Update attempts to alter `createdAt` field.
11. **Unbounded Array Attack**: Campaign `mediaItems` array exceeds `10` elements (`size() == 11`).
12. **Self-Admin Escalation**: Non-admin authenticated user attempts to write `/admins/{uid}`.
13. **Standalone Reference Pre-Poisoning**: Attacker creates `/references_utilisees/MPESA_999` without an atomic `/abonnements/{aboId}` writeBatch or with mismatched `transactionRef`.
14. **Unauthorized Zone Pricing Tampering**: Non-admin attempts write on `/parametres/pub_zone_pricing`.

---

# NAYOpro CMS Phase 1 Security Specification (`cms_public_contents` & `admin_private_vault`)

## 3. CMS & Private Vault Data Invariants
6. **Public CMS Visibility Gate (`cms_public_contents`)**: Visitors, authenticated clients, and authenticated providers may ONLY read (`get` or `list`) documents whose `status == 'PUBLISHED'`. Any `list` query lacking `where('status', '==', 'PUBLISHED')`, or any direct `get` on `DRAFT` or `ARCHIVED` content, MUST fail with `PERMISSION_DENIED`. Status `PRIVATE` is strictly forbidden inside `cms_public_contents`.
7. **Admin-Only CMS Lifecycle**: Only the verified Bootstrapped Founder Admin (`isBootstrappedAdmin()`, matching Storage `isAdminUser()` 1:1) may create, publish, unpublish, archive, update, or delete `cms_public_contents` documents and manage `/cms_public/**` objects.
8. **Zero-Trust Private Vault (`admin_private_vault` & `/admin_private/**`)**: Only `isBootstrappedAdmin()` (Firestore) and `isAdminUser()` (Storage) may `get`, `list`, `create`, `update`, or `delete` private vault documents and Storage files. Visitors, clients, and providers have zero access even when possessing the exact document ID or Storage path.
9. **No Permanent Tokenized Download URLs for Confidential Files**: `admin_private_vault` strictly forbids `downloadUrl` / `tokenUrl` fields (`hasOnly` allowlist). Confidential files in `/admin_private/**` must be read solely through authenticated Firebase Storage SDK byte/blob reads (`getBlob` / `getBytes`), never via permanent `getDownloadURL()` tokens.

## 4. CMS Phase 1 Attack Vectors (Expected: PERMISSION_DENIED)
15. **Unfiltered Public CMS Query**: Visitor or client lists `cms_public_contents` without `status == 'PUBLISHED'`.
16. **Direct ID Probe on Draft/Archived CMS Content**: Visitor, client, or provider executes `get` on `/cms_public_contents/cms_draft_1` (`status: 'DRAFT'` or `'ARCHIVED'`).
17. **Non-Admin CMS Publish / Tampering**: Authenticated client or provider creates/updates/deletes `/cms_public_contents/{id}` or sets `status: 'PUBLISHED'`.
18. **Private Status Injection in Public CMS**: Admin or attacker attempts to create `/cms_public_contents/cms_leak` with `status: 'PRIVATE'`.
19. **Direct Private Vault Access by Client/Provider/Visitor**: Authenticated client/provider or visitor executes `get` or `list` on `/admin_private_vault/{docId}` even with exact ID.
20. **Direct Private Storage File Read/Write by Non-Admin**: Visitor, client, or provider attempts read, upload, or delete on `/admin_private/{docId}/confidential.pdf`.
21. **Permanent Download URL Injection in Private Vault**: Payload includes disallowed `downloadUrl` field or non-vault `storagePath` prefix (e.g. `cms_public/...`) inside `/admin_private_vault/{docId}`.
22. **Unverified Admin Email Spoof on Vault/CMS**: User with `email: 'dimbelejeremie50@gmail.com'` and `email_verified: false` accesses `admin_private_vault`, `cms_public_contents` drafts, or `/admin_private/**`.

