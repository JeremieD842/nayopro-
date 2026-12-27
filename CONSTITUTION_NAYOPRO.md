# CONSTITUTION NAYOpro

- **Version** : 1.0
- **Date** : 2026-12-27
- **Source officielle (Règles 1 à 30 et Instruction finale)** : PDF du Boss `Constitution_NAYOpro_30_regles.pdf` (`public/assets/aistudio/Constitution_NAYOpro_30_regles_9a86ed24.pdf`)
- **Source officielle (Règle 31)** : Texte exact du Boss (2026-12-27)

---

**Constitution NAYOpro**
*Les 30 règles de fonctionnement, de protection et de non-régression*
Référentiel permanent du projet — version consolidée

## Règle 1 — Inscription et connexion

Normaliser le téléphone à l’inscription et à la connexion : 081…, 818…, 243… et +243… doivent identifier le même compte en RDC. Adapter la normalisation aux autres pays. Enregistrer réellement le compte dans Firestore avec le téléphone normalisé, le code et le statut de vérification, selon les mécanismes sécurisés prévus. La connexion doit fonctionner après fermeture et réouverture, quel que soit le format accepté. Ne pas afficher « Numéro non trouvé » si le compte existe.

## Règle 2 — Photos et vidéos

Prévoir des boutons séparés : « Galerie » ouvre la galerie ; « Prendre une photo » ouvre la caméra ; « Prendre une vidéo » ouvre la caméra vidéo. Utiliser les attributs de capture adaptés au navigateur et au téléphone, avec acceptation image ou vidéo, sans capture pour la galerie. Si l’accès est bloqué, expliquer comment autoriser la caméra et proposer de réessayer. Appliquer ces règles aux profils et publications.

## Règle 3 — Administration

Conserver l’onglet Communauté avec groupes, publications, commentaires et utilisateurs. Ne pas afficher de boutons de test en production. Le Marché Ciel Ouvert ne doit jamais s’activer seul à l’actualisation : seule une action autorisée de l’Admin peut l’activer.

## Règle 4 — Expérience publique

Le site doit s’ouvrir rapidement sur téléphone et ordinateur. Les boutons doivent fonctionner et mener à la bonne destination. Chaque action doit afficher un message clair de succès ou d’erreur. Éviter les pages blanches, les chargements infinis et les erreurs inexpliquées.

## Règle 5 — Non-régression

Avant chaque republication, vérifier les règles et tester inscription, fermeture, réouverture, connexion, caméra, Admin et partie publique avec trois comptes de test autorisés. Corriger tout échec critique avant de publier.

## Règle 6 — Pouvoirs de l’Admin

L’administrateur autorisé doit pouvoir gérer les contenus publics et privés depuis son compte. Une publication publique autorisée (vidéo, photo, annonce ou produit) doit apparaître automatiquement sur le site. Les actions privées restent privées. Respecter les droits et les règles de sécurité.

## Règle 7 — Bande d’annonces, taux et double monnaie

La bande défilante affiche les informations de paiement des parties payantes : Bibliothèque, vendeurs, experts, entreprises, fournisseurs, marchés et autres. Chaque annonce indique son nom, son objet et le montant ; un clic mène à la bonne page de paiement. Les prix proviennent de la base et se mettent à jour automatiquement. L’Admin fixe un taux unique, par exemple 1 USD = 2 800 FC ; les conversions sont recalculées partout. Afficher FC et USD ensemble, avec des arrondis cohérents.

## Règle 8 — Slogan défilant

Le slogan de l’accueil défile en continu. L’Admin peut le modifier dans un champ « Slogan défilant » sans toucher au code. Le nouveau slogan s’affiche automatiquement.

## Règle 9 — Espace Fêtes et annonces

Utiliser l’espace entre le slogan et le sélecteur de langue pour un Espace Fêtes / Annonces. L’Admin peut activer ou désactiver cet espace, modifier le texte, les couleurs et le type de fête (Noël, Nouvel An, anniversaire…). Prévoir des décorations et animations aux couleurs NAYOpro. L’Admin doit pouvoir gérer depuis son compte les contenus publics, slogan, bandeau, fêtes, prix, taux, vidéos et photos.

## Règle 10 — Assistant NAYOpro et rapports

L’Assistant répond aux questions courantes sur l’inscription, les paiements, la bibliothèque, les vendeurs, experts et marchés. Il ne divulgue aucun secret, clé, faille ou détail de sécurité sensible ; pour ces questions, il oriente vers l’Administrateur. Pour les montants, il renvoie à la bande d’annonces actualisée plutôt que d’inventer ou citer un ancien prix. Prévoir un rapport quotidien dans l’Admin : nombre de questions, questions fréquentes, problèmes signalés et propositions d’amélioration. Limiter les données personnelles collectées et protéger les rapports.

## Règle 11 — Modification sans perte

