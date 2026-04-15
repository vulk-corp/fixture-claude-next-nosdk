-- ============================================================
-- Super U Pilotage — Migration initiale
-- À exécuter dans Supabase > SQL Editor
-- ============================================================

-- ─── EXTENSION ───────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── MAGASINS ─────────────────────────────────────────────────
CREATE TABLE magasins (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nom        TEXT NOT NULL,
  actif      BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── PROFILES (extend auth.users) ────────────────────────────
-- Créé automatiquement via trigger après inscription
CREATE TABLE profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nom          TEXT,
  prenom       TEXT,
  role         TEXT NOT NULL DEFAULT 'directeur'
                   CHECK (role IN ('admin', 'directeur')),
  actif        BOOLEAN DEFAULT true,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ─── USER_MAGASINS (affectation magasin ↔ user) ───────────────
CREATE TABLE user_magasins (
  user_id    UUID REFERENCES profiles(id) ON DELETE CASCADE,
  magasin_id UUID REFERENCES magasins(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, magasin_id)
);

-- ─── TRIGGER : créer le profil à la création du user auth ─────
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id)
  VALUES (NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ─── VUE PRATIQUE : users avec leurs magasins ─────────────────
CREATE VIEW v_users_magasins AS
SELECT
  p.id,
  p.nom,
  p.prenom,
  p.role,
  p.actif,
  p.created_at,
  u.email,
  u.last_sign_in_at,
  u.invited_at,
  COALESCE(
    json_agg(
      json_build_object('id', m.id, 'nom', m.nom)
      ORDER BY m.nom
    ) FILTER (WHERE m.id IS NOT NULL),
    '[]'
  ) AS magasins
FROM profiles p
JOIN auth.users u ON u.id = p.id
LEFT JOIN user_magasins um ON um.user_id = p.id
LEFT JOIN magasins m ON m.id = um.magasin_id
GROUP BY p.id, p.nom, p.prenom, p.role, p.actif, p.created_at,
         u.email, u.last_sign_in_at, u.invited_at;

-- ─── ROW LEVEL SECURITY ───────────────────────────────────────

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE magasins ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_magasins ENABLE ROW LEVEL SECURITY;

-- profiles : les admins voient tout ; un user voit son propre profil
CREATE POLICY "admin_all_profiles" ON profiles
  FOR ALL
  TO authenticated
  USING (
    (SELECT role FROM profiles WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY "user_own_profile" ON profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- magasins : lecture pour tous les users authentifiés
CREATE POLICY "authenticated_read_magasins" ON magasins
  FOR SELECT TO authenticated USING (true);

-- magasins : écriture pour admins uniquement
CREATE POLICY "admin_write_magasins" ON magasins
  FOR ALL TO authenticated
  USING (
    (SELECT role FROM profiles WHERE id = auth.uid()) = 'admin'
  );

-- user_magasins : admins gèrent tout ; users lisent leurs propres affectations
CREATE POLICY "admin_all_user_magasins" ON user_magasins
  FOR ALL TO authenticated
  USING (
    (SELECT role FROM profiles WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY "user_own_magasins" ON user_magasins
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- ─── SEED : magasins Sageau SA ────────────────────────────────
INSERT INTO magasins (nom) VALUES
  ('Vaucresson'),
  ('Le Chesnay Pottier'),
  ('Le Port Marly'),
  ('Noisy le Roi'),
  ('Le Plessis Robinson'),
  ('Versailles'),
  ('Poissy'),
  ('Savigny sur Orge'),
  ('Rocquencourt'),
  ('Le Chesnay Louveciennes');
