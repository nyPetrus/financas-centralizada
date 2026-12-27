# 007: Plano da página única de regras

Como a [spec](spec.md) será executada.

- **Situação:** revisado em 27/12/2026 contra a spec, o código e os dados; aguardando aprovação de Nayme

## Banco de dados

Uma migração (`0029`), que só acrescenta. O app atual continua funcionando depois
dela.

| Onde | O que entra |
| --- | --- |
| `rules` (nova) | Uma linha por regra: se está ativa, as condições de valor e de data e o que ela preenche |
| `rule_texts` (nova) | Os textos da condição de descrição, cada um com seu modo |
| `rule_targets` (nova) | As entidades, contas, grupos e subgrupos da condição |
| Quatro colunas em `transactions` | Uma para cada campo (entidade, grupo, subgrupo e autonomia): a regra que o preencheu, ou que ele veio da transação original |
| Gatilho em `transactions` | Apaga a indicação de um campo quando o valor dele muda sem ser por regra. No banco, vale para toda forma de editar, inclusive em lote |
| `entity_transaction_counts` (view) | Quantas transações cada entidade tem, e quantas estão sem grupo. Respeita o acesso de cada usuário |
| Funções para salvar regra, excluir entidades e juntar entidades | Cada uma faz tudo ou nada. A de juntar tem nome novo, porque o app no ar usa a atual até o merge |

- Cada usuário só vê as suas regras.
- O banco recusa duas regras ativas com as mesmas condições, e recusa excluir grupo,
  subgrupo ou conta usado em uma regra.
- Uma regra nunca fica sem condição, porque assim ela valeria para todas as transações.

As tabelas antigas (`mapped_descriptions`, `entity_patterns`, `entity_rules` e o grupo
padrão em `entities`) ficam como cópia, sem uso, até Nayme conferir. Uma segunda
migração (`0030`) as apaga depois. Até lá, um grupo ou subgrupo que só aparece nessa cópia
não pode ser excluído, só desativado.

## Código

| Parte | Mudança |
| --- | --- |
| `src/lib/rules.ts` (novo) | Diz se uma regra serve para uma transação e qual vence em cada campo. Fica separado do banco, para poder ser testado, e é usado pela classificação e pela prévia, que assim dão os mesmos números |
| `src/lib/convert-rules.ts` (novo, temporário) | Transforma os cadastros de hoje em regras. Sai do código junto com a migração `0030` |
| `classify-transactions.ts` e `entity-rules.ts` | Passam a usar as regras novas. Repetem até não haver mais o que preencher: primeiro a entidade, depois grupo, subgrupo e autonomia. Entidade inativa não preenche nem ativa a regra "Se a entidade é" |
| `classify-pending.ts` | Lê as regras e grava também qual delas preencheu cada campo. A leitura continua em páginas, por causa do limite de 1.000 linhas. Hoje só lê transações sem entidade ou sem grupo; se houver regra que dá só subgrupo ou só autonomia, lê também as que não têm esse campo |
| `match-original.ts` | Não muda. Só passa a marcar que o valor veio da original |
| `transactions/actions.ts` e os formulários | Escolher uma entidade, em uma transação ou em lote, preenche o grupo vazio pela regra "Se a entidade é", no lugar do grupo padrão |
| `src/app/rules/` (novo) | A página, a janela e as ações. `src/app/entities/` e `src/app/descriptions/` saem, e os endereços antigos levam para ela |

A sincronização e a importação já chamam a classificação no fim e não mudam.

A quantidade de transações por entidade passa a ser contada pelo banco, em vez de o app ler
todas as transações. O número na tela é o mesmo.

A prévia roda a mesma classificação duas vezes, com e sem a regra, e mostra a diferença. Assim
ela considera também as outras regras e os estornos.

**Um limite:** a entidade é decidida antes do grupo. Uma regra que dá a entidade a partir do
grupo só age se nenhuma outra tiver dado a entidade antes.

## Telas

