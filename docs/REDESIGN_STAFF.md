# Redesign de l'espace équipe (vue owner / coach)

Branche `feature/staff-redesign`, quatre commits : layout commun + Cohorte + Réglages, Fiche organisation, autres pages.
Présentation et navigation seulement : aucune requête existante, aucune permission (RLS) ni aucun schéma modifiés.

## Ce qui a changé

- **Cadre commun** (`components/staff/StaffShell.js`, `styles/staff.css`) : barre du haut de 56 px (logo, fil d'Ariane
  `Organisation / [Projet ▾] / Page`, recherche ⌘K, « ? », FR/EN, avatar), barre latérale de 64 px qui s'élargit à 232 px
  au survol **ou au focus** sans pousser le contenu, tiroir avec bouton menu sous 1024 px ou sans survol.
  Le thème est limité à `.sx` : le parcours des organisations (`/a/…`, `/p/…`) garde son style.
- **En-tête de page** (`PageHeader.js`) : titre 26 px semi-gras, sous-titre gris, actions à droite. Le bloc
  « PHASE / projet / onglet en orange » et les cartes de chiffres ont disparu de tous les onglets.
- **Cohorte**, **Fiche**, **Réglages du projet**, **Tous les projets**, **Équipe**, **Accueil coach**, **Mon profil** : refaits.
- **Questionnaire, Besoins, Analytics, Administration** : nouveau cadre et titre simple, contenu inchangé.
- Composants nouveaux : `Popover.js` (popover, menu ⋯, modale, point de statut), `GlobalSearch.js`, `NextStep.js`,
  `ShareTab.js`, `lib/journalText.js`. `StaffNav.js` n'est plus utilisé.

## Où est passée chaque action

| Action | Avant | Maintenant |
|---|---|---|
| Changer de projet | liste dans la barre latérale | bouton projet du fil d'Ariane |
| Rechercher une organisation (tous projets) | champ de « Tous les projets » | barre du haut, ⌘K / Ctrl+K |
| Tuto | bouton flottant « ? Tuto » | icône « ? » de la barre du haut (le bouton flottant reste sur les pages des organisations) |
| Mon profil, Se déconnecter | bas de la barre latérale | menu de l'avatar |
| Copier le lien public / mon lien de coach | bloc vert de la Cohorte | Cohorte > « Partager le lien » (popover) ; Réglages > Lien public |
| Ajouter une organisation | formulaire déplié | bouton corail → modale (le lien créé s'affiche dans la modale) |
| Envoyer le midline | bouton de la barre d'outils | même bouton dans l'en-tête ; les cases de sélection s'ajoutent en 1re colonne |
| Attribuer un coach | liste déroulante dans la ligne | clic sur la cellule Coach, ou ⋯ > Attribuer un coach (modale) |
| Définir le facilitateur | champ dans la ligne | clic sur la cellule, ou ⋯ > Définir le facilitateur (modale, suggestions conservées) |
| Filtrer par étape / coach / facilitateur | pastilles + listes avec libellés | contrôle segmenté + boutons « Coach : tous ▾ », « Facilitateur : tous ▾ » |
| Modifier le profil de l'organisation | formulaire compact de la fiche | lien « Modifier » de la ligne grise (modale) et ⋯ > Modifier |
| Statut et date de la séance | onglet Session | bandeau « Prochaine étape » (Récapitulatif et Session) |
| Ouvrir / reprendre la séance | carte de l'onglet Session | bouton du bandeau « Prochaine étape » |
| Statut du plan, langue, PDF, Word | barre d'outils du Plan | ligne d'outils compacte du Plan ; « Partager le plan » aussi dans l'onglet Partage |
| Montrer mes notes à l'organisation | Paramètres > Partage | onglet ④ Partage |
| Renvoyer le lien personnel par e-mail | Paramètres | Paramètres (⋯ > Paramètres) et onglet Partage |
| Nouveau lien, révoquer, clôturer/rouvrir, nouvelle évaluation, facilitateur | onglet Paramètres | ⋯ > Paramètres (contenu inchangé) |
| Changer d'évaluation (baseline/midline) | liste dans l'en-tête | même liste, à droite de l'en-tête |
| « Comment ça marche ? » (session) | encart violet | aide « ? » de la barre du haut |
| Lien public : copier, renouveler, activer/désactiver, liste des coachs | onglet Projet (carte en dégradé) | Réglages > Lien public (carte blanche, liens discrets) |
| Pays, types de structure, textes d'accueil | onglet Projet | Réglages > Formulaire d'entrée (pastilles supprimables, « + Ajouter », clic sur un type pour corriger ses libellés) |
| Objectif de séances, liste des besoins | onglet Projet | Réglages > Besoins et objectif |
| Suivi-évaluation (Airtable, CSV) | onglet Projet | Réglages > Suivi-évaluation |
| Journal | onglet Journal (tableau brut) | Réglages > Journal (5 phrases) + « Tout voir » (liste paginée par 50) |
| Doublons, fusion | onglet Doublons | Réglages > Doublons |
| Rôles d'équipe, proposer aux organisations | cases à cocher | ⋯ de la ligne |
| Renvoyer l'invitation, révoquer | boutons de la ligne | ⋯ de la ligne |
| Inviter | formulaire sous le tableau | bouton « + Inviter » → modale |
| Nouveau projet | carte d'accueil | bouton corail de « Tous les projets » (administrateur) |

Anciennes adresses : `?tab=project`, `?tab=journal`, `?tab=duplicates` redirigent vers `?tab=settings#lien|#journal|#doublons`.
Les onglets de la fiche sont dans l'adresse (`?tab=recap|session|plan|share|settings`).

## Choix et écarts par rapport aux maquettes

1. **Corail des boutons pleins** : `#C9512F` sur blanc donne 4,47:1, juste sous 4,5:1. Les boutons pleins utilisent
   `#C24A28` (4,9:1) ; le corail `#C9512F` reste pour le soulignement des onglets, le focus et les graphiques.
   Gris secondaire `#6B6B6B` sur `#FAFAF9` : 5,1:1 ; actif `#A3401F` sur `#FBEDE8` : 5,6:1.
2. **Police** : celle du projet (Figtree), comme le permettait la consigne.
3. **Le coach ne voit plus Questionnaire ni Équipe** (comme demandé). Avant, il les voyait en lecture seule.
4. **Filtre d'étape** : quatre groupes (Toutes, À planifier, En cours = planifiée + en cours, Terminées = plan à valider,
   validé ou partagé) ; un segment « Questionnaire » apparaît seulement s'il y a des questionnaires en cours. Le détail
   de l'étape reste dans la colonne Étape. Avant, chaque étape avait sa pastille.
