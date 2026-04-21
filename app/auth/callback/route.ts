import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

/**
 * Valide le paramètre `next` pour éviter un open redirect.
 *
 * Règles :
 *   - doit commencer par `/`
 *   - ne doit PAS commencer par `//` (URL protocole-relative = redirection externe)
 *   - ne doit PAS commencer par `/\` (Windows / navigateurs tolérants)
 *   - pas de backslash, espace, tab, newline, ni caractère de contrôle
 *
 * Tout ce qui ne respecte pas ces règles retombe sur `/dashboard`.
 */
function sanitizeNext(raw: string | null): string {
  const FALLBACK = "/dashboard";
  if (!raw) return FALLBACK;
  if (!raw.startsWith("/")) return FALLBACK;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return FALLBACK;
  // Refuse backslashes + contrôles + espaces
  if (/[\\\s\x00-\x1f\x7f]/.test(raw)) return FALLBACK;
  return raw;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
