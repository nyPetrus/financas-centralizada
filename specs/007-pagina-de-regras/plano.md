# 007: Plano da página única de regras

Como a [spec](spec.md) será executada.

- **Situação:** aguardando aprovação de Nayme

## Banco de dados

Uma migração (`0029`), que só acrescenta. O app atual continua funcionando depois
dela.

| Onde | O que entra |
| --- | --- |
| `rules` (nova) | Uma linha por regra: se está ativa, as condições de valor e de data e o que ela preenche |
| `rule_texts` (nova) | Os textos da condição de descrição, cada um com seu modo |
| `rule_targets` (nova) | As entidades, contas, grupos e subgrupos da condição |
| `transactions.filled_by` (nova coluna) | Para cada campo, a regra que o preencheu, ou que ele veio da transação original |
| Funções `save_rule`, `delete_entities` e `merge_entities` (nova versão) | Salvar uma regra, excluir entidades com as regras delas e juntar entidades. Cada uma faz tudo ou nada |

- Cada usuário só vê as suas regras.
- O banco recusa duas regras ativas com as mesmas condições, e recusa excluir grupo,
  subgrupo ou conta usado em uma regra.
- Uma regra nunca fica sem condição, porque assim ela valeria para todas as transações.

As tabelas antigas (`mapped_descriptions`, `entity_patterns`, `entity_rules` e o grupo
padrão em `entities`) ficam como cópia, sem uso, até Nayme conferir. Uma segunda
migração (`0030`) as apaga depois.

## Código

| Parte | Mudança |
| --- | --- |
| `src/lib/rules.ts` (novo) | Diz se uma regra serve para uma transação e qual vence em cada campo. Fica separado do banco, para poder ser testado, e é usado pela classificação e pela prévia, que assim dão os mesmos números |
| `src/lib/convert-rules.ts` (novo, temporário) | Transforma os cadastros de hoje em regras. Sai do código junto com a migração `0030` |
| `classify-transactions.ts` e `entity-rules.ts` | Passam a usar as regras novas. Repetem até não haver mais o que preencher: primeiro a entidade, depois grupo, subgrupo e autonomia |
| `classify-pending.ts` | Lê as regras e grava também qual delas preencheu cada campo. A leitura continua em páginas, por causa do limite de 1.000 linhas |
| `match-original.ts` | Não muda. Só passa a marcar que o valor veio da original |
| `transactions/actions.ts` | Editar uma transação, sozinha ou em lote, apaga a indicação dos campos que mudaram. Escolher uma entidade usa a regra "Se a entidade é" |
| `src/app/rules/` (novo) | A página, a janela e as ações. `src/app/entities/` e `src/app/descriptions/` saem, e os endereços antigos levam para ela |

A sincronização e a importação já chamam a classificação no fim e não mudam.

A quantidade de transações por entidade passa a ser contada pelo banco, em uma view, em vez
de o app ler todas as transações. O número na tela é o mesmo.

## Telas

| Tela | Mudança |
| --- | --- |
| **Menu** | Regras no lugar de Entidades e Descrições. No celular, fica em "Mais", como as duas hoje |
| **Regras**, aba Regras | Tabela com **Se** e **Então**, busca, filtro por campo, "Mostrar inativas" e "Aplicar regras". Editar, desativar e excluir no menu "⋮" |
| **Regras**, aba Entidades | A tabela de hoje sem textos, grupo, subgrupo e autonomia, com o filtro "Sem transações". Renomear, juntar, desativar e excluir |
| Janela da regra | Botão "Adicionar condição", que oferece só os campos ainda não usados, os campos do "Então" e a prévia |
| Editar transação | A regra que preencheu cada campo, com link para ela. "Criar regra" no menu "⋮" abre a janela nova, e "Criar entidade" sai |
| Busca | O filtro por entidade e a edição em lote não mudam |

Uma regra comum, como "descrição contém x, então entidade z e grupo a", continua cabendo em
uma janela curta: ela abre só com a condição de descrição.

## Etapas

1. **Código e testes** em um pull request, com as skills atualizadas.
2. **Migração:** Nayme roda o arquivo `0029` no SQL Editor do Supabase. Nada muda no app.
3. **Simulação:** Claude converte os cadastros fora do banco e compara, em todas as
   transações, o resultado de hoje com o das regras novas. Nada é gravado.
4. **Lista para Nayme:** as regras de Descrições que discordam do grupo padrão da entidade e
   qualquer outra diferença. Ela não vai para o repositório, que é público.
5. **Conversão:** depois da resposta de Nayme, Claude grava as regras no banco. O app no ar
   ainda não as usa. Daí até o fim da etapa 6, é melhor não editar Entidades nem Descrições,
   porque a mudança não iria para as regras.
6. **Merge**, automático depois que os testes passam, e conferência de que os totais por
   mês e por grupo são iguais aos de antes.
7. **Conferência de Nayme** no app, com os critérios da spec.
8. **Limpeza:** com o sim de Nayme, outro pull request apaga o código temporário e os
   cadastros antigos (`0030`).

## Testes

- cada condição sozinha e várias combinadas, inclusive período só com início ou só com fim;
- a ordem entre regras, em cada critério de desempate;
- regra que depende do que outra preencheu;
- campo já preenchido, que nunca muda;
- regra desativada;
- nome que vem depois, "não gerar entidade", entidade renomeada, juntada e inativa;
- a indicação da regra, que some depois de uma troca à mão;
- a conversão de cada tipo de cadastro, sem as repetidas;
- os testes de estorno e IOF que já existem continuam passando.

As telas são conferidas no navegador, em tamanho de computador e de celular.

## Riscos

| Risco | Como evitamos |
| --- | --- |
| A conversão mudar alguma classificação | A simulação compara todas as transações antes de gravar, e a conversão não altera transação nenhuma |
| Uma regra ampla demais, como só "conta é y" | A prévia mostra quantas transações ela preencheria |
| Precisar voltar atrás | Os cadastros antigos ficam no banco até Nayme conferir. Voltar a versão anterior do app basta, menos para regras criadas depois |
| A janela ficar complicada | Abre só com a descrição, e as outras condições aparecem quando pedidas |
