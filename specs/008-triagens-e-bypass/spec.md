# 008: Classificação em três triagens e bypass

- **Situação:** aprovada por Nayme em 28/12/2026, com o Claude acionado pela assinatura do Claude (tarefa do Claude Code)
- **Pedido por:** Nayme, em 28/12/2026
- **Substitui:** a primeira versão desta spec e partes da spec 007 (página de regras)

## Objetivo

Classificar os registros de dois jeitos:

- **Automático:** três triagens em sequência, depois da atualização das contas. Cada uma
  só recebe o que a anterior não classificou.
- **Bypass:** acionado por um botão, vale para todos os registros.

| | Quem executa | Quando | Alvo | O que faz |
| --- | --- | --- | --- | --- |
| 1ª triagem | App | Entraram registros novos | Sem classificação | Copia o último registro igual |
| 2ª triagem | App | Sobrou algo da 1ª | Sem classificação | Aplica as regras simples |
| 3ª triagem | Claude | Sobrou algo da 2ª | Novos sem classificação | Aplica o arquivo de regras |
| Bypass | Claude | Botão no app | Todos | Propõe mudanças pelo arquivo do bypass, e Nayme aprova |

"Sem classificação" quer dizer **sem grupo**. O que nenhuma triagem cobrir fica vazio, e
Nayme classifica à mão.

## Regras

### 1ª triagem: copiar o último igual

1. O registro novo recebe entidade, grupo, subgrupo e autonomia do último registro
   anterior **já classificado** com a mesma descrição e a mesma conta.
2. Maiúsculas, minúsculas e acentos não fazem diferença na descrição.
3. Estornos, devoluções e IOF não entram: continuam seguindo a compra original, como hoje.
4. Na atualização das contas e na importação, só os registros que acabaram de entrar copiam.
   Os antigos podem ter ficado sem grupo de propósito. O botão **Aplicar regras** copia para
   todos.

**Medido nos registros de 2026**, sem os estornos e o IOF: 1.521 de 2.396 (63%) tinham um
anterior igual. Copiar daria o mesmo grupo e subgrupo que o registro tem hoje em 1.487
deles (98%).

Os outros 34 são quase todos descrições genéricas, como "transferência recebida" e
transferências para a mesma pessoa por motivos diferentes. Nesses casos, a cópia preenche
errado sem avisar, e as regras da 2ª e da 3ª triagem não chegam a agir. O bypass serve
para corrigir.

### 2ª triagem: regras simples

1. Toda regra tem a mesma forma:

   > Se a **descrição** é X e a **conta** é Y,
   > então a **entidade** é Z, o **grupo** é A e o **subgrupo** é B.

2. A conta pode ficar em branco, e aí a regra vale para todas. A descrição é obrigatória,
   com "igual a", "começa com" ou "contém", e aceita mais de um texto.
3. A autonomia continua como resultado opcional.
4. Quando duas regras servem, vale a que tem conta. Depois, "igual a" vence "começa com",
   que vence "contém", e o texto mais longo vence o mais curto.
5. "O nome que vem depois do texto" e "Não gerar entidade" continuam, como opções do campo
   Entidade.
6. Saem as condições de entidade, valor, data, grupo e subgrupo.

### A página Regras

1. A janela mostra os campos da regra em uma tela só, sem "Adicionar condição".
2. A prévia vira uma linha: "Preenche 12 registros".
3. Fica um botão, **Salvar**, que guarda a regra e preenche os pendentes da prévia.
4. A lista tem uma busca, sem o filtro por campo.
5. As regras de hoje são convertidas sem Nayme digitar nada. São 289, e 126 delas só dizem
   "se a entidade é Z, então o grupo é A". Em 120 casos, esse grupo vai para dentro da
   regra de descrição da mesma entidade. As outras 6 viram regras de descrição com o nome
   da entidade. A lista fica com cerca de 170 regras.
6. Ao escolher uma entidade em um registro, o app sugere o grupo da regra dela, como hoje.

### 3ª triagem: o Claude e o arquivo de regras

1. O app aciona o Claude no fim da 2ª triagem, só se sobrar registro novo sem grupo.
2. O Claude aplica **só o que está escrito**. Sem regra que sirva, ou em caso de dúvida,
   ele não mexe.
3. Ele só preenche campos vazios.
4. O resultado aparece em alguns minutos, não na hora.

### Bypass

1. O botão **Aplicar bypass** fica na página Regras. O Claude compara o arquivo do bypass
   com **todos os registros** e monta uma lista de mudanças. **Nada é gravado ainda.**
