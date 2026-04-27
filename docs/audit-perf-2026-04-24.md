# Audit performance — 2026-04-24

Navigation lente sur **tous les environnements** (dev, preprod, prod). Audit full stack : bundle JS, rendu React, requêtes Supabase, config Next/Vercel.

---

## Diagnostic en une phrase

La lenteur vient de **3 coupables cumulés** :
1. Le layout `(app)` est en `force-dynamic` et refait `auth.getUser()` + fetch `profiles` à **chaque navigation**, ce qui bloque le TTFB de 200–500 ms systématiquement.
2. Le bundle client charge la **totalité** de `lucide-react` (~450 KB) faute de `optimizePackageImports`, et pénalise chaque page client.
3. Beaucoup de composants sont inutilement `"use client"` (KpiCard, CaGroupement, DataFreshnessBadge, MagasinsTable en partie), alourdissant le JS envoyé et provoquant des re-renders à chaque nav.

Le cache in-memory de `getAllCaData()` est **déjà en place** (ca-repository.ts, l 62–88, TTL 1h + protection concurrence) — ce n'est PAS le point bloquant principal en navigation, sauf en cold start Vercel.

---

## Top 5 problèmes confirmés (ordre d'impact ↓)

### 1. 🔴 `force-dynamic` sur le layout parent
**Fichier :** `app/(app)/layout.tsx:6`
**Ce qu'il se passe** : À chaque navigation vers `/dashboard`, `/tendances`, `/suivi`, etc., Next.js réévalue le layout → `auth.getUser()` (~100–200 ms round-trip Supabase) + `admin.from('profiles').select().single()` (~100–200 ms). Ces 2 calls sont en séquence.
**Impact** : 200–500 ms par navigation, 100 % des pages.

### 2. 🔴 `lucide-react` non tree-shaké (33 fichiers l'importent)
**Fichier :** `next.config.mjs` (aucune optim côté imports)
**Ce qu'il se passe** : Sans `experimental.optimizePackageImports`, chaque `"use client"` qui importe une icône embarque potentiellement tout le pack. Avec 22 composants client, le poids s'accumule.
**Impact** : 80–150 KB de JS inutile par bundle page → parsing + exécution plus lents, surtout en 4G / CPU modeste.

### 3. 🟠 Composants passifs marqués `"use client"`
**Fichiers coupables** :
- `components/dashboard/KpiCard.tsx` — juste une carte avec un lien
- `components/dashboard/CaGroupement.tsx` — affichage de KPI
- `components/shared/DataFreshnessBadge.tsx` — badge d'état
- `components/dashboard/MagasinsTable.tsx` (partiellement) — tableau

**Ce qu'il se passe** : Ces composants n'ont pas forcément besoin de state/handler client. Les garder en server component réduirait le JS envoyé et supprimerait l'hydratation inutile.
**Impact** : 40–80 ms de parsing JS + hydratation par navigation.

### 4. 🟠 Middleware `getUser()` sur (presque) toutes les requêtes
**Fichier :** `middleware.ts:30` + matcher l 36–38
**Ce qu'il se passe** : `supabase.auth.getUser()` est appelé même pour les API routes, les fonts, les manifest. C'est nécessaire pour refresh la session mais le matcher pourrait exclure plus.
**Impact** : 50–150 ms de latence edge par requête concernée.

### 5. 🟠 `count: "exact"` sur `suivis` (dashboard) et les 4 count de `imports/page.tsx`
**Fichiers :** `app/(app)/dashboard/page.tsx:64`, `app/(app)/administration/imports/page.tsx:72–86`
**Ce qu'il se passe** : `count: "exact"` force Postgres à faire un `COUNT(*)` sur la table entière. Tolérable tant que les tables sont petites, mais à surveiller.
**Impact** : 100–300 ms (augmente avec la taille des tables).

---

## Quick wins (< 30 min chacun)

