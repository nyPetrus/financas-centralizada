# 003: Orçamento pelo Todoist

- **Situação:** aguardando aprovação de Nayme
- **Pedido por:** Nayme, em 26/12/2026

## Objetivo

Nayme lança pagamentos e recebimentos futuros uma vez só, no Todoist, e o app
calcula o orçamento de cada mês a partir deles. Hoje o orçamento é digitado
célula por célula no app e, por isso, não é usado.

## Situação atual

- O orçamento é um valor por categoria e por mês, digitado na página Budget.
- O Todoist já tem o projeto **Cashflow**, com as seções **Entrada**, **Saída**
  e **Transfer**. Quase todas as tarefas se repetem todo mês ou todo ano, mas
  quase nenhuma tem valor escrito.
- A diferença entre previsto e realizado está errada nas despesas: 500
  previstos e 600 gastos aparecem como +1.100, e não como −100.

## Regras

### O que o app lê

1. O app lê só o projeto Cashflow e nunca altera nada no Todoist.
2. A seção define o tipo: Entrada é receita e Saída é despesa. Transfer fica
   fora do orçamento, porque é dinheiro entre contas próprias. Isso inclui a
   fatura do cartão: as compras dela já contam uma a uma, nas suas categorias.
3. O app atualiza os valores quando Nayme clica em um botão na página de
   orçamento. A página mostra quando foi a última atualização.

### Valor

4. O valor fica no nome da tarefa, depois do nome da conta:
   `Internet, 120 reais`. Também valem `R$ 120` e `120,50 reais`.
5. Conta que varia, como a de luz, leva um valor estimado.
6. Gasto sem data certa, como mercado, também vira tarefa mensal com o total
   esperado: `Mercado, 800 reais`.

### Categoria

7. Nayme escolhe a categoria no app, uma vez por tarefa. O app guarda a escolha
   e a usa em todas as repetições, mesmo se o nome ou o valor mudar.
8. As etiquetas Mensal, Anual e Eventual não afetam o cálculo. O que vale é a
   repetição configurada na data da tarefa.

### Mês

9. Cada tarefa conta no mês do seu vencimento.
10. Tarefa que se repete conta em todos os meses seguintes em que vence, até a
    data final, se houver. O ano seguinte já aparece preenchido.
11. Concluir a tarefa não tira o valor do mês. Adiar a tarefa leva o valor para
    a nova data.
12. Mudar o valor ou apagar a tarefa afeta o mês atual e os próximos. Os meses
    encerrados ficam como estavam.
13. O cálculo começa em janeiro de 2027. Uma tarefa mensal que já existia conta
    desde janeiro, mesmo que a de janeiro tenha sido concluída antes da
    primeira leitura.

### Pendências

14. Tarefa sem valor, sem categoria, sem data, fora das seções ou com uma
    repetição que o app não entende não entra na conta. Ela aparece em uma lista
    de pendências, com o motivo. O app nunca adivinha nem ignora em silêncio.

### Página de orçamento

15. A tabela do ano passa a ser só de leitura. O Todoist é a única fonte, para
    não haver dois valores diferentes para o mesmo mês.
16. Clicar em um valor previsto mostra as tarefas que o formam.
17. A diferença é corrigida e tem o mesmo sentido em tudo: positiva é bom,
    negativa é ruim.
    - Despesa: previsto menos gasto. 500 previstos e 600 gastos dão −100.
    - Receita: recebido menos previsto. 500 previstos e 600 recebidos dão +100.
18. Receitas e despesas têm totais separados, e uma linha final mostra o saldo
    previsto e o realizado do mês.

## Fora do escopo

- Criar ou concluir tarefas do Todoist pelo app.
- Ligar cada tarefa à transação que a pagou.
- Atualização automática, sem clique.
- Apagar valores de orçamento digitados antes. Eles ficam no banco, sem uso.

## Relação com outros trabalhos

A classificação por entidade e categoria pode mudar as categorias. Renomear uma
categoria não afeta esta spec; juntar ou dividir exige escolher de novo a
categoria das tarefas afetadas. Por isso, o código daqui deve vir depois
daquela decisão. Esta spec e o plano podem ser aprovados antes.

## Critérios de pronto

- [ ] Uma tarefa mensal de 120 reais aparece como 120 em cada mês a partir de
      janeiro de 2027, na categoria escolhida.
- [ ] Uma tarefa anual aparece só no seu mês, e uma com data final para de
      contar depois dela.
- [ ] Concluir a tarefa e atualizar não muda o previsto do mês.
- [ ] Adiar a tarefa para o mês seguinte move o valor.
- [ ] Mudar o valor de uma tarefa não altera meses encerrados.
- [ ] Tarefas da seção Transfer não aparecem no orçamento.
- [ ] Toda tarefa que não entrou na conta está nas pendências, com o motivo.
- [ ] Nada muda no Todoist depois de uma atualização.
- [ ] 500 previstos e 600 gastos mostram −100, em vermelho.
- [ ] Há testes para a leitura do valor, as repetições e a diferença.