2. A lista aparece no app em alguns minutos. Cada linha mostra o registro, a classificação
   atual, a nova e o título da regra. Nayme pode desmarcar linhas e então clica em
   **Aplicar**.
3. O bypass pode trocar o que Nayme preencheu à mão. Essas linhas vêm **destacadas e no
   topo** da lista.
4. O app só passou a guardar quem preencheu cada campo na spec 007. Nos registros mais
   antigos, ele não sabe se foi à mão, e a linha diz "origem desconhecida".
5. Só entram na lista os registros que uma regra do bypass descreve e que mudariam.
6. Se um registro mudou depois que a lista foi montada, ele não é trocado, e o app avisa.
7. O app guarda os valores anteriores, e um botão **Desfazer** volta a última aplicação.
8. O bypass não roda sozinho. Mas, como a 1ª triagem copia o último igual, os próximos
   registros iguais já seguem o resultado dele.

### Os dois arquivos

1. São textos em Markdown, em português: **Regras do Claude** (3ª triagem) e **Bypass**.
2. Ficam guardados no banco do app, e Nayme edita os dois na página Regras. Assim, o app e
   o Claude leem sempre a mesma versão, e nada vai para o GitHub, que é público.
3. Exemplo inventado de regra:

   > **Mercado durante a viagem**
   > Se a descrição contém "mercado", a conta é Cartão Viagem e a data é de julho de 2026,
   > então grupo Lazer e subgrupo Viagens.

4. Se um grupo ou subgrupo não existir no app, ou se duas regras derem resultados
   diferentes, o Claude não aplica e avisa.

### Quem classificou

Ao abrir um registro, o app mostra de onde veio cada campo: copiado de outro registro, a
regra da página, ou o título da regra do arquivo.

## Como o app aciona o Claude

| | Tarefa do Claude Code (recomendado) | API da Anthropic |
| --- | --- | --- |
| Custo | Usa o limite do plano que Nayme já paga | Cobrança à parte, por créditos pré-pagos |
| Tempo | Alguns minutos | Segundos |
| Situação | Recurso em fase de testes, pode mudar | Estável |
| Limite | 30 acionamentos por hora | Conforme os créditos |

Na opção recomendada, o app chama um endereço que inicia a tarefa. Nayme gera a chave desse
endereço uma única vez e a guarda na Vercel. O Claude não vê a chave.

Fontes: [acionar por API](https://platform.claude.com/docs/en/api/claude-code/routines-fire),
[tarefas agendadas](https://code.claude.com/docs/en/routines) e
[preços da API](https://platform.claude.com/docs/en/about-claude/pricing).

**A testar antes do código:** se a tarefa grava no banco sem parar para pedir autorização. A
documentação diz que ela pode usar conectores para gravar, mas que às vezes para e pergunta.
Se isso acontecer, a alternativa é a API.

## Efeito nos números

- A conversão das regras não muda nenhum registro.
- Os registros novos podem receber um grupo diferente do que receberiam hoje, porque a 1ª
  triagem vem antes das regras.
- O bypass muda os totais dos grupos dos registros que Nayme aprovar, inclusive em meses
  passados.

## Fora do escopo

- O Claude sugerir grupo para o que não tem regra.
- Rodar o bypass automaticamente.

## Critérios de pronto

- [ ] Um registro novo recebe a classificação do último igual, na mesma conta, e não a de
      outra conta.
- [ ] As triagens rodam em ordem, e cada uma só recebe o que sobrou da anterior.
- [ ] Sem registro novo, nenhuma triagem roda. Sem sobra da 2ª, o Claude não é acionado.
- [ ] Estornos e IOF continuam seguindo a compra original.
- [ ] Uma regra com conta vale só para aquela conta e vence a regra sem conta.
- [ ] Em uma simulação com todos os registros sem classificação, as regras convertidas dão
      o mesmo resultado das atuais. As diferenças, se houver, vão em uma lista para Nayme.
- [ ] Os totais por mês e por grupo são iguais antes e depois da conversão.
- [ ] O Claude preenche só o que o arquivo descreve e deixa o resto vazio.
- [ ] O bypass não grava nada antes de Nayme aprovar a lista. As linhas desmarcadas não
      mudam, e as trocas do que foi feito à mão vêm destacadas.
- [ ] Desfazer volta os registros da última aplicação ao que eram.
- [ ] Cada campo mostra de onde veio.
- [ ] A página funciona no computador e no celular.
- [ ] Há testes para as duas triagens do app, a conversão e o Desfazer.
- [ ] As skills estão atualizadas, e nenhum dado pessoal ou chave entrou no repositório.
