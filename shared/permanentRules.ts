/**
 * RÈGLES PERMANENTES & INVARIANTS DU PROJET NAYO PRO (ENREGISTRÉ LE 23 DÉCEMBRE 2026)
 *
 * NE JAMAIS CASSER CES 5 RÈGLES LORS DES PROCHAINES MODIFICATIONS :
 * 1. TÉLÉPHONE : Normaliser TOUJOURS le téléphone à l'inscription ET à la connexion
 *    pour TOUS les utilisateurs : `081...`, `818...`, `243...`, `+243...` = MÊME COMPTE.
 * 2. PAS DE BOUTON DE TEST : Ne réafficher JAMAIS « Check Final 7 / Audit en direct » en production.
 * 3. COMMUNAUTÉ : L'onglet « Communauté » doit TOUJOURS rester visible dans le tableau de bord Admin
 *    (menu AdminDashboard `communaute-admin` + premier onglet unifié dans `AdminBossPowerPanel`).
 * 4. CIEL OUVERT / MARCHÉ : Ne s'active JAMAIS seul à l'actualisation de l'Admin,
 *    uniquement au clic explicite de l'Admin.
 * 5. PHOTO CAMÉRA VS GALERIE : Bouton « Prendre une photo » utilise TOUJOURS `capture="camera"`
 *    et `accept="image/*"`, et bouton « Galerie » utilise `accept="image/*"` SANS `capture`,
 *    enveloppés dans `<label>` avec `<input className="sr-only">` pour Android & iPhone.
 */

export const NAYO_PERMANENT_RULES = {
  PHONE_NORMALIZATION: true,
  NO_CHECK_FINAL_7_IN_PROD: true,
  ADMIN_COMMUNAUTE_TAB_ALWAYS_VISIBLE: true,
  CIEL_OUVERT_MANUAL_CLICK_ONLY: true,
  CAMERA_CAPTURE_SEPARATE_FROM_GALLERY: true,
} as const;
