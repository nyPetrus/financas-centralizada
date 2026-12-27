# 005: Regras que geram a entidade

- **Situação:** aprovada em 27/12/2026; [plano](plano.md) aguardando aprovação de Nayme
- **Pedido por:** Nayme, em 27/12/2026
- **Continua:** [004, entidade, grupo e subgrupo](../004-entidade-grupo-classe/spec.md)

## Objetivo

Preencher a entidade sem precisar cadastrar uma por uma, e classificar
estornos e devoluções como a transação original. Nayme cria regras que
dizem **em que parte da descrição está o nome**, e o app cria a entidade e a
liga às transações.

## Situação atual

- O app só reconhece entidades já cadastradas, pelos textos de cada uma. Uma loja
  ou pessoa nova fica sem entidade até alguém cadastrá-la.
- Muitas descrições já trazem o nome depois de um começo fixo:

| Descrição do banco | Nome |
| --- | --- |
| `transferência enviada\|fulano de tal` | fulano de tal |
| `compra no débito\|loja x` | loja x |

## Regras

### Tipos de regra

1. **O nome vem depois de**: tem um texto, como
   `compra no débito|`. Se a descrição começa com
   ele, o que vem em seguida é o nome da entidade.
2. **Não gerar entidade**: tem um texto e o modo igual, começa com ou contém.
   Serve para transferências entre contas de Nayme e para intermediários de
   pagamento, que não dizem com quem foi a compra.
3. Maiúsculas, minúsculas e acentos não fazem diferença ao comparar textos e nomes
   de entidade: "joão" e "joao" são a mesma entidade. Se duas regras de nome servirem,
   vale a de texto mais longo.

### iFood

1. Toda transação do iFood fica com a entidade **ifood**, seja qual for a loja. Vale
   para descrições com "ifood" ou com `ifd*`, que é como o banco abrevia o nome.
   Isso **substitui** a regra 4 de Entidade da spec 004, em que a entidade era a
   loja. O nome da loja continua na descrição, e a Busca o encontra.
2. A exceção é a descrição com "ifood club", que é a assinatura do aplicativo. Ela
   continua na entidade **ifood club**, no grupo Assinaturas, subgrupo Delivery.
3. O iFood vence o texto da loja: um pedido do iFood em uma loja já cadastrada é
   ifood, e uma compra feita direto nela é da loja.
4. O estorno de um pedido também é ifood.
5. A entidade ifood fica **sem grupo padrão**, e quem dá o grupo são as regras de
   descrição. Assim, um pedido de restaurante continua em Lazer, e o de farmácia,
   em Saúde.

### Lançamentos que seguem outro

Estorno, devolução, crédito de uma compra e imposto cobrado sobre uma transação,
como IOF e imposto de renda na fonte, recebem a **mesma classificação da
transação original**: entidade, grupo, subgrupo e autonomia. O IOF de cartão
de crédito já funciona assim desde a spec 004, com as regras de lá; esta spec inclui
os outros.

1. A original de um estorno ou devolução é procurada na mesma conta ou cartão, com
   sinal contrário, até 120 dias antes. Vale também o dia seguinte, porque o banco às vezes data o estorno
   um dia antes da compra.
