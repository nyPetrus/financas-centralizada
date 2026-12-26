# 001: Plano da troca de nome

Como a [spec](spec.md) foi executada.

## Código ([PR 4](https://github.com/nyPetrus/financas-centralizada/pull/4))

| Arquivo | Mudança |
| --- | --- |
| `src/app/layout.tsx` | Título da aba do navegador |
| `src/app/login/page.tsx` | Título da tela de login |
| `src/app/manifest.ts` | Nome e nome curto do atalho no celular |
| `src/components/sidebar-nav.tsx` | Nome no menu, em letra um pouco menor para caber |
| `package.json` e `package-lock.json` | Nome do pacote |
| `CLAUDE.md` e outros documentos | Nome, repositório e endereço |

## Serviços

1. **Vercel:** renomear o projeto e adicionar o endereço novo, mantendo o antigo
   no ar durante a troca.
2. **Google Cloud:** incluir
   `https://financascentralizada.vercel.app/api/google-drive/callback` nas URIs
   de redirecionamento do cliente OAuth.
3. **Supabase:** renomear o projeto, trocar a Site URL e incluir o endereço novo
   nas Redirect URLs.
4. **GitHub:** renomear o repositório e fazer o merge do PR 4.
5. **Pasta local:** copiar para a pasta nova, atualizar o endereço do
   repositório e testar o build.
6. **Limpeza:** remover o endereço antigo do Google, do Supabase e da Vercel, e
   apagar a pasta antiga.

## Banco de dados

Nenhuma migração.

## O que aprendemos

- Depois da troca, a Site URL do Supabase apareceu com outro endereço da Vercel
  (`financas-centralizada-personal-be26.vercel.app`), sem que a tivéssemos
  mudado. A causa não foi confirmada. Ela foi corrigida; vale conferi-la de novo
  sempre que o projeto for renomeado.
- O GitHub redireciona os nomes antigos do repositório. Criar outro repositório
  com um desses nomes quebraria o redirecionamento.
