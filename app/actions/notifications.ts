"use server";

// Server Actions pour les préférences de notifications utilisateur.
//
// L'opt-in/opt-out passe par la RPC `update_my_email_preferences` (cf. migration
// 012) qui est SECURITY DEFINER et update uniquement le profil de l'user
// authentifié. Pas besoin d'admin RLS, pas de risque qu'un user modifie celui
// d'un autre.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function updateMyEmailDigestAction(
  enabled: boolean,
): Promise<{ ok: true; value: boolean } | { error: string }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("update_my_email_preferences", {
      p_weekly_digest: enabled,
    });
    if (error) {
      console.error("[notifications] update_my_email_preferences:", error);
      return { error: error.message };
    }
    revalidatePath("/compte");
    return { ok: true, value: Boolean(data) };
  } catch (e) {
    console.error("[notifications] threw:", e);
    return { error: e instanceof Error ? e.message : "Erreur inconnue" };
  }
}
