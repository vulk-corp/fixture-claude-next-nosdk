# Pilotage de CA — Super U

Outil de pilotage du chiffre d'affaires pour un groupement de supermarchés.

**Stack** : Next.js 14 (App Router) · TypeScript · Tailwind · Supabase (Postgres + Auth + RLS) · Vercel.

## Installation locale

```bash
npm install
cp .env.local.example .env.local   # puis remplir les valeurs
npm run dev
```

L'app tourne sur `http://localhost:3000`.

## Variables d'environnement

| Clé | Source | Exposée au client ? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Settings > API | oui |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase > Settings > API | oui |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase > Settings > API | **non** (serveur uniquement) |
| `NEXT_PUBLIC_APP_URL` | URL publique de l'app | oui |

Voir `.env.local.example`.

## Base de données

Les migrations SQL vivent dans `../supabase/migrations/` (hors de ce repo si on pousse uniquement `nextjs-app/` — à repointer si on restructure).

Appliquer le schéma : Supabase Dashboard > SQL Editor > coller le contenu de `001_init_schema.sql`.

## Déploiement

Push sur `main` → déploiement auto sur Vercel (Production).
Push sur toute autre branche → Preview deployment.

Détail des étapes dans `SETUP.md`.

## Scripts

- `npm run dev` — serveur de dev
- `npm run build` — build prod (ce que Vercel exécute)
- `npm run start` — serveur prod en local (après build)
- `npm run lint` — lint