2. **Com o nome** na descrição ("estorno de loja x", "crédito de loja x", "pix
   devolvido de fulano"): é a transação com esse nome e o mesmo valor. Se nenhuma
   tiver o mesmo valor, como em um estorno parcial, valem as que têm o nome.
3. **Sem o nome** ("estorno de compra"): é a compra com o mesmo valor.
4. **Imposto fora do cartão de crédito**, na mesma conta e no mesmo dia: o IOF de
   compra no exterior segue a compra em que ele é 3,5% do valor, ou 3,38%, que é a
   taxa das compras mais antigas, com 1 centavo de tolerância. O imposto sobre o
   resgate de um investimento segue o resgate com o mesmo nome.
5. Imposto que não vem de outra transação, como IPVA ou Simples Nacional, continua
   com a entidade e o grupo dele.
6. Se servirem transações com classificações diferentes, ou se nenhuma servir, o
   lançamento não recebe nada da original. Com o nome, ainda vale a classificação
   pelo texto, como a de qualquer transação. Sem o nome, ele fica para Nayme
   decidir.
7. A original é classificada primeiro. Se ela ainda não tem grupo, o lançamento
   espera a próxima vez.
8. Isso vence os textos das entidades e as regras de descrição, e um lançamento desses
   nunca cria entidade.
9. Só campos vazios são preenchidos. Se Nayme mudar a original depois, o estorno
   já classificado não muda junto, como no IOF.

### Limpeza do nome

1. Saem do nome: a parcela no fim ("2/4"), aspas, espaços sobrando, CPF ou CNPJ no
   começo ou no fim, e tudo o que vier depois de " - ", onde alguns bancos
   colocam documento, banco e agência.
2. O nome é salvo em minúsculas, como em toda entidade. Acentos e sinais, como em
   "pão de açúcar" e "disney+", ficam no nome.
3. Um nome com menos de 3 letras não gera entidade.
4. Alguns nomes chegam cortados pelo banco. A entidade nasce com o nome cortado, e
   Nayme pode corrigi-lo sem perder o reconhecimento.

### Ordem

Para cada transação **sem entidade**:

1. Valem primeiro os textos das entidades já cadastradas, como hoje.
2. Se nenhum servir e houver uma regra "Não gerar entidade" para a descrição, ela
   fica sem entidade.
3. Senão, a regra de nome separa o nome. Se já existe uma entidade com esse nome,
   ou que nasceu dele, a transação é ligada a ela. O mesmo nome vindo de um Pix e
   de uma compra no débito é uma entidade só.
4. Se não existe, o app cria a entidade quando o nome aparece em **pelo menos 2
   transações**, somando as antigas, e liga todas elas. Até lá, a transação fica
   sem entidade. É o critério da spec 004: nome que aparece uma vez só não vira
   entidade.
5. Entidade desativada não é preenchida nem criada de novo.

As regras nunca trocam uma entidade já preenchida.

### Entidade gerada

1. Nasce sem grupo, subgrupo e autonomia padrão. Quem dá o grupo continua sendo a
   regra de descrição, e Nayme pode definir um padrão depois.
2. Fica marcada como **automática** na página Entidades, para ser fácil de
   conferir. A marca sai quando Nayme edita a entidade.
3. Apagar ou mudar uma regra não apaga as entidades que ela já criou.
4. Uma entidade excluída pode ser criada de novo pela regra. Para impedir isso, é
   preciso desativá-la ou criar uma regra "Não gerar entidade".

### Quando roda

Nos mesmos momentos da classificação de hoje: no fim da sincronização e da
importação e em "Aplicar regras". Salvar uma regra, sozinho, não muda nenhuma
transação.

### Telas

- Na página **Entidades**, um lugar para ver, criar, editar e excluir as regras.
- Antes de salvar uma regra, o app mostra uma **prévia**: os nomes que ela
  encontra, quantas transações cada um tem e quais virariam entidade.
- Na página Entidades, um filtro para ver só as automáticas.

### Primeira carga

1. Claude cadastra regras para os formatos que já existem: transferência enviada e
   recebida, Pix enviado e recebido e compra no débito.
2. Claude sugere as regras "Não gerar entidade", inclusive para as contas de
   Nayme. Elas têm dados pessoais e ficam só no banco de dados.
3. Os pedidos antigos do iFood que hoje estão na entidade da loja passam para ifood.
   A troca é feita uma vez só, com cópia do que havia antes.
4. As entidades de loja que ficarem sem nenhuma transação são excluídas.
5. Os estornos, devoluções e impostos antigos que estão com classificação diferente da
   original são corrigidos uma vez, com cópia do que havia antes. Nayme confere a
   lista antes, porque isso muda números.
6. Nayme confere a prévia no app antes de aplicar as regras.

## Efeito nos números

- **Regras que geram entidade e iFood:** nenhum grupo, valor ou saldo muda. Só o
  total por entidade, na Busca: inclui mais transações, e o das lojas perde os
  pedidos do iFood, que vão para ifood.
- **Estornos, devoluções e impostos:** os antigos que estão em outro grupo, como Transfer,
  passam para o grupo da compra. O total desses grupos muda, inclusive em meses
  passados. Saldos das contas não mudam.

## Fora do escopo

- Compras em que a descrição é só o nome da loja, sem um começo fixo. O app não
  consegue separá-las de textos genéricos do banco, como "pagamento recebido".
  Continuam pelo "Criar entidade" no menu "⋮".
- Regras por valor, conta ou data.
- Juntar duas entidades em uma.
- Descobrir o nome completo de quem chega com o nome cortado.

## Critérios de pronto

- [ ] Com a regra `compra no débito|`, uma loja nova que aparece 2 vezes vira uma
      entidade ligada às duas transações.
- [ ] Toda transação do iFood, antiga ou nova, está em ifood, menos a assinatura,
      que está em ifood club.
- [ ] Um pedido novo de farmácia pelo iFood chega em Saúde, e o de restaurante, em
      Lazer.
- [ ] Um nome que aparece uma vez só continua sem entidade.
- [ ] O mesmo nome em um Pix e em uma compra no débito gera uma entidade só.
- [ ] O mesmo nome com e sem acento gera uma entidade só.
- [ ] Parcela, CPF ou CNPJ, banco e agência não aparecem no nome gerado.
- [ ] Transferências entre contas de Nayme não geram entidade.
- [ ] Depois de renomear uma entidade gerada, a transação seguinte ainda a
      encontra.
- [ ] Uma entidade desativada não volta.
- [ ] Fora os pedidos do iFood e os lançamentos da lista conferida, nenhuma transação que já tinha entidade mudou.
- [ ] Um estorno novo, com ou sem o nome da compra, chega com a entidade, o grupo, o
      subgrupo e a autonomia dela, e um em dúvida não copia nenhuma.
- [ ] Um IOF fora do cartão de crédito chega com a classificação da compra, e um
      imposto sem transação original não muda.
- [ ] Os totais por mês e por grupo só mudam pelos lançamentos da lista conferida.
- [ ] A prévia mostra os mesmos nomes que a aplicação cria.
- [ ] Há testes para a limpeza do nome, a ordem das regras, os estornos e o mínimo de 2
      transações.
- [ ] As skills afetadas estão atualizadas, e nenhum dado pessoal entrou no
      repositório.