5. **Réglages** : la maquette n'a que Lien public, Formulaire d'entrée, Journal et Doublons. Pour ne rien perdre,
   j'ai ajouté « Besoins et objectif » et « Suivi-évaluation », et les textes d'accueil vont dans Formulaire d'entrée.
   « Archiver le projet » n'apparaît que pour l'administrateur (c'était déjà une action d'administration).
6. **Désactiver le lien public** demande maintenant une confirmation (la consigne disait « comme aujourd'hui », mais
   seul « Renouveler » en avait une).
7. **Onglet ④ Partage** : il n'existait pas en tant qu'onglet ; il regroupe le partage du plan, des notes et le renvoi
   du lien. Coche verte sur ① quand le questionnaire est soumis, sur ④ quand le plan est partagé.
8. **Radar** : derrière un petit sélecteur Barres / Radar ; les barres empilées sont la vue par défaut. Le score de
   chaque section et le score global restent affichés (la maquette n'avait que le statut).
9. **Journal** : les champs redondants (`locked_at`, `submitted_at`, qui accompagnent un changement de `status`) ne sont
   pas affichés. Les noms viennent de l'équipe du projet ; à défaut, l'e-mail enregistré. Pour retrouver
   l'organisation d'un plan, d'une séance ou d'un suivi de besoin, la page lit `id, assessment_id` de ces tables
   (lecture seule, mêmes droits).
10. **Coach et facilitateur** : une petite modale plutôt qu'un popover dans la cellule (même contenu, plus fiable
    au clavier et sur mobile).
11. **Scores** au format local (2,26 en français, 2.26 en anglais).
12. **Recherche ⌘K** : reprend la recherche d'organisations de « Tous les projets », qui a donc quitté cette page ;
    le champ de cette page filtre maintenant les projets.

## Vérifications

- `npm run build` : OK à chaque étape. `npm run check:i18n` : OK (mêmes clés en FR et en EN).
  `npm run test:analytics` : 31 vérifications réussies.
- Pas de lint : le projet n'a pas de configuration ESLint (`next lint` propose d'en créer une) ; je n'en ai pas ajouté.
- Vérification visuelle (1440 px / 390 px, FR / EN, owner / coach) : voir l'état dans la conversation.
