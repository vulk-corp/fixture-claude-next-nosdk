# Architecture de déploiement — Super U Pilotage

_Dernière mise à jour : 15 avril 2026_

---

## Vue d'ensemble

```
GitHub (henrynv/pilotage-de-ca)
        │
        ├── branche main ──────→ Vercel Production ──────→ Supabase PROD
        │                        pilotage-de-ca.vercel.app  jsdxbrbxgwqabbqpmyec
        │
        └── branche preprod ───→ Vercel Preview ──────────→ Supabase STAGING
                                 pilotage-de-ca-git-preprod-  zjqhisvozxuaydfkjykx
                                 venetn-7835s-projects.vercel.app
```

**Principe** : 1 seul repo → 2 environnements → 2 bases de données. Même code, connexions différentes pilotées par les variables d'environnement Vercel.

---

## Stack technique

| Composant | Technologie | Version |
|---|---|---|
| Framework | Next.js (App Router) | 15.5.15 |
| Langage | TypeScript | 5.x |
| UI | React + Tailwind CSS | 19.2.5 |
| Base de données | Supabase (Postgres + RLS) | — |
| Auth | Supabase Auth (PKCE + implicit) | — |
| Hébergement | Vercel | — |
| Repo | GitHub (`henrynv/pilotage-de-ca`) | — |

---

## Environnements

### Production
- **URL** : `https://pilotage-de-ca.vercel.app`
- **Déclencheur** : push ou merge vers la branche `main`
- **Base** : Supabase `jsdxbrbxgwqabbqpmyec` (projet `pilotage-ca-prod`, Paris)
- **Déploiement** : automatique, ~2 min après push

### Preprod / Staging
- **URL** : `https://pilotage-de-ca-git-preprod-venetn-7835s-projects.vercel.app`
- **Déclencheur** : push vers la branche `preprod`
- **Base** : Supabase `zjqhisvozxuaydfkjykx` (projet `pilotage-ca-preprod`, Paris)
- **Usage** : validation de toutes les fonctionnalités avant la prod. Dev local pointe sur cette même base.

### Local (dev)
- **URL** : `http://localhost:3000`
- **Base** : Supabase staging (partagé avec preprod — voir section risques)

---

## Workflow Git

```
feature/xxx  →  preprod  →  main
    ↓               ↓          ↓
  (local)     (valider)    (prod)
```

**Règle** : on ne pousse **jamais** directement sur `main` sans avoir validé sur `preprod` d'abord.

### Cycle d'une nouvelle fonctionnalité
1. Travailler sur `main` en local (ou créer une branche `feature/xxx`)
2. Tester en local contre Supabase staging
3. Pousser sur `preprod` → Vercel génère l'URL preview
4. Valider l'URL preview
5. Merger `preprod` → `main` → déploiement auto en prod

### Cycle d'un correctif urgent
1. Corriger sur `preprod`
2. Tester sur l'URL preview
3. Merger `preprod` → `main`

---

## Base de données

### Schéma (10 tables + 1 vue)

| Table | Rôle |
|---|---|
| `profiles` | Utilisateurs (auth + rôle admin/directeur) |
| `user_magasins` | Pivot users ↔ magasins |
| `magasins` | Magasins (22 colonnes : appartenance, format, services, etc.) |
| `magasin_notes` | Journal de notes par magasin |
| `filieres` | Référentiel niveau 1 de la hiérarchie produit |
| `secteurs` | Référentiel niveau 2 (FK → filieres) |
| `familles_caisse` | Référentiel niveau 3 (FK → secteurs) |
| `ca_data` | CA hebdomadaire par magasin × filière × secteur × famille |
| `seuils_config` | Seuils d'alerte globaux (singleton) |
| `seuils_overrides` | Overrides de seuils par secteur/famille |
| `v_users_magasins` | Vue : profils + email auth + liste des magasins (JSON) |

### RLS (Row Level Security)
- **Toutes les tables** : RLS activée
- **Lecture** : tous les utilisateurs authentifiés
- **Écriture** : admins uniquement

### Migrations versionnées
```
nextjs-app/supabase/migrations/
  001_init_schema.sql       ← baseline initial (auth + tables de base)
  staging_snapshot.sql      ← dump du staging avant extensions (référence pour prod)
  002_extensions.sql        ← schéma complet (10 tables, RLS, triggers)
```

### Trigger auth
La fonction `handle_new_user()` + trigger `on_auth_user_created` créent automatiquement une ligne dans `profiles` à chaque nouvel utilisateur. Ces triggers ont été créés manuellement dans chaque projet Supabase (non capturés par pg_dump car dans le schéma `auth`).

---

## Authentification

**Flux d'invitation** (chemin principal) :
```
Admin invite via /administration/utilisateurs
  → Supabase envoie un email (SMTP interne — rate-limitée)
  → User clique le lien → /login#access_token=...&type=invite
  → useEffect dans /login détecte le hash → redirige vers /set-password
  → User définit son mot de passe → connexion normale
```

**Flux de reset mot de passe** :
```
User demande reset → email Supabase
  → /login#access_token=...&type=recovery
  → useEffect → /set-password → nouveau mot de passe
```

**Middleware** (`middleware.ts`) : rafraîchit le cookie de session Supabase à chaque requête pour que `auth.uid()` soit valide dans les policies RLS côté serveur.

### Limites actuelles
- SMTP intégré Supabase : **4 emails/heure** max en free tier
- Conséquence : rate limit fréquent en dev/test

---

## Variables d'environnement Vercel

