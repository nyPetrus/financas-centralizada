# 006: Plano para juntar entidades

Como a [spec](spec.md) será executada.

- **Situação:** aguardando aprovação de Nayme

## Banco de dados

Uma migração (`0028`), que só acrescenta. O app atual continua funcionando depois
dela, e nenhuma transação ou entidade muda.

| O que entra | Para quê |
| --- | --- |
| Tabela `entity_names` | Os nomes herdados: de quem é cada um, sem acento. Um nome é de uma entidade só, e cada usuário só vê os seus |
| Função `merge_entities` | Junta tudo em uma operação só no banco: ou tudo é feito, ou nada |

A função, nesta ordem: confere se todas as entidades marcadas ainda existem e são de
quem pediu; passa as transações, os textos e os nomes herdados para a que fica;
exclui as outras; e grava o nome, o padrão e os nomes novos. A que fica é a que tem mais
transações.

## Telas

| Tela | Mudança |
| --- | --- |
| **Entidades** | Opção **Juntar** no menu "⋮", com duas ou mais marcadas. A coluna Textos mostra também os nomes herdados |
| Janela **Juntar entidades** (nova) | Lista das marcadas com o número de transações, nome, padrão opcional, quantas transações estão sem grupo e o aviso de que não dá para desfazer |
| **Editar entidade** | Lista dos nomes herdados, com um botão para remover cada um |

As outras telas não mudam.

## Código

| Parte | Mudança |
| --- | --- |
| Reconhecimento do nome (`entity-rules.ts`) | Procura também nos nomes herdados. Se dois servirem, vale o nome atual, depois o que veio do banco e, por fim, o herdado |
| Junção (`merge-entities.ts`, novo) | Calcula o nome e o padrão sugeridos e a lista de nomes herdados, separado do banco para poder ser testado |
| Ações de Entidades | Juntar e remover nome herdado. Criar, renomear e juntar recusam um nome que outra entidade herdou |
| Skills | `transaction-description-rules` (entidades) e `table-page-conventions` (menu "⋮") |

## Testes

- nome atual, nome do banco e nomes já herdados passam para a que fica, sem repetir;
- uma transação nova com cada um desses nomes entra nela, e nenhuma entidade é criada;
- um nome removido volta a criar entidade própria;
- o padrão só vem preenchido quando é o mesmo em todas as que têm um;
- a função é testada em um Postgres local, com dados fictícios: soma das transações,
  grupos iguais antes e depois, falha no meio e entidade de outro usuário.

A janela é conferida no navegador, em tamanho de computador e de celular.

## Etapas

1. Código e testes no mesmo pull request.
2. A migração roda no Supabase, **antes** do merge.
3. Nayme libera o merge.
4. Nayme junta as primeiras entidades, e o resultado é comparado com uma cópia feita
   antes.

## Riscos

| Risco | Como evitamos |
| --- | --- |
| Juntar entidades erradas | A janela lista todas com o número de transações e avisa que não dá para desfazer. Remover um nome herdado corrige as próximas |
| Uma sincronização rodar durante a junção | A função trava as entidades até terminar. Se a sincronização falhar por isso, "Aplicar regras" completa depois |
| O merge sair antes da migração | O merge só é feito depois de conferir que a tabela existe no banco |