L’Admin peut améliorer le site sans perdre inscriptions, paiements, historiques, tarifs et publications. Avant une modification importante, sauvegarder les données. Toute migration de champ conserve les anciennes données. Vérifier après modification les anciens comptes et paiements. En cas d’échec, restaurer le code ou les données concernées avec précaution, sans écraser les nouvelles données.

## Règle 12 — Menus Admin

Préserver et rendre fonctionnelles les sections : Tableau de bord ; Membres et brouillons ; Abonnements ; Devis ; Factures et paiements ; Commandes matériaux ; Location engins ; Panneau public ; Partenaires ; Demandes photo ; Affiches HD ; Départements ; Espace NAYO ; SOS sécurité ; Assistant et signalements ; Paramètres site ; CMS public ; Coffre privé ; Pays ; Hiérarchie et employés ; Vérification identité ; Alertes Boss ; Sauvegardes ; Bibliothèque validation ; Communauté. Vérifier l’inventaire réel avant tout changement ; ne remplacer aucun module existant. Chaque section affiche les données réelles ou un état vide explicite.

## Règle 13 — Chiffres réels

Les compteurs des membres, abonnements, visites, SOS, devis, factures et autres éléments doivent provenir des données réelles et se mettre à jour automatiquement. Ne pas inventer de chiffres ni les coder en dur.

## Règle 14 — Recherche « Fouiller tout »

La recherche Admin doit retrouver les membres, devis, factures, commandes et autres éléments autorisés par nom, WhatsApp, matricule et quartier. Prendre en charge les préfixes NAYO-CL, EX, VD, FO, EN, CV, DEV, FAC et DEM, selon les données existantes.

## Règle 15 — Sauvegardes

Prévoir une sauvegarde manuelle en un clic et des sauvegardes automatiques des inscriptions, paiements et historiques. Afficher la liste et l’état réel des sauvegardes et permettre une restauration contrôlée. Ne pas afficher de réussite sans sauvegarde effectivement créée.

## Règle 16 — Marché Ciel Ouvert

Seul le Boss autorisé peut activer, désactiver et modifier le marché. Les formules 2 h, 6 h, 10 h et 24 h doivent présenter prix en FC et USD, durée, limites photos/vidéos/live, bandeau et commission. Si désactivé, retirer l’accès public et le bouton d’entrée ; si activé, ouvrir l’accès selon les règles prévues.

## Règle 17 — Centre de contrôle et mode client

Faire fonctionner les actions Vérifier Firebase, Synchroniser vers Firebase, Vérifier en mode Client et Commander comme un client. L’Admin doit pouvoir prévisualiser l’expérience client sans créer de commandes ou paiements réels involontaires. Les indicateurs du Centre de contrôle doivent refléter des vérifications réelles, sans annoncer un contrôle à 100 % non démontré.

## Règle 18 — Protection des données

Aucune modification du code, du design ou publication ne doit supprimer les données persistantes : publications, médias, comptes, commandes, réservations, devis, factures, paiements, abonnements, paramètres, Communauté, Coffre privé et historiques. Ne pas réinitialiser les bases ni remplacer les données réelles par des exemples.

## Règle 19 — Sauvegarde du code

Avant toute modification importante, créer un point de restauration versionné, conserver la dernière version stable et identifier les fichiers concernés. Privilégier les corrections ciblées. Ne pas restaurer un ancien checkpoint sans vérifier les changements récents. Un retour arrière du code ne doit pas supprimer les données nouvelles.

## Règle 20 — Sauvegarde automatique des données

Prévoir des sauvegardes datées et protégées de Firestore, Storage, des données du backend, des paramètres et du code. Les conserver séparément des données actives. Prévoir sauvegarde manuelle et automatique ; vérifier leur existence réelle. Signaler les coûts et configurations externes avant activation.

## Règle 21 — Conservation des publications

Les publications doivent rester disponibles après actualisation, fermeture, reconnexion, modification du code, compilation ou republication. Utiliser un stockage persistant Firebase, pas uniquement la mémoire du navigateur ou des exemples. Ne pas remplacer les publications réelles par des données vides.

## Règle 22 — Protection des fichiers

Conserver les médias et documents dans Firebase Storage et leurs métadonnées dans Firestore. Ne pas supprimer automatiquement les fichiers existants. Prévoir une corbeille ou un archivage récupérable et une confirmation explicite avant suppression définitive. Les documents privés restent accessibles aux seuls administrateurs autorisés, sans lien public permanent.

## Règle 23 — Protection de la base

Utiliser le projet curious-creek-9drm3, la base Firestore ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a et le bucket curious-creek-9drm3.firebasestorage.app. Ne pas basculer vers (default) ni créer une nouvelle base sans autorisation. Ne jamais vider une collection pour résoudre une erreur. Prévoir des migrations compatibles et un retour arrière contrôlé.

## Règle 24 — Gestion automatique des clients

