// Types générés manuellement — à remplacer par `supabase gen types typescript` si besoin
//
// IMPORTANT : GenericTable (@supabase/postgrest-js v2.x) exige Row + Insert + Update + Relationships.
// Sans Relationships, toutes les inférences de type tombent sur `never`.

export type Role = "admin" | "directeur" | "uploader";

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
    };
    Functions: Record<string, never>;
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
