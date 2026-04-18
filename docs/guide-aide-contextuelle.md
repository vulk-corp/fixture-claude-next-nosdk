# Aide contextuelle — Référence design & contenu

Ce document est la référence pour implémenter les tooltips "?" et le panneau "Guide de la page" sur chaque page de l'application.

---

## 1. Principes

**Public** : directeurs de supermarchés. Pas de jargon data/tech. Phrases courtes, exemples chiffrés concrets, noms de magasins réels.

**Deux mécanismes complémentaires :**

- **Tooltip "?"** — explication d'un élément précis (KPI, colonne de tableau, indicateur). Déclenché au clic sur le bouton "?".
- **Guide de la page** — panneau latéral droit qui donne la vision d'ensemble : objectif, glossaire, quand agir. Déclenché au clic sur le bouton "Guide de la page".

**Règle d'or** : l'utilisateur doit pouvoir utiliser la page sans jamais ouvrir l'aide. L'aide est là pour les 5 premières minutes et pour les questions ponctuelles ensuite.

---

## 2. Bouton "?" — Tooltip contextuel

### Placement

Le bouton est un cercle de 16px, gris neutre (#F3F4F6, texte #9CA3AF), qui passe en brand (#0CBDB5, texte blanc) au clic.

**Où le placer :**

| Contexte | Position |
|---|---|
| Carte KPI | Après le label, dans la zone `kpi-top-left`, avant le tag destination |
| En-tête de colonne tableau | Après le texte du header, inline dans le `col-head` |
| Bloc chiffré (ex: CA Groupement) | Après le label du bloc, inline |

Ne JAMAIS placer un "?" sur :
- Les lignes de données du tableau (trop intrusif)
- Les filtres (ils sont auto-explicatifs)
- Les boutons d'action (leur label suffit)

### Structure du tooltip (4 sections obligatoires)

Chaque tooltip suit **exactement** cette structure en 4 blocs, dans cet ordre :

```
┌──────────────────────────────────┐
│ DÉFINITION                       │  ← 1-2 phrases. Qu'est-ce que c'est.
│ Texte normal                     │
│                                  │
│ CALCUL                           │  ← Formule ou logique de calcul.
│ ┌──────────────────────────────┐ │     Fond gris (#F4F6F8), mono.
│ │ Formule ou logique           │ │     Si pas de formule : adapter
│ └──────────────────────────────┘ │     l'intitulé (ex: "Code couleur",
│                                  │     "Niveaux", "Source").
│ EXEMPLE                          │  ← Chiffres concrets, noms de
│ Texte normal                     │     magasins réels du groupement.
│                                  │
│ À RETENIR                        │  ← L'insight opérationnel.
│ ┌──────────────────────────────┐ │     Bordure gauche brand (#0CBDB5),
│ │ Insight actionnable          │ │     fond brand/6. 1-2 phrases max.
│ └──────────────────────────────┘ │
└──────────────────────────────────┘
```

**Classes CSS :**
- Conteneur : `.kpi-tooltip` ou `.col-tooltip` (position: fixed, z-index: 1000)
- Sections : `.tooltip-section` (margin-bottom: 12px)
- Labels : `.tooltip-label` (9.5px, uppercase, tracking 0.08em, #9CA3AF)
- Texte : `.tooltip-text` (12.5px, #1A1D23, line-height 1.5)
- Box calcul : `.tooltip-formula-box` (fond #F4F6F8, border-radius 7px, mono)
- Box insight : `.tooltip-insight-box` (fond brand/6, border-left 3px brand)

**Positionnement technique :**
- `position: fixed` (obligatoire — un `position: absolute` est capturé par les `transform` parents)
- Coordonnées calculées en JS via `getBoundingClientRect()` du bouton
- Clamping horizontal : `Math.min(rect.left, window.innerWidth - tooltipWidth - 8)`
- Un seul tooltip ouvert à la fois. Fermeture au clic extérieur.

### Rédaction du contenu — checklist

- [ ] Définition : compréhensible sans contexte. Pas de "c'est le KPI qui..."
- [ ] Calcul : la formule exacte ou la logique claire. Pas de "basé sur un algorithme"
- [ ] Exemple : des vrais chiffres réalistes, des vrais noms de magasins
- [ ] À retenir : une action ou un comportement à adopter. Pas une reformulation de la définition

---

## 3. Panneau "Guide de la page"

### Bouton dans le header

**Style :** bouton outline (border #E2E6EA, fond blanc, texte #6B7280) avec icône "?" cerclée. Hover : border et texte passent en brand, fond brand-surface.

**Placement — TOUJOURS à droite du titre, AVANT les autres contrôles :**

```
[Titre] .............. [? Guide de la page] [Autre bouton] [WeekPicker]
```

Configurations possibles du header (côté droit) :

| Page | Résultat |
|---|---|
| Dashboard | `[Guide] [WeekPicker]` |
| Tendances | `[Guide] [Méthodologie] [WeekPicker]` |
| Autres magasins | `[Guide] [Toggle vue] [WeekPicker]` |
| Suivi | `[Guide] [WeekPicker]` |
| Paramètres | `[Guide]` seul |
| Admin Magasins | `[Guide]` seul |
| Admin Utilisateurs | `[Guide]` seul |

Logique : le Guide est lié à la page (contexte stable), les autres contrôles sont liés aux données (semaine, filtres). Le plus stable est le plus à gauche.

### Structure du panneau (3 sections obligatoires)

Le panneau slide depuis la droite, largeur 380px, overlay sombre derrière. Fermeture au clic sur l'overlay ou sur le bouton ✕.

```
┌──────────────────────────────────┐
│ ▓▓▓ HEADER (fond brand)      ✕  │
│ ▓▓▓ Guide de la page            │
│ ▓▓▓ [Nom de la page]            │
├──────────────────────────────────┤
│                                  │
│ ① OBJECTIF DE LA PAGE            │  ← 2-3 phrases. Pourquoi cette
│ Texte descriptif                 │     page existe et ce qu'elle
│                                  │     permet de faire concrètement.
│──────────────────────────────────│
│                                  │
│ ② TERMES CLÉS                    │  ← Chaque terme : tag mono +
│ [tag] Définition                 │     définition en 1 ligne.
│ [tag] Définition                 │     Tags en brand, fond brand/8.
│ [tag] Définition                 │     Ne pas répéter les termes
│                                  │     déjà expliqués par les "?".
│──────────────────────────────────│
│                                  │
│ ⚠ QUAND AGIR                     │  ← Seuils concrets + action.
│ ┌────────────────────────────┐   │     Fond warning/6, border-left
│ │ Seuil → Action à mener    │   │     warning 3px.
│ └────────────────────────────┘   │     3 alertes max.
│ ┌────────────────────────────┐   │
│ │ Seuil → Action à mener    │   │
│ └────────────────────────────┘   │
│                                  │
├──────────────────────────────────┤
│ 💬 Signaler un problème          │  ← Footer fixe.
└──────────────────────────────────┘
```

**Classes CSS :**
- Overlay : `.guide-overlay` (fixed, inset 0, fond noir/30)
- Panel : `.guide-panel` (w-380px, fond blanc, flex column)
- Header : `.guide-panel-header` (fond brand, texte blanc)
- Sections : `.guide-section` (margin-bottom 24px)
- Titre section : `.guide-section-title` (numéro en pastille brand + label uppercase)
- Termes : `.guide-term-row` > `.guide-term-tag` + `.guide-term-def`
- Alertes : `.guide-alert-row` > `.guide-alert-trigger` + `.guide-alert-action`
- Footer : `.guide-panel-footer` (border-top, bouton "Signaler un problème")

### Rédaction du contenu — checklist

Section ① Objectif :
- [ ] Commence par un verbe d'action (Suivre, Identifier, Comparer, Piloter...)
- [ ] Dit clairement CE QUE la page permet de FAIRE, pas ce qu'elle "affiche"
- [ ] Maximum 3 phrases

Section ② Termes clés :
- [ ] Ne pas dupliquer les définitions des tooltips "?" — le guide couvre les termes transversaux
- [ ] Maximum 5 termes
- [ ] Chaque définition tient en 1 ligne

Section ③ Quand agir :
- [ ] Chaque alerte = un seuil mesurable + une action concrète
- [ ] Maximum 3 alertes par page
- [ ] Formulées comme des règles opérationnelles, pas des conseils vagues

---

## 4. Template de contenu par page

Pour chaque nouvelle page, remplir ce template :

```markdown
### Page : [Nom]

#### Guide de la page

**Objectif :**
[Verbe] + ce que ça permet de faire concrètement.

**Termes clés :**
- `[Terme 1]` — Définition en 1 ligne
- `[Terme 2]` — Définition en 1 ligne

**Quand agir :**
- Seuil 1 → Action 1
- Seuil 2 → Action 2

#### Tooltips "?"

**KPI : [Nom du KPI]**
- Définition : ...
- Calcul : ...
- Exemple : ...
- À retenir : ...

**Colonne tableau : [Nom colonne]**
- Définition : ...
- Calcul : ...
- Exemple : ...
- À retenir : ...
```

---

## 5. Couleurs de référence

| Token | Hex | Usage |
|---|---|---|
| brand | #0CBDB5 | Bouton "?" actif, insight box border, tags termes, header guide |
| surface | #FFFFFF | Fond tooltips, fond panneau guide |
| background | #F4F6F8 | Fond formula box |
| border | #E2E6EA | Bordure tooltips, bouton guide |
| text-primary | #1A1D23 | Texte principal tooltip |
| text-muted | #6B7280 | Labels tooltip, texte bouton guide |
| text-dim | #9CA3AF | Labels sections uppercase |
| warning | #F59E0B | Alertes "Quand agir" (border-left + fond) |
| danger | #EF4444 | Tags d'alerte spécifiques (tendance baisse) |
| success | #0BAF7C | Tags positifs (performance notable) |

---

## 6. Implémentation React — notes techniques

- **Tooltip** : utiliser `createPortal(tooltip, document.body)` pour éviter les problèmes de stacking context liés aux `transform` CSS des parents.
- **Positionnement** : `getBoundingClientRect()` du bouton + clamping horizontal pour ne jamais déborder.
- **État** : un seul tooltip ouvert à la fois (state global ou context). Le panneau Guide et les tooltips sont mutuellement exclusifs.
- **Col-head tooltip** : reset `text-transform: none; letter-spacing: normal; font-weight: 400` pour annuler l'héritage du header de colonne.
- **Fermeture** : clic extérieur (addEventListener sur document) ou touche Escape.
