// Types générés manuellement — à remplacer par `supabase gen types typescript` si besoin
//
// IMPORTANT : GenericTable (@supabase/postgrest-js v2.x) exige Row + Insert + Update + Relationships.
// Sans Relationships, toutes les inférences de type tombent sur `never`.

export type Role = "admin" | "directeur" | "uploader";

// Aligné sur la migration 006 (CHECK constraints).
// Note : le type TS existant dans lib/data/types.ts n'exposait que 3 statuts —
// on ajoute 'ignore' ici car la BDD le supporte (soft-delete d'un suivi).
export type SuiviStatut = "en_attente" | "en_cours" | "resolu" | "ignore";

// Aligné sur les CHECK constraints de suivi.origine (migrations 006 + 010).
// - 7 valeurs "baisse chez moi" (Tendances) : 006
// - 5 valeurs "surperformance chez l'autre" (AutresU) : 010
// - "autre" : partagée par les 2 vues
export type SuiviOrigine =
  // Tendances — baisse
  | "saisonnalite"
  | "promo_concurrence"
  | "rupture_fournisseur"
  | "action_commerciale"
  | "probleme_qualite"
  | "conjoncture"
  // AutresU — surperformance
  | "meilleur_assortiment"
  | "meilleure_expo"
  | "prix_agressif"
  | "animation_commerciale"
  | "expertise_specifique"
  // Fourre-tout
  | "autre";

export type SuiviActiviteType =
  | "comment"
  | "created"
  | "statut_change"
  | "responsable_change"
  | "origine_change"
  | "resolved";

