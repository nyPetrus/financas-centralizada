# 004: Plano de entidade, grupo e subgrupo

Como a [spec](spec.md) será executada.

- **Situação:** aprovado em 27/12/2026

## O que muda no uso

- **A classificação passa a ser automática.** Hoje ela só acontece no botão
  "Apply rules". Ela passará a rodar também no fim da sincronização com o banco e
  da importação de CSV. O botão continua, para o que ficou para trás.
- **Vazio não conta como escolha.** Se Nayme apagar a entidade ou o grupo de uma
  transação, o app pode preenchê-los de novo na próxima vez. Para manter um valor,
  é preciso escolher outro.

## Banco de dados

Uma migração, que só acrescenta. O app atual continua funcionando depois dela.

| Onde | O que entra |
| --- | --- |
| `entities` (nova) | Nome, grupo, subgrupo e autonomia padrão (opcionais), ativa ou não |
| `entity_patterns` (nova) | Textos de reconhecimento de cada entidade e o modo: igual, começa com ou contém. O mesmo texto não se repete |
| `transactions.entity_id` (nova coluna) | A entidade da transação, opcional |

- As duas tabelas seguem a regra de acesso das outras: cada usuário só vê o que é
  seu.
- O banco recusa apagar uma entidade em uso. Ela pode ser desativada.
- Grupo continua sendo a tabela `categories`, e subgrupo, a tabela `classes`. Só os
  nomes na tela mudam.
- As regras de descrição (`mapped_descriptions`) continuam como estão.

## Código

| Parte | Mudança |
| --- | --- |
| `src/lib/` (arquivo novo) | Regra única de classificação, separada do banco para poder ser testada: acha a entidade, aplica o padrão dela e, se faltar grupo, usa a regra de descrição |
| `descriptions/actions.ts` | "Apply rules" usa essa regra e lê todas as transações em páginas. Isso resolve a pendência das 1.000 transações no `TODO.md` |
| `pluggy-actions.ts`, `import-actions.ts` | Classificam no fim. Um erro na classificação não desfaz a sincronização nem a importação |
| `transactions/actions.ts` | Salva a entidade, na edição de uma transação e em lote |

Ao gravar, o app confere de novo se o campo está vazio, para nunca trocar uma
escolha feita enquanto a classificação rodava.

## Telas

| Tela | Mudança |
| --- | --- |
| **Entidades** (nova, no menu) | Tabela com nome, textos, grupo, subgrupo, autonomia e número de transações. Criar, editar, desativar e excluir a que não está em uso |
| Tabela de transações (Busca e painel do Dashboard) | Coluna Entidade, que pode ser escondida |
| Editar transação e edição em lote | Campo Entidade. Escolher uma preenche o grupo e o subgrupo se estiverem vazios |
| Menu "⋮" da transação | "Criar entidade", já com a descrição preenchida |
| Busca | Filtro por entidade, inclusive "sem entidade". O total já aparece no resumo |
| Todas | "Category" passa a ser "Grupo", e "Class", "Subgrupo". Combinado com a tarefa de tradução, para as duas não mudarem o mesmo texto |

## Etapas

1. **Código e testes** neste pull request, com as skills e o `TODO.md`
   atualizados.
2. **Migração:** Nayme roda o arquivo no SQL Editor do Supabase, antes do merge.
3. **Merge:** Nayme libera. Nada muda nos dados ainda.
4. **Listas para conferir**, fora do repositório:
   - assinaturas digitais, com o grupo e o subgrupo de antes e de depois;
   - entidades sugeridas, com textos e padrão.
5. **Cópia de segurança** do grupo, do subgrupo e da autonomia de todas as
   transações, das regras de descrição e dos grupos e subgrupos, fora do
   repositório. Serve para desfazer.
6. **Mudança dos dados**, depois do sim de Nayme às listas, em uma única operação:
   renomeia "Suporte", cria o grupo Assinaturas e os subgrupos que faltam, move as
   assinaturas mantendo a autonomia de hoje, atualiza as regras, retira o subgrupo
   Assinaturas e grava as entidades.
7. **Primeira classificação** com "Apply rules".
8. **Conferência** com os critérios da spec, comparando os totais por mês com os
   da cópia.

## Complemento: IOF junto da compra

- **Situação:** aguarda a aprovação de Nayme, com a regra na [spec](spec.md)

| Parte | Mudança |
| --- | --- |
| `src/lib/` (arquivo novo) | Acha a compra de cada IOF, separado do banco para poder ser testado |
| `classify-pending.ts` | Depois da classificação de hoje, passa o IOF pendente por essa busca. Lê também as compras já classificadas do mesmo cartão nos dias próximos |
| Banco e telas | Nada muda |

Testes: IOF com e sem nome, valor com 1 centavo de diferença, ajuste a crédito,
duas compras possíveis, compra ainda sem grupo e cartão diferente.

## Testes

O projeto ainda não tem testes. Entra o `vitest`, com o comando `npm test`:

- grafias diferentes da mesma entidade;
- texto mais específico vence, como a assinatura de uma empresa que também vende
  outras coisas;
- ordem entre entidade com padrão, entidade sem padrão e regra de descrição;
- grupo, subgrupo e entidade já preenchidos não mudam;
- entidade desativada não é usada.

As telas são conferidas no navegador, em tamanho de computador e de celular.

## Riscos

| Risco | Como evitamos |
| --- | --- |
| Texto curto demais reconhecer a entidade errada | A lista mostra quantas transações cada texto pega antes de gravar |
| Um grupo mudar sem querer | Cópia de segurança e comparação dos totais por mês |
| Conflito com o orçamento pelo Todoist (spec 003) | Os grupos atuais mantêm o identificador. Só Assinaturas é novo |
