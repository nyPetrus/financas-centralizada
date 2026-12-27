// Supabase Auth reports errors in English; its codes are stable, the texts
// aren't (https://supabase.com/docs/guides/auth/debugging/error-codes).
const MESSAGES: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed: "Confirme seu e-mail antes de entrar.",
  user_already_exists: "Já existe uma conta com esse e-mail.",
  email_exists: "Já existe uma conta com esse e-mail.",
  email_address_invalid: "Esse e-mail não é válido.",
  weak_password: "Escolha uma senha mais forte.",
  signup_disabled: "A criação de contas está desativada.",
  over_request_rate_limit: "Muitas tentativas. Espere alguns minutos e tente de novo.",
  over_email_send_rate_limit: "Muitos e-mails enviados. Espere um pouco e tente de novo.",
};

export function authErrorMessage(code: string | undefined, fallback: string): string {
  return (code && MESSAGES[code]) || fallback;
}