### QW1 — `optimizePackageImports` pour lucide-react (5 min, gros gain)

`next.config.mjs` :
```diff
 const nextConfig = {
+  experimental: {
+    optimizePackageImports: ["lucide-react"],
+  },
   async headers() {
     return [{ source: "/:path*", headers: securityHeaders }];
   },
 };
```
**Gain attendu** : 80–150 KB par bundle page client, hydratation plus rapide.

### QW2 — Supprimer `force-dynamic` du layout parent (10 min, **le plus gros gain**)

`app/(app)/layout.tsx:6` :
```diff
- export const dynamic = "force-dynamic";
```
Le layout reste dynamique de facto (il appelle `cookies()` via Supabase). Retirer la directive permet à Next.js d'appliquer sa stratégie de **partial rendering** : le layout n'est plus réévalué à chaque navigation vers une page enfant.

**Gain attendu** : 200–500 ms par navigation inter-pages.

⚠️ À valider en preprod : vérifier que Sidebar affiche bien nom/prenom/role à jour après connexion et après changement de profil.

### QW3 — Mémoïser le fetch du profil via `React.cache` (15 min)

Extraire le fetch du profil dans `lib/auth/require-role.ts` (ou créer `lib/auth/current-user.ts`) :
```ts
import { cache } from 'react';
import 'server-only';

export const getCurrentUserProfile = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = getAdminClient();
  const { data: profile } = await admin
    .from('profiles').select('nom, prenom, role, actif').eq('id', user.id).single();
  return profile ? { ...profile, id: user.id, email: user.email } : null;
});
```
Avec `React.cache()`, si `layout.tsx` ET `page.tsx` appellent tous les deux cette fonction dans le même rendu, il n'y a **qu'un seul round-trip Supabase**. Aujourd'hui le layout fait son fetch et `requireRole` (appelé par les pages) refait un autre fetch → doublon évitable.

**Gain attendu** : 100–200 ms par navigation.

### QW4 — `count: "estimated"` là où la précision exacte n'est pas nécessaire (5 min)

`app/(app)/dashboard/page.tsx:64` :
```diff
-      .select("magasin", { count: "exact" })
+      .select("magasin", { count: "estimated" })
```
Idem dans `imports/page.tsx` si les KPIs affichés n'ont pas besoin d'être au chiffre près.

**Gain attendu** : 50–200 ms selon volume.

### QW5 — `React.memo` sur Sidebar + passer les icônes en props (15 min)

`components/layout/Sidebar.tsx` :
```diff
- export default function Sidebar({ userEmail, userNom, userPrenom, userRole }: SidebarProps) {
+ function SidebarImpl({ userEmail, userNom, userPrenom, userRole }: SidebarProps) {
    // ...
  }
+ export default React.memo(SidebarImpl);
```
Évite un re-render complet de la Sidebar quand seule la page change.

---

## Refactos moyens (1–3 h)

### R1 — Sortir les composants passifs de `"use client"` (2 h)

À auditer un par un :
- `KpiCard.tsx` — si aucun `onClick` JS, peut devenir server component. Le lien est déjà un `<a>` ou `<Link>`.
- `CaGroupement.tsx` — si pas de state, peut devenir server component.
- `DataFreshnessBadge.tsx` — idem.

Règle : un composant n'a besoin de `"use client"` que s'il utilise `useState`, `useEffect`, un event handler, ou un hook de navigation. Tout le reste peut rester server.

**Gain attendu** : 30–80 KB de JS en moins par page, rendu initial plus rapide.

### R2 — Préfetch intelligent de `getAllCaData` (1 h)

Le cache in-memory fonctionne sur instance chaude. Pour améliorer les cold starts :
- Option A (simple) : `unstable_cache(fetchAllCaData, ['ca_data_all'], { revalidate: 3600, tags: ['ca_data'] })` — à tester car le commentaire du code indique que ça dépassait 2 MB, mais Vercel a augmenté la limite depuis. À vérifier en preprod.
- Option B (propre) : matérialiser une vue agrégée Postgres par `(annee, semaine, magasin)` pour réduire le volume rapatrié à ~1k lignes au lieu de 10k.

