# 004: Entidade, grupo e classe nas transações

- **Situação:** aguardando aprovação de Nayme
- **Pedido por:** Nayme, em 26/12/2026

## Objetivo

Deixar claro como classificar cada transação e diminuir o trabalho manual. Cada
transação responde a três perguntas separadas:

| Nível | Pergunta | Situação |
| --- | --- | --- |
| **Entidade** | Com quem foi: loja, empresa ou pessoa? | Novo |
| **Grupo** | Para qual parte da vida? | É a "categoria" de hoje |
| **Classe** | O que foi, exatamente? | Já existe |

O tipo (receita, despesa, transferência) e a autonomia (alta ou baixa)
continuam como estão.

## Situação atual

- O banco escreve o mesmo nome de vários jeitos ("loja x", "dl*lojax",
  "loja x 2/4"), e o app trata cada um como uma descrição diferente.
- As regras de descrição dão grupo e classe, mas não dizem com quem foi a
  transação. Não dá para somar tudo o que foi pago a uma mesma loja.
- O grupo "Suporte" não diz para que serve o gasto e mistura assuntos.

## Regras

### Entidade

1. Uma entidade tem um nome e um ou mais **textos de reconhecimento**, que são
   as formas como o banco a escreve. Eles funcionam como as regras de hoje:
   igual, começa com ou contém, sem diferenciar maiúsculas.
2. A entidade pode ter um grupo e uma classe **padrão**. O padrão é opcional:
   fica vazio para quem vende de tudo ou para pessoas com quem há motivos
   variados.
3. A entidade é opcional na transação. Sem entidade, a tela mostra a descrição,
   como hoje.
4. Em pedidos por aplicativo de entrega, a entidade é a loja, quando o nome dela
   aparece. Taxas e gorjetas são do próprio aplicativo.
5. Transferências entre contas de Nayme não têm entidade.
6. Estorno e IOF ficam com a entidade, o grupo e a classe da compra, quando a
   descrição diz qual foi a compra.
7. A descrição original do banco nunca é alterada.

### Assinaturas

Assinatura é uma forma de pagar, não um motivo de gasto. Por isso deixa de ser
classe e vira uma **marca** de sim ou não na transação.

1. O grupo e a classe dizem para que a assinatura serve. A de um aplicativo de
   entrega fica em Delivery, e a de vídeo, em Streaming.
2. A entidade guarda se é assinatura, e a transação recebe a marca dela. Nayme
   pode mudar a marca em uma transação, e essa escolha não é trocada depois.
3. Quando uma empresa vende outras coisas além da assinatura, a assinatura é uma
   entidade própria. Se dois textos de reconhecimento servirem, vale o mais
   específico, pela mesma ordem das regras de hoje.
4. A busca filtra por assinatura e mostra o total, somando todos os grupos.
5. É só essa marca. O app não ganha etiquetas livres.

### Classificação automática

1. Primeiro o app procura a entidade. Se ela tiver padrão, a transação recebe
   esse grupo e essa classe.
2. Se não houver entidade ou padrão, valem as regras de descrição de hoje. Elas
   continuam úteis para textos genéricos, como "posto" ou "drogaria".
3. Grupo e classe só são preenchidos em transações **sem grupo**. O que já foi
   classificado não muda.
4. A entidade só é preenchida em transações **sem entidade**. Uma escolha manual
   nunca é trocada, nem pela sincronização com o banco.
5. Mudar o padrão de uma entidade vale para as próximas transações, não para as
   antigas.

### Primeira carga

1. Claude prepara uma lista de entidades a partir das transações que se repetem,
   com os textos e o padrão sugeridos. Nomes que aparecem uma vez só ficam sem
   entidade.
2. Nayme revisa a lista antes de ela ser gravada. A lista tem dados pessoais e
   fica fora do repositório, que é público.

### Grupos

O grupo diz **por que** o gasto aconteceu, não o que foi comprado.

| Grupo | Significado | Mudança |
| --- | --- | --- |
| Alimentação | Comida planejada do dia a dia | Nenhuma |
| Lazer | Prazer saudável, ligado a comida e convívio | Delivery continua aqui. A classe Assinaturas sai, e o que está nela vai para Delivery |
| Pessoal | Compras, streaming e ferramentas de uso próprio | É o "Suporte" com outro nome. As classes Streaming e Ferramentas entram no lugar de Assinaturas |

Classes do grupo Pessoal:

| Classe | O que entra |
| --- | --- |
| Compras | Produtos comprados em lojas e sites |
| Streaming | Serviços de vídeo e música |
| Ferramentas | O que serve para trabalhar, estudar ou se organizar, como IA e programação, mesmo que seja pago por mês |
| Outros | O que não couber nas anteriores, como os demais aplicativos |

1. "Suporte" é **renomeado** para "Pessoal", em vez de apagado. As classes
   Compras e Outros, as regras e o orçamento ligados a ele continuam valendo.
2. O que está em "Suporte / Assinaturas" é dividido entre as classes de Pessoal,
   e as regras de descrição também. Nas transações antigas, a marca de
   assinatura é preenchida antes da troca.
3. A classe Assinaturas deixa de existir também nos outros grupos. O que estiver
   nela vai para a classe que diz para que serve. Nayme confere a lista completa
   antes da mudança.
4. Trocar a classe de uma transação antiga não muda a autonomia que ela tem
   hoje.
5. Os outros grupos e classes não mudam.

### Telas

- Uma página nova, **Entidades**, para criar, editar e desativar entidades.
- A entidade aparece na tabela de transações, na edição de uma transação e na
  edição em lote.
- A busca filtra por entidade e mostra o total dela.
- Onde o app mostra "categoria", passa a mostrar "grupo".

## Efeito nos números

- Nenhum total geral muda: receitas, despesas e saldos ficam iguais.
- "Suporte" passa a se chamar "Pessoal", com o mesmo total, inclusive nos meses
  passados. Dentro dele, o que está em Assinaturas vai para as
  outras classes.
- Em Lazer, o que está em Assinaturas passa para Delivery. O total não muda.
- Transações hoje sem grupo passam a aparecer no grupo que receberem.

## Fora do escopo

- Orçamento por classe ou por entidade.
- Entidades no Dashboard.
- Traduzir o resto do app, que tem tarefa própria.
- Criar uma classe para serviços e obras em Moradia. Depende de Nayme confirmar
  o que há em "Outros".

## Critérios de pronto

- [ ] Uma entidade com três grafias diferentes aparece com um nome só, e a busca
      por ela traz as três.
- [ ] Uma transação nova de entidade com padrão chega com grupo e classe.
- [ ] Uma transação nova de entidade sem padrão chega sem grupo, a menos que
      uma regra de descrição sirva.
- [ ] Entidade, grupo ou classe escolhidos à mão continuam iguais depois de
      sincronizar e de aplicar as regras.
- [ ] Os totais de receita, despesa e saldo por mês são iguais antes e depois.
- [ ] Fora "Suporte" e a classe Assinaturas, nenhuma transação que já tinha
      grupo mudou de grupo ou classe.
- [ ] A busca por assinaturas traz as de todos os grupos, com o total.
- [ ] A assinatura de uma empresa que vende outras coisas recebe a marca, e as
      outras compras nela não recebem.
- [ ] A autonomia de cada transação antiga é igual antes e depois.
- [ ] "Suporte" não aparece mais em nenhuma tela.
- [ ] Há testes para o reconhecimento da entidade e para a ordem entre entidade
      e regra.
- [ ] As skills afetadas estão atualizadas, e nenhum dado pessoal entrou no
      repositório.