export interface Database {
  public: {
    Tables: {
      // ─── Auth & users ─────────────────────────────────────────────
      profiles: {
        Row: {
          id: string;
          nom: string | null;
          prenom: string | null;
          role: Role;
          actif: boolean;
          created_at: string;
        };
        Insert: {
          id: string;
          nom?: string | null;
          prenom?: string | null;
          role?: Role;
          actif?: boolean;
          created_at?: string;
        };
        Update: {
          nom?: string | null;
          prenom?: string | null;
          role?: Role;
          actif?: boolean;
        };
        Relationships: [];
      };
      magasins: {
        Row: {
          id: string;
          nom: string;
          nom_uperf: string | null;
          actif: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          nom: string;
          nom_uperf?: string | null;
          actif?: boolean;
        };
        Update: {
          nom?: string;
          nom_uperf?: string | null;
          actif?: boolean;
        };
        Relationships: [];
      };
      user_magasins: {
        Row: {
          user_id: string;
          magasin_id: string;
        };
        Insert: {
          user_id: string;
          magasin_id: string;
        };
        Update: {
          user_id?: string;
          magasin_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_magasins_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_magasins_magasin_id_fkey";
            columns: ["magasin_id"];
            isOneToOne: false;
            referencedRelation: "magasins";
            referencedColumns: ["id"];
          },
        ];
      };
      // ─── Référentiel produit ───────────────────────────────────────
      filieres: {
        Row: { id: number; code: string; libelle: string; created_at: string };
        Insert: { code: string; libelle: string };
        Update: { code?: string; libelle?: string };
        Relationships: [];
      };
      secteurs: {
        Row: { id: number; filiere_id: number; code: string; libelle: string; created_at: string };
        Insert: { filiere_id: number; code: string; libelle: string };
        Update: { code?: string; libelle?: string };
        Relationships: [
          {
            foreignKeyName: "secteurs_filiere_id_fkey";
            columns: ["filiere_id"];
            isOneToOne: false;
            referencedRelation: "filieres";
            referencedColumns: ["id"];
          },
        ];
      };
      familles_caisse: {
        Row: { id: number; secteur_id: number; code: string; libelle: string; created_at: string };
        Insert: { secteur_id: number; code: string; libelle: string };
        Update: { code?: string; libelle?: string };
        Relationships: [
          {
            foreignKeyName: "familles_caisse_secteur_id_fkey";
            columns: ["secteur_id"];
            isOneToOne: false;
            referencedRelation: "secteurs";
            referencedColumns: ["id"];
          },
        ];
      };
      // ─── Seuils ───────────────────────────────────────────────────
      seuils_config: {
        Row: {
          id: number;            // toujours 1 (singleton)
          z_court_terme: string; // numeric → string en JS (PostgREST)
          z_long_terme: string;
          fenetre_glissante: number;
          streak_orange: number;
          streak_rouge: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          id?: number;
          z_court_terme?: number;
          z_long_terme?: number;
          fenetre_glissante?: number;
          streak_orange?: number;
          streak_rouge?: number;
          updated_by?: string | null;
        };
        Update: {
          z_court_terme?: number;
          z_long_terme?: number;
          fenetre_glissante?: number;
          streak_orange?: number;
          streak_rouge?: number;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "seuils_config_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      seuils_overrides: {
        Row: {
          id: string;
          secteur_id: number;
          famille_caisse_id: number | null;
          z_court_terme: string | null;
          z_long_terme: string | null;
          fenetre_glissante: number | null;
          streak_orange: number | null;
          streak_rouge: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          secteur_id: number;
          famille_caisse_id?: number | null;
          z_court_terme?: number | null;
          z_long_terme?: number | null;
          fenetre_glissante?: number | null;
          streak_orange?: number | null;
          streak_rouge?: number | null;
        };
        Update: {
          z_court_terme?: number | null;
          z_long_terme?: number | null;
          fenetre_glissante?: number | null;
          streak_orange?: number | null;
          streak_rouge?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "seuils_overrides_secteur_id_fkey";
            columns: ["secteur_id"];
            isOneToOne: false;
            referencedRelation: "secteurs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "seuils_overrides_famille_caisse_id_fkey";
            columns: ["famille_caisse_id"];
            isOneToOne: false;
            referencedRelation: "familles_caisse";
            referencedColumns: ["id"];
          },
        ];
      };
      // ─── Suivi ────────────────────────────────────────────────────
      suivi: {
        Row: {
          id: string;
          magasin_id: string;
          filiere: string | null;
          secteur: string | null;
          famille_caisse: string;
          statut: SuiviStatut;
          origine: SuiviOrigine | null;
          responsable_id: string | null;
          tag: "court" | "long" | "both" | null;
          streak: number | null;
          ca_en_jeu: string | null; // numeric → string (PostgREST)
          evol: string | null;
          ecart: string | null;
          resolved_at: string | null;
          resolved_summary: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          magasin_id: string;
          filiere?: string | null;
          secteur?: string | null;
          famille_caisse: string;
          statut?: SuiviStatut;
          origine?: SuiviOrigine | null;
          responsable_id?: string | null;
          tag?: "court" | "long" | "both" | null;
          streak?: number | null;
          ca_en_jeu?: number | null;
          evol?: number | null;
          ecart?: number | null;
          resolved_at?: string | null;
          resolved_summary?: string | null;
          created_by?: string | null;
        };
        Update: {
          statut?: SuiviStatut;
          origine?: SuiviOrigine | null;
          responsable_id?: string | null;
          resolved_summary?: string | null;
          resolved_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "suivi_magasin_id_fkey";
            columns: ["magasin_id"];
            isOneToOne: false;
            referencedRelation: "magasins";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "suivi_responsable_id_fkey";
            columns: ["responsable_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "suivi_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      suivi_activite: {
        Row: {
          id: string;
          suivi_id: string;
          type: SuiviActiviteType;
          content: string | null;
          from_value: string | null;
          to_value: string | null;
          author_id: string | null;
          author_name: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          suivi_id: string;
          type: SuiviActiviteType;
          content?: string | null;
          from_value?: string | null;
          to_value?: string | null;
          author_id?: string | null;
          author_name?: string | null;
        };
        Update: {
          content?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "suivi_activite_suivi_id_fkey";
            columns: ["suivi_id"];
            isOneToOne: false;
            referencedRelation: "suivi";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "suivi_activite_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      v_users_magasins: {
        Row: {
          id: string;
          nom: string | null;
          prenom: string | null;
          role: Role;
          actif: boolean;
          created_at: string;
          email: string;
          last_sign_in_at: string | null;
          invited_at: string | null;
          magasins: Array<{ id: string; nom: string }>;
        };
        Relationships: [];
      };
      v_suivi: {
        Row: {
          id: string;
          magasin_id: string;
          filiere: string | null;
          secteur: string | null;
          famille_caisse: string;
          statut: SuiviStatut;
          origine: SuiviOrigine | null;
          responsable_id: string | null;
          tag: "court" | "long" | "both" | null;
          streak: number | null;
          ca_en_jeu: string | null;
          evol: string | null;
          ecart: string | null;
          resolved_at: string | null;
          resolved_summary: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          magasin_nom: string | null;
          responsable_nom: string | null;
          responsable_prenom: string | null;
          responsable_initiales: string | null;
          created_by_nom: string | null;
          created_by_prenom: string | null;
          nb_commentaires: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      // Toggle l'opt-in digest hebdo de l'user authentifié.
      // RPC SECURITY DEFINER (cf. migration 012). Lève si auth.uid() est NULL.
      update_my_email_preferences: {
        Args: { p_weekly_digest: boolean };
        Returns: boolean;
      };
    };
    Enums: {
      role: Role;
    };
    CompositeTypes: Record<string, never>;
  };
}

// ─── Types métier ─────────────────────────────────────────────

export type UserWithMagasins =
  Database["public"]["Views"]["v_users_magasins"]["Row"];

export type Magasin = Database["public"]["Tables"]["magasins"]["Row"];

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export type SuiviRow = Database["public"]["Tables"]["suivi"]["Row"];
export type SuiviInsert = Database["public"]["Tables"]["suivi"]["Insert"];
export type SuiviActiviteRow = Database["public"]["Tables"]["suivi_activite"]["Row"];
export type SuiviActiviteInsert = Database["public"]["Tables"]["suivi_activite"]["Insert"];
export type VSuiviRow = Database["public"]["Views"]["v_suivi"]["Row"];
