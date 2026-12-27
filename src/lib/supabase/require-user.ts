import { createClient } from "./server";

/** The signed-in user, for server actions. */
export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sua sessão expirou. Entre de novo.");
  return { supabase, userId: user.id };
}
