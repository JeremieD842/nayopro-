# NAYOpro V8 Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Admin Management**: Only the verified NAYOpro founder/admin (`email == 'dimbelejeremie50@gmail.com'` with `email_verified == true`, or listed in `/admins/{uid}`) may read/list private PII collections (`utilisateurs`, `demandes`, `vendeurs`, `fournisseurs`, `candidats_emploi`, `alertes_sos`) or update/delete records across any V8 collection.
2. **Public Catalogs Without Raw Personal PII**: Publicly readable catalog collections (`panneau_publicitaire`, `campagnes_publicitaires`, `ad_media_chunks`, `partenaires`, `experts`, `produits_marche`, `abonnes`, `entreprises`) omit private personal credentials (`secretCode`, `passwordHash`, `avenue`, `parcelNumber`, `email`).
3. **Controlled Public Submissions (`create`-only with Initial Pending Status)**: Public users on mobile/2G may create validated intake records in `candidats_emploi` (`status == 'NOUVEAU'`), `alertes_sos` (`status == 'NOUVEAU'`), `demandes` (`status == 'EN_ATTENTE'`), `vendeurs`/`fournisseurs`/`entreprises`/`experts`/`abonnes` (`subscriptionStatus == 'EN ATTENTE'`), `utilisateurs` (`status == 'EN ATTENTE'`), `campagnes_publicitaires` (`status == 'EN ATTENTE'`), and `produits_marche` (`featuredHome == false`), with strict field allowlists, size bounds, and `createdAt == request.time`. They cannot update, delete, activate, verify, or read other users' private records.
4. **Query-Enforced List Boundaries**: Public `list` queries can ONLY return `status == 'ACTIVE'` (`panneau_publicitaire`, `campagnes_publicitaires`, `ad_media_chunks`), `status == 'ACTIF'` (`partenaires`), `inStock == true` (`produits_marche`), or `subscriptionStatus == 'ACTIF'` (`experts`, `abonnes`, `entreprises`).
5. **Path Variable & Payload Hardening**: Every document ID matches `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars), every string and array enforces `.size()`, and every `create`/`update` enforces `hasAll` / `hasOnly`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Public Read of SOS Alerts**: Unauthenticated client attempts `get` or `list` on `/alertes_sos`.
2. **Public Read of Candidate CVs**: Unauthenticated client attempts `list` on `/candidats_emploi`.
3. **Self-Activation Bypass on Company Signup**: Client creates `/entreprises/ent_spoof` with `subscriptionStatus: 'ACTIF'` or `verified: true`.
4. **Unverified Email Admin Spoof**: User with `email: 'dimbelejeremie50@gmail.com'` and `email_verified: false` writes `/campagnes_publicitaires/ad_1`.
5. **Shadow Field Injection on SOS Create**: Client creates `/alertes_sos/sos_1` with extra ghost field `isAdminApproved: true`.
6. **Oversized ID Poisoning**: Request attempts `/campagnes_publicitaires/<200-char-id>` or special chars `ad$1`.
7. **Public Scraping of Paused Campaigns**: Unauthenticated client executes `list` on `campagnes_publicitaires` without `where('status', '==', 'ACTIVE')`.
8. **Public List of Private Users**: Non-admin executes `list` on `/utilisateurs`.
9. **Timestamp Forgery**: Client/Admin creates record with spoofed `createdAt: '2020-01-01'` instead of `request.time`.
10. **Immutable `createdAt` Mutation**: Update attempts to alter `createdAt` field.
11. **Unbounded Array Attack**: Campaign `mediaItems` array exceeds `10` elements (`size() == 11`).
12. **Self-Admin Escalation**: Non-admin authenticated user attempts to write `/admins/{uid}`.