| Tela | Mudança |
| --- | --- |
| **Menu** | Regras no lugar de Entidades e Descrições. No celular, fica em "Mais", como as duas hoje |
| **Regras**, aba Regras | Tabela com **Se** e **Então**, busca, filtro por campo, "Mostrar inativas" e "Aplicar regras". Editar, desativar e excluir no menu "⋮" |
| **Regras**, aba Entidades | A tabela de hoje sem textos, grupo, subgrupo e autonomia, com o filtro "Sem transações". Renomear, remover um nome herdado, juntar, desativar e excluir, com a janela que mostra quantas entidades e regras saem |
| Janela da regra | Botão "Adicionar condição", que oferece só os campos ainda não usados, os campos do "Então", com a opção de criar uma entidade nova, e a prévia |
| Editar transação | A regra que preencheu cada campo, com link para ela. "Criar regra" no menu "⋮" e "Salvar e criar regra" abrem a janela nova, e "Criar entidade" sai. "Criar regra" deixa de ser imediato: a janela abre preenchida, para conferir |
| Busca | O filtro por entidade, a edição em lote e "Aplicar regras" não mudam |

Uma regra comum, como "descrição contém x, então entidade z e grupo a", continua cabendo em
uma janela curta: ela abre só com a condição de descrição.

## Conversão

Conferida nos dados de 27/12/2026, só lendo, com todas as transações que têm entidade:

- **29 das 49 regras de Descrições não são copiadas**, porque o texto ou o grupo da entidade
  já dá o mesmo resultado. As outras 20 viram regras. Nenhuma transação deixaria de
  receber grupo.
- Não basta olhar se o texto se repete. Três regras repetem uma entidade, mas ainda decidem
  o grupo de compras feitas dentro de outra, e por isso ficam. Outras duas, mais gerais,
  passariam a vencer o grupo da entidade ifood club e a levariam para o grupo errado, e
  por isso saem. A conversão testa cada regra assim: só sai a que não faz falta.
- **O resultado só difere do de hoje nas compras de farmácia e de mercado pelo iFood.** Hoje, como a
  entidade ifood tem grupo padrão, uma compra nova dessas iria para Lazer. Com a ordem
  nova, vai para Saúde ou Alimentação, que é o que está nas transações antigas e o que a
  spec 005 pede. Nayme confirma na etapa 4.

A simulação da etapa 3 repete isso com o código de verdade, inclusive a entidade e a autonomia.

## Etapas

1. **Código e testes** em um pull request, com as skills atualizadas.
2. **Migração:** Nayme roda o arquivo `0029` no SQL Editor do Supabase. Nada muda no app.
3. **Simulação:** Claude converte os cadastros fora do banco e compara, em todas as
   transações, o resultado de hoje com o das regras novas. Nada é gravado.
4. **Lista para Nayme:** as compras pelo iFood descritas acima e qualquer outra diferença
   que a simulação mostrar. Ela não vai para o repositório, que é público.
5. **Conversão:** depois da resposta de Nayme, Claude guarda uma cópia dos cadastros fora do
   banco e do repositório e grava as regras. O app no ar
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
- autonomia que vem de outra regra, quando a que deu o grupo não a traz;
- a conversão de cada tipo de cadastro, sem as repetidas;
- os testes de estorno e IOF que já existem continuam passando.

O gatilho e as funções do banco são testados em um banco local, antes de Nayme rodar a
migração. As telas são conferidas no navegador, em tamanho de computador e de celular.

## Riscos

| Risco | Como evitamos |
| --- | --- |
| A conversão mudar alguma classificação | A simulação compara todas as transações antes de gravar, e a conversão não altera transação nenhuma |
| Uma regra ampla demais, como só "conta é y" | A prévia mostra quantas transações ela preencheria |
| Precisar voltar atrás | Os cadastros antigos ficam no banco até Nayme conferir. Voltar a versão anterior do app basta, mas o que for criado, mudado, juntado ou excluído na página nova precisaria ser refeito. A cópia da etapa 5 ajuda nisso |
| A janela ficar complicada | Abre só com a descrição, e as outras condições aparecem quando pedidas |
