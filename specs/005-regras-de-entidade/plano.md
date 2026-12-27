# 005: Plano das regras que geram a entidade

Como a [spec](spec.md) será executada.

- **Situação:** aguardando aprovação de Nayme

## Banco de dados

Uma migração (`0027`), que só acrescenta. O app atual continua funcionando depois
dela.

| Onde | O que entra |
| --- | --- |
| `entity_rules` (nova) | As regras: tipo ("o nome vem depois de" ou "não gerar entidade"), texto e modo. Cada usuário só vê as suas, e a mesma regra não se repete |
| `entities.is_generated` (nova coluna) | Diz se a entidade é automática. As de hoje ficam como não automáticas |
| `entities.source_name` (nova coluna) | O nome como veio do banco. Por ele, a entidade é encontrada mesmo depois de renomeada. Não se repete, para duas sincronizações ao mesmo tempo não criarem a mesma entidade duas vezes |

## Código

| Parte | Mudança |
| --- | --- |
| `src/lib/entity-rules.ts` (novo) | Separa e limpa o nome e decide quais entidades criar. Fica separado do banco, para poder ser testado, e é usado pela classificação e pela prévia, que assim mostram os mesmos nomes |
| `classify-transactions.ts` | Comparar textos e nomes de entidade sem diferenciar acentos. As regras de descrição continuam como estão, para não mudar os grupos |
| `match-iof.ts`, que passa a se chamar `match-original.ts` | Além do IOF de cartão, acha a original de estorno, devolução, crédito de compra e imposto em outras contas |
| `classify-pending.ts` | Lê as regras, cria as entidades novas e lê até 120 dias antes para achar as originais. As leituras são em páginas, por causa do limite de 1.000 linhas |
| `entities/actions.ts` | Criar, editar e excluir regras, e calcular a prévia. Editar uma entidade tira a marca de automática |

Em cada execução, a ordem é:

1. textos das entidades e regras de descrição, como hoje;
2. regras de nome, para o que ficou sem entidade e não é estorno nem imposto;
3. estornos, devoluções e impostos, que copiam da original já classificada.

A sincronização e a importação já chamam essa classificação no fim e não mudam.

## iFood

Não precisa de código novo, só de dados:

- a entidade ifood recebe os textos "começa com `ifd*`" e "começa com
  `crédito de "ifd*`". "Começa com" vence "contém", então ela ganha do texto da
  loja;
- a ifood club recebe "começa com `ifd*ifood club`", que é mais longo e vence o
  anterior;
- a entidade ifood perde o grupo padrão. Já existe uma regra de descrição que leva
  `ifd*` para Lazer/Delivery, e as de farmácia e de mercado são mais longas e a
  vencem. Entra uma regra igual para "ifood".

## Telas

| Tela | Mudança |
| --- | --- |
| **Entidades** | Botão **Regras**, que abre a página nova. Etiqueta "Automática" ao lado do nome e botão "Só automáticas" |
| **Regras de entidade** (nova, dentro de Entidades) | Tabela com tipo, modo e texto. Criar, editar e excluir, no mesmo padrão das outras listas |
| Janela da regra | Tipo, texto e a prévia: cada nome, quantas transações tem e o que acontece com ele, que é virar entidade, entrar em uma que já existe ou esperar a 2ª transação |

Todas funcionam no celular. As outras telas não mudam.

## Etapas

1. **Código e testes** neste pull request, com as skills atualizadas.
2. **Migração:** Nayme roda o arquivo no SQL Editor do Supabase, antes do merge.
3. **Merge:** Nayme libera. A partir daí, só estornos e impostos ainda sem
   classificação já seguem a original.
4. **Lista para conferir**, fora do repositório: estornos, devoluções e impostos
   antigos com a classificação de antes e a de depois, e as entidades de loja que
   seriam excluídas.
5. **Cópia de segurança** das entidades, dos textos, das regras de descrição e da
   classificação das transações, fora do repositório. Serve para desfazer.
6. **Mudança dos dados**, depois do sim de Nayme à lista, em uma única operação:
   iFood, estornos antigos e exclusão das entidades de loja vazias.
7. **Regras:** Claude cadastra as regras iniciais. Nayme confere a prévia no app e
   usa "Aplicar regras". Até lá, é melhor não sincronizar, porque a sincronização
   também aplica as regras.
8. **Conferência** com os critérios da spec, comparando os totais por mês e por
   grupo com os da cópia.

## Testes

- limpeza do nome: parcela, CPF e CNPJ, banco e agência, aspas e nome curto;
- mínimo de 2 transações, contando as antigas;
- mesmo nome com e sem acento, e vindo de Pix e de débito;
- ordem: texto da entidade, "não gerar entidade" e regra de nome;
- entidade renomeada, que ainda é encontrada, e desativada, que não volta;
- estorno com nome, sem nome, parcial, em dúvida e com data um dia antes;
- IOF fora do cartão e imposto sem original;
- iFood: loja cadastrada, assinatura e farmácia;
- os testes do IOF de cartão que já existem continuam passando.

As telas são conferidas no navegador, em tamanho de computador e de celular.

## Riscos

| Risco | Como evitamos |
| --- | --- |
| Uma regra criar muitas entidades erradas | A prévia antes de salvar, o mínimo de 2 transações e o botão "Só automáticas", para achar e corrigir |
| Estorno ligado à compra errada | Em dúvida, não copia nada |
| Um total mudar sem querer | Cópia de segurança e comparação dos totais por mês e por grupo |
