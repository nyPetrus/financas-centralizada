# 004: Entidade, grupo e subgrupo nas transações

- **Situação:** concluída em 28/12/2026. Aprovada em 27/12/2026; [plano](plano.md)
  aprovado em 27/12/2026; no ar desde 27/12/2026. [Complemento do IOF](#complemento-iof-junto-da-compra) aprovado em
  27/12/2026
- **Pedido por:** Nayme, em 26/12/2026

## Objetivo

Deixar claro como classificar cada transação e diminuir o trabalho manual. Cada
transação responde a três perguntas separadas:

| Nível | Pergunta | Situação |
| --- | --- | --- |
| **Entidade** | Com quem foi: loja, empresa ou pessoa? | Novo |
| **Grupo** | Para qual parte da vida? | É a "categoria" de hoje |
| **Subgrupo** | O que foi, exatamente? | É a "classe" de hoje |

O tipo (receita, despesa, transferência) e a autonomia (alta ou baixa)
continuam como estão.

## Situação atual

- O banco escreve o mesmo nome de vários jeitos ("loja x", "dl*lojax",
  "loja x 2/4"), e o app trata cada um como uma descrição diferente.
- As regras de descrição dão grupo e subgrupo, mas não dizem com quem foi a
  transação. Não dá para somar tudo o que foi pago a uma mesma loja.
- O grupo "Suporte" não diz para que serve o gasto e mistura assuntos.

## Regras

### Entidade

1. Uma entidade tem um nome e um ou mais **textos de reconhecimento**, que são
   as formas como o banco a escreve. Eles funcionam como as regras de hoje:
   igual, começa com ou contém, sem diferenciar maiúsculas.
2. A entidade pode ter um grupo e um subgrupo **padrão**. O padrão é opcional:
   fica vazio para quem vende de tudo ou para pessoas com quem há motivos
   variados.
3. A entidade é opcional na transação. Sem entidade, a tela mostra a descrição,
   como hoje.
4. Em pedidos por aplicativo de entrega, a entidade é a loja, quando o nome dela
   aparece. Taxas e gorjetas são do próprio aplicativo.
5. Transferências entre contas de Nayme não têm entidade.
6. Estorno e IOF ficam com a entidade, o grupo e o subgrupo da compra, quando a
   descrição diz qual foi a compra.
7. Quando uma empresa vende outras coisas além da assinatura, a assinatura é uma
   entidade própria. Se dois textos de reconhecimento servirem, vale o mais
   específico, pela mesma ordem das regras de hoje.
8. A entidade também pode ter uma autonomia padrão. Sem isso, uma assinatura no
   subgrupo Compras seria Alta, como as outras compras, e não Baixa.
9. A descrição original do banco nunca é alterada.
10. O nome da entidade fica sempre em letras minúsculas.

### Classificação automática

1. Primeiro o app procura a entidade. Se ela tiver padrão, a transação recebe
   esse grupo e esse subgrupo.
2. Se não houver entidade ou padrão, valem as regras de descrição de hoje. Elas
   continuam úteis para textos genéricos, como "posto" ou "drogaria".
3. Grupo e subgrupo só são preenchidos em transações **sem grupo**. O que já foi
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

O grupo diz **por que** o gasto aconteceu, não o que foi comprado. A exceção é
Assinaturas, que junta as assinaturas digitais para mostrar o total e permitir
um teto. Nela, o subgrupo diz para que a assinatura serve.

| Grupo | Significado | Mudança |
| --- | --- | --- |
| Alimentação | Comida planejada do dia a dia | Nenhuma |
| Lazer | Prazer saudável, ligado a comida e convívio | Delivery continua aqui. As assinaturas saem |
| Pessoal | Compras de uso próprio e o que não couber nos outros grupos | É o "Suporte" com outro nome. As assinaturas saem |
| Assinaturas | Assinaturas digitais, de qualquer assunto | Novo |

Subgrupos do grupo Assinaturas:

| Subgrupo | O que entra |
| --- | --- |
| Streaming | Vídeo e música |
| Ferramentas | O que serve para trabalhar, estudar ou se organizar, como IA e programação |
| Compras | Clubes de vantagens de lojas |
| Delivery | Clubes de aplicativos de entrega |
| Mobilidade | Planos de aplicativos de transporte |
| Saúde | Aplicativos de treino e bem-estar |
| Outros | Os demais aplicativos |

A assinatura ligada a outro grupo usa um subgrupo com o nome desse grupo.

1. **Assinatura digital** é a cobrança que se repete, por mês ou por ano, para
   usar um site ou aplicativo. Internet, telefone, academia, seguro e condomínio
   não entram e ficam onde estão.
2. "Suporte" é **renomeado** para "Pessoal", em vez de apagado. Os subgrupos
   Compras e Outros e o orçamento ligados a ele continuam valendo.
3. As assinaturas digitais que estão em outros grupos passam para Assinaturas, e
   as regras de descrição delas também. Nayme confere a lista completa antes da
   mudança.
4. O subgrupo Assinaturas deixa de existir nos outros grupos.
5. Trocar o grupo ou o subgrupo de uma transação antiga não muda a autonomia que
   ela tem hoje.
6. Os outros grupos e subgrupos não mudam.

### Telas

- Uma página nova, **Entidades**, para criar, editar e desativar entidades.
- A entidade aparece na tabela de transações, na edição de uma transação e na
  edição em lote.
- A busca filtra por entidade e mostra o total dela.
- Onde o app mostra "categoria", passa a mostrar "grupo".

### Complemento: IOF junto da compra

A regra 6 de Entidade só vale quando a descrição diz qual foi a compra. O banco
também manda IOF sem o nome dela, como "iof de compra internacional". Nayme pediu
que o IOF e o crédito que o anula fiquem **sempre** com a classificação da compra.

1. Vale para cartão de crédito, em três tipos de lançamento:
   - IOF **com o nome** da compra ("iof de loja x", "iof de volta de loja x");
   - IOF **sem o nome** ("iof de compra internacional", "iof gerado por compra em
     moeda estrangeira");
   - "ajuste a crédito" com o mesmo valor e a mesma data de um IOF sem nome.
2. A compra é procurada **no mesmo cartão**:
   - com o nome: a compra com esse nome, até 3 dias antes;
   - sem o nome: a compra do mesmo dia ou do dia anterior em que o IOF é 3,5% do
     valor, com diferença de até 1 centavo;
   - o ajuste a crédito segue a compra do IOF que ele anula.
3. O lançamento recebe a entidade, o grupo, o subgrupo e a autonomia da compra.
   A compra é classificada primeiro.
4. Se nenhuma compra servir, ou se servirem compras com classificações
   diferentes, o lançamento **fica sem grupo** para Nayme decidir.
5. Se a compra ainda não tem grupo, o IOF espera. Quando ela receber um, o IOF o
   recebe na próxima sincronização ou em "Aplicar regras".
6. Só campos vazios são preenchidos, como no resto da classificação. Se Nayme
   mudar o grupo de uma compra já classificada, o IOF antigo não muda junto.
7. Se o governo mudar a taxa de 3,5%, ela é trocada em um único lugar do código.
   Até lá, o IOF sem nome fica sem grupo, em vez de ser ligado à compra errada.

## Efeito nos números

- Nenhum total geral muda: receitas, despesas e saldos ficam iguais.
- "Suporte" passa a se chamar "Pessoal", inclusive nos meses passados.
- O total de cada grupo que tem assinaturas digitais diminui, inclusive nos meses
  passados, e o mesmo valor aparece em Assinaturas.
- Transações hoje sem grupo passam a aparecer no grupo que receberem.

## Fora do escopo

- Orçamento por subgrupo ou por entidade.
- Entidades no Dashboard.
- Traduzir o resto do app, que tem tarefa própria.
- Criar um subgrupo para serviços e obras em Moradia. Depende de Nayme confirmar
  o que há em "Outros".

## Critérios de pronto

- [x] Uma entidade com três grafias diferentes aparece com um nome só, e a busca
      por ela traz as três.
- [x] Uma transação nova de entidade com padrão chega com grupo e subgrupo.
- [x] Uma transação nova de entidade sem padrão chega sem grupo, a menos que
      uma regra de descrição sirva.
- [x] Entidade, grupo ou subgrupo escolhidos à mão continuam iguais depois de
      sincronizar e de aplicar as regras.
- [x] Os totais de receita, despesa e saldo por mês são iguais antes e depois,
      menos o que vem de transações que não tinham grupo e do IOF que estava em
      Transfer.
- [x] Fora as assinaturas digitais da lista conferida, nenhuma transação que já
      tinha grupo mudou de grupo ou subgrupo.
- [x] O grupo Assinaturas mostra o total das assinaturas digitais, dividido por
      subgrupo.
- [x] A assinatura de uma empresa que vende outras coisas vai para Assinaturas, e
      as outras compras nela não vão.
- [x] A autonomia de cada transação antiga é igual antes e depois.
- [x] "Suporte" não aparece mais em nenhuma tela.
- [x] Um IOF sem nome e o crédito que o anula chegam com a classificação da
      compra, e um IOF em dúvida fica sem grupo.
- [x] Há testes para o reconhecimento da entidade e para a ordem entre entidade
      e regra.
- [x] As skills afetadas estão atualizadas, e nenhum dado pessoal entrou no
      repositório.
