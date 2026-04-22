# Roadmap — Zyouane (ex Super U Pilotage)

> Dernière mise à jour : 20 avril 2026
> Échéance forte : **lundi 28 avril 2026** — outil en prod avec vraies données pour Max (directeur groupement Super U).

---

## 🚧 En cours

### Emails transactionnels (invite + reset mdp)

Migration du SMTP Resend de mode sandbox vers production avec domaine vérifié `zyouane.fr`.

- [x] Domaine `zyouane.fr` acheté chez OVH (Zimbra Starter + DNSSEC inclus, renouvellement 7,79 €/an)
- [x] Resend : domaine ajouté (région Ireland eu-west-1), DNS posés dans OVH, domaine **vérifié**
- [x] Supabase preprod : `Sender email = noreply@zyouane.fr`, `Sender name = Zyouane`
- [ ] Templates email FR en preprod : **Invite user** + **Reset password** + (optionnel) Confirm signup
- [ ] Tests bout-en-bout en preprod : inviter un user réel + tester reset mdp
- [ ] Répliquer la config sur Supabase **prod** : Sender email + templates FR
- [ ] Tests rapides en prod

---

## 🔴 Haute priorité (avant le 28/04)

### 1. Brancher les seuils sur Supabase
Aujourd'hui stockés en `localStorage` du navigateur → perdus si l'user vide ses cookies, pas partagés entre admins.
- Modifier `lib/hooks/useSeuils.ts` pour lire `seuils_config` + `seuils_overrides` depuis Supabase
- Créer une Server Action pour l'écriture
- Migration douce : garder fallback localStorage tant qu'aucune ligne Supabase n'est écrite

### 2. Brancher l'admin magasins sur Supabase
Actuellement alimenté par le mock `lib/data/magasins-mock.ts`.
- Remplacer par fetch des 22 colonnes de la table `magasins`
- Écriture via Server Action
- Conserver la mock pour les tests unitaires

### 3. Accès preprod pour Max
- Confirmer son email (proposé : `maximage@gmail.com`)
- L'inviter en rôle **directeur** via l'interface une fois les emails opérationnels
- Lui préparer un jeu de données preprod représentatif

### 4. Rôle "uploader"
Décidé avec Max : un user dédié uploadera chaque lundi matin les exports UPERF.
- Créer le rôle `uploader` côté base (enum `role`)
- UI d'upload restreinte à ce rôle + admin
- Page d'upload dans `/administration/imports` (déjà amorcée)

### 5. Branding "Zyouane" dans l'app
Décision prise le 20/04 : le produit s'appelle désormais **Zyouane**, plus "Super U Pilotage / Sageau SA".
- Page login : titre + sous-titre + favicon
- Sidebar / header interne
- Meta `<title>`, description
- README + SETUP

### 6. Feedbacks Max (call 5 — 17/04)
- [ ] **Visualisation +/-** : remplacer les histogrammes vert/rouge par une représentation immédiatement lisible en 2 secondes (flèches, deltas chiffrés, heatmap). À maquetter avant dev.
- [ ] **Option "station service"** dans les services du magasin (colonne `magasins.has_station_service` à ajouter, checkbox dans l'admin magasin)
- [ ] **Édition de l'email d'un user** depuis l'interface admin (boîtes génériques tournantes chez les directeurs)

---

## 🟡 Moyenne priorité

### 7. Protection branches GitHub
- Règle sur `main` : require PR + status checks (build + lint)
- Empêche les push directs sur main (déjà la règle, à rendre technique)

### 8. Script import CA hebdo
- Parser l'export Excel UPERF standard
- Upsert dans `ca_data` (clé unique `annee × semaine × magasin × filière × secteur × famille`)
- À terme : déclenchable via GitHub Action cron ou UI uploader

### 9. Docker + Supabase CLI
Aujourd'hui les migrations sont copiées-collées à la main entre projets.
- Setup Docker local
- `supabase db pull / push / migration new` pour un workflow propre
- Versionner le trigger `handle_new_user()` (actuellement non capturé par pg_dump)

### 10. Boîte `contact@zyouane.fr`
- Créer la boîte dans Zimbra OVH
- Utiliser comme adresse de contact publique (footer, page login) si besoin

---

## 🟢 Basse priorité

### 11. Tests auto + CI
- GitHub Action `npm run build` + `npm run lint` sur chaque PR
- Plus tard : E2E Playwright sur les flows critiques (login, invite, upload CA)

### 12. Monitoring & observabilité
- Vercel Analytics
- Alertes Supabase (quota, erreurs auth)
- Uptime monitor externe (ex. UptimeRobot gratuit)

### 13. Cache CA partagé entre instances Vercel
Actuellement in-memory module-level → chaque cold start refetch Supabase (~300 ms). Acceptable.
Si le trafic augmente : Redis / KV Vercel.

### 14. Self-signup (si un jour)
- Activer "Email confirmations" dans Supabase
- Activer le template "Confirm signup" (déjà rédigé, voir `docs/guide-aide-contextuelle.md`)
- Ajouter page `/signup`
- Politique d'approbation admin après inscription

### 15. Custom domain Vercel — `zyouane.fr` + `preprod.zyouane.fr`
En cours d'implémentation le 20/04. Choix final : apex `zyouane.fr` pour la prod (pas de site vitrine prévu court terme, on pourra le re-router plus tard si besoin).
Étapes :
- Vercel : ajouter `zyouane.fr` (+ auto-redirect `www.zyouane.fr`) sur branche `main`, ajouter `preprod.zyouane.fr` sur branche `preprod` via "Add Existing"
- OVH : poser A record `@ → 76.76.21.21`, CNAME `www → cname.vercel-dns.com.`, CNAME `preprod → cname.vercel-dns.com.` dans la zone DNS `zyouane.fr` (ne pas toucher aux MX/TXT email)
- Supabase prod + preprod : mettre à jour Site URL + Redirect URLs (ajouter les nouveaux domaines au whitelist)
- Vercel env : changer `NEXT_PUBLIC_APP_URL` en `https://zyouane.fr` (Production) / `https://preprod.zyouane.fr` (Preview)
- Redéploiement prod + preprod

---

## 🧱 Dette technique connue

| Sujet | Impact | Priorité |
|---|---|---|
| Dev local et preprod partagent la même base Supabase staging | Risque ops destructive | Moyen |
| Trigger `handle_new_user` non versionné dans `supabase/triggers/` | Perte si recréation projet | Bas |
| Rate limit 12s court-terme Supabase `/auth/v1/recover` (429 si clics répétés) | Confusion user | Bas — à adresser côté UX (désactiver bouton après clic) |

---

## ✅ Récemment terminé (avril 2026)

- Câblage CA → Supabase (table `ca_data`, 47 000 lignes, ~9,5 Mo) — 16/04
- Suppression de `ca_data.json` du bundle — 16/04
- Pagination Supabase `max_rows = 10 000` — 16/04
- Architecture preprod / prod (2 bases, 2 branches, 2 URLs Vercel) — 16/04
- Migration SMTP Supabase → Resend — 20/04
- Domaine custom `zyouane.fr` + vérification Resend — 20/04