| Variable | Production | Preview + Development |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL projet prod | URL projet staging |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clé anon prod | Clé anon staging |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role prod ⚠️ | Service role staging ⚠️ |
| `NEXT_PUBLIC_APP_URL` | `https://pilotage-de-ca.vercel.app` | Preview : `https://pilotage-de-ca-git-preprod-venetn-7835s-projects.vercel.app` / Development : `http://localhost:3000` |

⚠️ `SUPABASE_SERVICE_ROLE_KEY` donne un accès admin complet à la base (bypass RLS). Ne jamais l'exposer côté client ni la mettre dans du code commité.

---

## État actuel des données

| Données | Stockage | Notes |
|---|---|---|
| Utilisateurs / rôles / magasins | Supabase | ✅ En base |
| **Données CA** | `lib/data/ca_data.json` (7,9 Mo bundlé) | ⚠️ JSON statique — mise à jour = redéploiement |
| **Seuils** | `localStorage` du navigateur | ⚠️ Par user, perdu si cookies vidés |

---

## Prochaines étapes (priorisées)

### 🔴 Priorité haute

**1. Domaine custom + Resend SMTP**
Blocker actuel : 4 emails/h max avec le SMTP Supabase intégré. Sans SMTP custom, l'invitation des vrais utilisateurs sera systématiquement bloquée par le rate limit.
- Acheter un domaine (ex. `pilotage-sageau.fr` chez OVH, ~10€/an)
- Créer un compte Resend (gratuit : 3 000 emails/mois)
- Vérifier le domaine dans Resend (ajout de 3 records DNS)
- Configurer les 2 projets Supabase → Authentication → SMTP Settings avec les credentials Resend
- Mettre à jour `NEXT_PUBLIC_APP_URL` avec le vrai domaine

**2. Câbler les données CA depuis Supabase**
Le JSON bundlé de 7,9 Mo est statique — impossible de mettre à jour les données sans redéployer. À migrer vers la table `ca_data`.
- Écrire un script Node d'import du JSON → Supabase (`ca_data.json` → table `ca_data` avec lookup du référentiel)
- Remplacer `import caDataJson from './ca_data.json'` par des appels Supabase dans `lib/data/calculations.ts`
- Implication : les calculs (tendances, dashboard) deviennent dynamiques

**3. Câbler les seuils depuis Supabase**
Les seuils dans `localStorage` sont perdus si le navigateur est nettoyé, et chaque user a les siens — incohérent pour un outil partagé.
- Modifier `lib/hooks/useSeuils.ts` pour lire depuis `seuils_config` + `seuils_overrides`
- Modifier la page Paramètres pour écrire dans Supabase (via Server Action)

### 🟡 Priorité moyenne

**4. Protection des branches GitHub**
Empêcher les push directs sur `main` (il n'y a actuellement aucune protection).
- GitHub → Settings → Branches → Add rule sur `main`
- Cocher "Require pull request before merging"
- Cocher "Require status checks to pass" (si on a des checks CI)
- Effet : tout changement sur `main` doit passer par une PR

**5. Remplir les données des magasins**
La table `magasins` a 22 colonnes mais les données viennent encore du mock (`lib/data/magasins-mock.ts`). À câbler avec Supabase.
- Saisir les vraies données dans l'UI admin (appartenance, format, surface, services, etc.)
- Brancher `app/(app)/administration/magasins/page.tsx` sur Supabase au lieu du mock

**6. Docker + Supabase CLI local**
Actuellement `supabase db pull` et `supabase db dump` nécessitent Docker. Sans ça, le workflow de migration est manuel (copier-coller SQL dans le dashboard).
- Installer Docker Desktop
- `supabase link` + `supabase db pull` pour synchroniser les migrations depuis staging
- `supabase db push` pour appliquer les migrations vers prod sans passer par le dashboard
- `supabase migration new` pour créer de nouvelles migrations proprement

### 🟢 Priorité basse

**7. Tests automatisés + CI**
- Ajouter un GitHub Action qui lance `npm run build` + `npm run lint` sur chaque PR vers `main`
- Bloquer le merge si le build échoue
- Plus tard : tests E2E avec Playwright sur les flows critiques (login, invitation, dashboard)

**8. Monitoring**
- Activer Vercel Analytics (gratuit sur le free tier) pour mesurer les performances des pages
- Activer les alertes Supabase sur la consommation (bande passante, storage)
- Mettre en place un uptime monitor (Betteruptime ou UptimeRobot, gratuit)

**9. Script d'import CA automatique**
Quand les données CA seront dans Supabase, mettre en place un import hebdomadaire.
- Script Node qui parse l'export CSV/JSON du système caisse
- Enrichit le référentiel (filieres / secteurs / familles) si besoin
- Upsert dans `ca_data` (clé unique sur `annee × semaine × magasin × filière × secteur × famille`)
- Peut tourner manuellement ou via une GitHub Action schedulée (cron)

---

## Risques connus

| Risque | Criticité | Mitigation |
|---|---|---|
| Dev local et preprod partagent la même base | Moyen | Éviter les opérations destructives en local. Envisager Option B (3 bases) à terme. |
| `ca_data.json` de 7,9 Mo bundlé | Haut | Migration vers Supabase (point 2 des priorités hautes) |
| Seuils dans localStorage | Moyen | Migration vers Supabase (point 3 des priorités hautes) |
| Trigger `handle_new_user` non versionné | Bas | Documenter manuellement. Créer un fichier `supabase/triggers/auth.sql` pour référence. |
| Rate limit emails Supabase | Haut | Configurer Resend dès que le domaine est disponible (point 1 des priorités hautes) |