### R3 — Server actions de recompute + `useTransition` pour Tendances (2 h)

`components/tendances/TendancesView.tsx:88–110` a un enchaînement `useSeuils → useEffect → debounce 250ms → recomputeTendancesAction → setState` qui lag sur changement de seuil. À remplacer par :
- `useMemo` sur les calculs purs
- `useDeferredValue` sur `seuils` pour un rendu async non bloquant (React 19 natif)
- Supprimer le debounce et la server action si le calcul est faisable côté client

**Gain attendu** : Interactions (filtres, sliders de seuils) de 500 ms → instantané.

---

## Actions concrètes à exécuter

**Ordre recommandé, en preprod d'abord, puis prod après validation.**

### Étape 1 — Préparer la branche
```bash
cd "/Users/nico/Documents/Claude/Projects/Super U V2/nextjs-app"
git checkout -b perf/quick-wins
```

### Étape 2 — Appliquer QW1 + QW4 (les plus safe)
Éditer `next.config.mjs` pour ajouter `experimental.optimizePackageImports` (cf. QW1), puis remplacer `count: "exact"` par `count: "estimated"` dans `app/(app)/dashboard/page.tsx:64`.

### Étape 3 — Tester en local
```bash
npm run build && npm run start
# Ouvrir http://localhost:3000, naviguer entre Dashboard / Tendances / Suivi
# Vérifier dans l'onglet Network de la devtools que les bundles JS sont plus petits
# Vérifier que les KPIs s'affichent correctement
```

### Étape 4 — Push en preprod et valider
```bash
git add -A && git commit -m "perf: optimizePackageImports + count estimated"
git push origin perf/quick-wins
# Merge vers preprod via la PR, puis tester sur https://preprod.zyouane.fr
```

À vérifier en preprod (appliquer les [memories preprod first](../memory/feedback_preprod_first.md) et [tests bdd parallèles](../memory/feedback_mock_views_paralleles.md)) :
- Dashboard affiche bien les 3 KPI
- Navigation Dashboard → Tendances → Suivi fluide (mesurer au chrono)
- Aucune erreur console CSP / Supabase

### Étape 5 — Ajouter QW2 + QW3 (profil en cache) dans une 2e PR
Retirer `force-dynamic` de `app/(app)/layout.tsx:6` et centraliser le fetch profil dans `lib/auth/current-user.ts` avec `React.cache`. Adapter le layout pour l'utiliser, et `requireRole` aussi.

```bash
git checkout -b perf/profile-cache
# Éditer les 3 fichiers ci-dessus
npm run build && npm run start
# Tester login → dashboard → changement de page → logout → re-login
# Vérifier que le rôle/nom reste cohérent en Sidebar
git add -A && git commit -m "perf: cache profile fetch + remove force-dynamic layout"
git push origin perf/profile-cache
```

### Étape 6 — Prod
Après 24–48 h de preprod stable, merger vers `main` pour déploiement auto Vercel sur zyouane.fr.

### Étape 7 — Mesurer le gain
Après déploiement prod, lancer un audit Lighthouse avant/après :
```bash
npx lighthouse https://zyouane.fr/dashboard --only-categories=performance --view
```
Cibler : **TTFB < 500 ms**, **LCP < 2.5 s**, **TTI < 3.5 s**.

---

## Ce qu'on NE fait PAS tout de suite
- Le refacto `MessagePack` / Vercel KV sur ca_data : trop risqué avant deadline 28/04.
- Sidebar en server component : gain secondaire, à faire après stabilisation.
- Changement d'architecture RLS / JWT claims : trop impactant, à planifier séparément.
