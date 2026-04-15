# Setup — Super U Pilotage (Next.js)

## 1. Supabase

1. Créer un projet sur [supabase.com](https://supabase.com)
2. Aller dans **SQL Editor** et exécuter le fichier `../supabase/migrations/001_init_schema.sql`
3. Dans **Authentication > URL Configuration**, ajouter :
   - Site URL : `https://votre-app.vercel.app`
   - Redirect URLs : `https://votre-app.vercel.app/auth/callback`
4. Dans **Authentication > Email Templates > Invite user**, personnaliser si souhaité
5. Récupérer dans **Settings > API** :
   - `Project URL`
   - `anon public key`

## 2. Variables d'environnement

Copier `.env.local.example` en `.env.local` et remplir :

```
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

## 3. Lancer en local

```bash
npm install
npm run dev
```

## 4. Déployer sur Vercel

1. Pousser le dossier `nextjs-app/` sur GitHub (ou à la racine du repo)
2. Importer le projet sur [vercel.com](https://vercel.com)
3. Ajouter les variables d'environnement dans **Settings > Environment Variables**
4. Deploy 🚀

## 5. Créer les premiers admins (Maxime + Arnaud)

Dans Supabase > **Authentication > Users**, créer les deux comptes manuellement.
Puis dans **SQL Editor** :

```sql
UPDATE profiles 
SET role = 'admin', nom = 'Sageau', prenom = 'Maxime'
WHERE id = 'UUID_DE_MAXIME';

UPDATE profiles 
SET role = 'admin', nom = 'XXX', prenom = 'Arnaud'
WHERE id = 'UUID_D_ARNAUD';
```
