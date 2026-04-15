// Types générés manuellement — à remplacer par `supabase gen types typescript` si besoin

export type Role = "admin" | "directeur";

export interface Database {
  public: {
    Tables: {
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
      };
      magasins: {
        Row: {
          id: string;
          nom: string;
          actif: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          nom: string;
          actif?: boolean;
        };
        Update: {
          nom?: string;
          actif?: boolean;
        };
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
        Delete: {
          user_id: string;
          magasin_id: string;
        };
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
      };
    };
    Functions: Record<string, never>;
    Enums: {
      role: Role;
    };
  };
}

// ─── Types métier ─────────────────────────────────────────────

export type UserWithMagasins =
  Database["public"]["Views"]["v_users_magasins"]["Row"];

export type Magasin = Database["public"]["Tables"]["magasins"]["Row"];

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
