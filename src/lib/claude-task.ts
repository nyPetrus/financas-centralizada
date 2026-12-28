import "server-only";

// The user's scheduled task in Claude Code, started through its API trigger.
// It uses their Claude subscription. The request carries no data: the task
// finds what to do in the database (the "claude" schema, migration 0032).
// https://platform.claude.com/docs/en/api/claude-code/routines-fire

const TIMEOUT_MS = 15_000;

/** Starts the task. Returns why it couldn't, in words for the user, or null. */
export async function startClaudeTask(): Promise<string | null> {
  const url = process.env.CLAUDE_TASK_URL;
  const token = process.env.CLAUDE_TASK_TOKEN;
  if (!url || !token) return "Falta configurar o endereço e a chave da tarefa do Claude na Vercel.";

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (response.ok) return null;
    console.error("The Claude task didn't start:", response.status, await response.text());
    if (response.status === 401) return "A chave da tarefa do Claude não vale mais. Gere outra e atualize na Vercel.";
    if (response.status === 404) return "A tarefa do Claude não existe mais.";
    if (response.status === 429) return "A tarefa do Claude chegou ao limite de usos por hora. Tente mais tarde.";
    if (response.status === 400) return "O Claude recusou o pedido. Veja se a tarefa está ativa.";
  } catch (err) {
    console.error("The Claude task didn't start:", err);
  }
  return "Não foi possível acionar o Claude.";
}