Enregistrer automatiquement inscriptions, commandes, réservations, devis, demandes de service et contacts dans les mécanismes existants. Les rendre consultables et suivis depuis l’Admin sans copier-coller. Prévoir des notifications dans l’application et, si configurées et fonctionnelles, par WhatsApp ou e-mail. Ne jamais simuler un envoi.

## Règle 25 — Préservation des fonctionnalités

Préserver les modules Admin, CMS, Coffre privé, Communauté, Marché Ciel Ouvert, Bibliothèque, comptes, commandes, paiements, abonnements, prix, devises, slogan, Espace Fêtes, Assistant et son bouton sur toutes les pages, ainsi que le design V9 Final. Améliorer l’existant sans le remplacer inutilement.

## Règle 26 — Vérification avant publication

Vérifier compilation, comptes, connexion, publications, commandes, paiements, fichiers, accès privés, modules Admin, formulaires et règles de sécurité. Tester les exigences de la Constitution. Ne pas publier si un test critique échoue. Distinguer tests simulés, tests automatisés et vérifications réelles.

## Règle 27 — Restauration et récupération

Identifier les données concernées, vérifier la sauvegarde et préserver les données récentes avant restauration. Obtenir la confirmation de l’Admin, puis vérifier le résultat. Tester régulièrement la récupération. Ne jamais écraser automatiquement les données reçues depuis la sauvegarde.

## Règle 28 — Centre de contrôle Admin

Afficher l’état réel de Firebase, de la base, de Storage, des publications, des fichiers, des sauvegardes, de la version et des erreurs. Indiquer la dernière sauvegarde réussie et expliquer les échecs. Aucun faux pourcentage ni faux indicateur de réussite.

## Règle 29 — Sécurité et confidentialité

Protéger les données personnelles, documents privés et informations administratives. Ne jamais exposer mots de passe, codes secrets, clés privées ou jetons. Vérifier les autorisations côté serveur et dans les règles Firebase, pas seulement dans l’interface. Empêcher l’accès aux données privées d’autres utilisateurs.

## Règle 30 — Modifications ciblées

Modifier uniquement ce qui est nécessaire. Ne pas réinitialiser les paramètres, écraser les publications, supprimer les collections ou fichiers, modifier les paiements existants ou remplacer les données réelles par des exemples. Vérifier les changements récents avant tout retour arrière. Si une opération risque une perte de données, l’arrêter et expliquer le risque avant de poursuivre.

## RÈGLE 31 — INTÉGRITÉ GLOBALE, STABILITÉ ET NON-RÉGRESSION DE NAYOpro

Objectif : garantir que NAYOpro reste entièrement fonctionnel, sécurisé, cohérent et stable, aujourd'hui comme après chaque évolution.

1. Aucune nouvelle fonctionnalité ne doit supprimer, détériorer ou modifier négativement les fonctionnalités déjà validées dans les 30 règles précédentes.
2. Toute modification doit respecter l'architecture existante, Firebase, Firestore, Storage, les permissions et les règles de sécurité.
3. Les 18 modules administratifs, les espaces utilisateurs, fournisseurs, vendeurs et prestataires, les commandes, les paiements, les publications et les documents doivent conserver leur fonctionnement.
4. Toute modification doit être testée sur les parcours réels : inscription, connexion, navigation, publication, commande, réservation, paiement, notifications et administration.
5. Les données existantes doivent être préservées. Aucune suppression, réinitialisation ou réinjection de données ne doit être effectuée sans autorisation explicite.
6. Toute faille de sécurité, erreur critique ou régression détectée doit être corrigée avant validation.
7. Le design officiel V9 Final et l'identité visuelle de NAYOpro doivent être préservés.
8. Les nouvelles fonctionnalités doivent être intégrées proprement, sans compromettre les fonctionnalités existantes.
9. La compilation, les tests techniques, les tests de sécurité et les tests fonctionnels doivent être réussis avant toute déclaration de validation.
10. Un rapport final doit préciser les éléments vérifiés, les erreurs détectées, les corrections effectuées et les éventuels problèmes restant à résoudre.

CONDITION FINALE DE VALIDATION :
NAYOpro ne peut être déclaré prêt que lorsque les 30 règles précédentes et cette 31e règle sont respectées, que les fonctionnalités essentielles sont vérifiées et qu'aucune régression critique ne subsiste.

PRINCIPE ABSOLU : FAIRE ÉVOLUER NAYOpro SANS JAMAIS DÉTRUIRE CE QUI A DÉJÀ ÉTÉ CONSTRUIT ET VALIDÉ.

## Instruction finale à Google AI Studio

Conserver cette Constitution dans un fichier versionné du projet. Mettre en œuvre les protections techniques, pas seulement le texte. Commencer par sécuriser les données et publications existantes. Ne déployer aucune modification risquée. Fournir un rapport des protections, fichiers modifiés, sauvegardes créées, tests exécutés, problèmes restants et configurations externes nécessaires. Ne jamais annoncer une sauvegarde ou un déploiement sans preuve réelle.
