# 004: Entidade, grupo e classe nas transações

- **Situação:** aprovada em 27/12/2026; [plano](plano.md) aguardando aprovação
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
7. Quando uma empresa vende outras coisas além da assinatura, a assinatura é uma
   entidade própria. Se dois textos de reconhecimento servirem, vale o mais
   específico, pela mesma ordem das regras de hoje.
8. A entidade também pode ter uma autonomia padrão. Sem isso, uma assinatura na
   classe Compras seria Alta, como as outras compras, e não Baixa.
9. A descrição original do banco nunca é alterada.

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

O grupo diz **por que** o gasto aconteceu, não o que foi comprado. A exceção é
Assinaturas, que junta as assinaturas digitais para mostrar o total e permitir
um teto. Nela, a classe diz para que a assinatura serve.

| Grupo | Significado | Mudança |
| --- | --- | --- |
| Alimentação | Comida planejada do dia a dia | Nenhuma |
| Lazer | Prazer saudável, ligado a comida e convívio | Delivery continua aqui. As assinaturas saem |
| Pessoal | Compras de uso próprio e o que não couber nos outros grupos | É o "Suporte" com outro nome. As assinaturas saem |
| Assinaturas | Assinaturas digitais, de qualquer assunto | Novo |

Classes do grupo Assinaturas:

| Classe | O que entra |
| --- | --- |
| Streaming | Vídeo e música |
| Ferramentas | O que serve para trabalhar, estudar ou se organizar, como IA e programação |
| Compras | Clubes de vantagens de lojas |
| Delivery | Clubes de aplicativos de entrega |
| Mobilidade | Planos de aplicativos de transporte |
| Saúde | Aplicativos de treino e bem-estar |
| Outros | Os demais aplicativos |

A assinatura ligada a outro grupo usa uma classe com o nome desse grupo.

1. **Assinatura digital** é a cobrança que se repete, por mês ou por ano, para
   usar um site ou aplicativo. Internet, telefone, academia, seguro e condomínio
   não entram e ficam onde estão.
2. "Suporte" é **renomeado** para "Pessoal", em vez de apagado. As classes
   Compras e Outros e o orçamento ligados a ele continuam valendo.
3. As assinaturas digitais que estão em outros grupos passam para Assinaturas, e
   as regras de descrição delas também. Nayme confere a lista completa antes da
   mudança.
4. A classe Assinaturas deixa de existir nos outros grupos.
5. Trocar o grupo ou a classe de uma transação antiga não muda a autonomia que
   ela tem hoje.
6. Os outros grupos e classes não mudam.

### Telas

- Uma página nova, **Entidades**, para criar, editar e desativar entidades.
- A entidade aparece na tabela de transações, na edição de uma transação e na
  edição em lote.
- A busca filtra por entidade e mostra o total dela.
- Onde o app mostra "categoria", passa a mostrar "grupo".

## Efeito nos números

- Nenhum total geral muda: receitas, despesas e saldos ficam iguais.
- "Suporte" passa a se chamar "Pessoal", inclusive nos meses passados.
- O total de cada grupo que tem assinaturas digitais diminui, inclusive nos meses
  passados, e o mesmo valor aparece em Assinaturas.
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
- [ ] Fora as assinaturas digitais da lista conferida, nenhuma transação que já
      tinha grupo mudou de grupo ou classe.
- [ ] O grupo Assinaturas mostra o total das assinaturas digitais, dividido por
      classe.
- [ ] A assinatura de uma empresa que vende outras coisas vai para Assinaturas, e
      as outras compras nela não vão.
- [ ] A autonomia de cada transação antiga é igual antes e depois.
- [ ] "Suporte" não aparece mais em nenhuma tela.
- [ ] Há testes para o reconhecimento da entidade e para a ordem entre entidade
      e regra.
- [ ] As skills afetadas estão atualizadas, e nenhum dado pessoal entrou no
      repositório.
