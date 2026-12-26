# 001: Troca de nome para Finanças Centralizada

- **Situação:** concluída em 26/12/2026
- **Pedido por:** Nayme
- **Observação:** registro escrito depois da mudança. Nas próximas specs, este
  arquivo é aprovado antes do plano, e o plano antes do código.

## Objetivo

Dar ao app um nome único, usado do mesmo jeito em todos os lugares: na tela, no
código, na hospedagem e no banco de dados.

## Regras

O nome muda de formato conforme o lugar:

| Onde | Nome |
| --- | --- |
| Nome exibido no app | Finanças Centralizada |
| Pasta, repositório e projeto na Vercel | `financas-centralizada` |
| Endereço na web | `financascentralizada.vercel.app` |
| Projeto no Supabase | `financas_centralizada` |

- No atalho do celular, o nome curto é "Finanças", para não ser cortado.
- Tabelas e dados do banco não mudam.
- Os números do app não mudam.
- Os endereços e as pastas com nomes antigos deixam de existir no fim da troca.

## Fora do escopo

- Traduzir o restante da interface.
- Mudar funcionalidades ou cálculos.

## Critérios de pronto

- [x] O app publicado informa o nome "Finanças Centralizada".
- [x] A tela de login abre em `financascentralizada.vercel.app`.
- [x] O endereço antigo foi removido da Vercel, do Google e do Supabase.
- [x] O repositório e os projetos na Vercel e no Supabase têm o nome novo.
- [x] O build passa na pasta local nova, e a antiga foi apagada.
- [ ] A conexão com o Google Drive funciona pelo endereço novo (ainda não
      testada).

## Histórico de nomes

| Nome | Endereço |
| --- | --- |
| `finances-app` | `finances-app-two-zeta.vercel.app` |
| `financas-gestao` | `financas-concentrador.vercel.app` |
| `financas-centralizada` (atual) | `financascentralizada.vercel.app` |
