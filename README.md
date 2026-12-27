# Finanças Centralizada

App pessoal de finanças e orçamento. Junta as transações dos bancos em um só
lugar, organiza por categoria e classe e compara o planejado com o realizado.

No ar em https://financascentralizada.vercel.app (acesso com login).

## Páginas

| Página | Para que serve |
| --- | --- |
| Dashboard | Totais de cada mês do ano, por tipo, autonomia, categoria e classe |
| Budget | Plano do ano por categoria e execução de cada mês |
| Search | Transações, com filtros e edição em lote |
| Groups | Categorias e classes |
| Descriptions | Regras que categorizam transações pela descrição |
| Accounts | Contas, sincronização com o banco e importação de extratos |

## Como é feito

- [Next.js](https://nextjs.org) 16, TypeScript, Tailwind e shadcn/ui
- [Supabase](https://supabase.com): banco de dados e login
- [Pluggy](https://pluggy.ai): sincronização com os bancos
- [Vercel](https://vercel.com): hospedagem; cada merge na `main` publica o app

## Rodar no computador

1. Crie o arquivo `.env.local` com as variáveis listadas em
   [CLAUDE.md](CLAUDE.md).
2. Rode `npm install` e depois `npm run dev`.
3. Abra http://localhost:3000.

As mudanças no banco ficam em `supabase/migrations/` e são aplicadas à mão, no
SQL Editor do Supabase.

## Documentação

- [`specs/`](specs): o que foi pedido, decidido e planejado em cada mudança
- [`CLAUDE.md`](CLAUDE.md): regras do projeto e índice do que o Claude lê
- [`TODO.md`](TODO.md): pendências do app e melhorias técnicas
