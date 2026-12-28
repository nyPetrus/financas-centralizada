# 007: Página única de regras

- **Situação:** aprovada em 27/12/2026; [plano](plano.md) aprovado no mesmo dia; no ar em 27/12/2026 e conferida por Nayme em 28/12/2026
- **Pedido por:** Nayme, em 27/12/2026
- **Continua:** [004](../004-entidade-grupo-classe/spec.md), [005](../005-regras-de-entidade/spec.md) e
  [006](../006-juntar-entidades/spec.md)

## Objetivo

Ter **um lugar só** para dizer ao app como preencher as transações. Cada regra
tem a forma "**se** isto, **então** aquilo", com um campo ou vários combinados:

> **Se** a descrição contém "x" **e** a conta é y,
> **então** a entidade é z, o grupo é a e o subgrupo é b.

## Situação atual

Hoje três lugares mudam as transações, e por isso é difícil saber onde cadastrar:

| Lugar | O que faz |
| --- | --- |
| Entidades | Textos que levam à entidade, e grupo, subgrupo e autonomia padrão dela |
| Entidades, botão Regras | "O nome vem depois de" e "Não gerar entidade" |
| Descrições | Textos que levam ao grupo e ao subgrupo |

A maioria das regras de Descrições repete o mesmo texto e o mesmo grupo de uma
entidade já cadastrada. Nenhum dos três combina campos.

## Regras

### A página

1. O menu passa a ter **Regras** no lugar de Entidades e Descrições. Os endereços
   antigos levam para ela.
2. Ela tem duas abas:
   - **Regras**: a única que diz como preencher transações;
   - **Entidades**: só a lista de nomes, para renomear, juntar, desativar e excluir.
     Os textos e o grupo padrão saem daqui e viram regras.
     Mantém a coluna **Transações**, com a quantidade de cada entidade, que ordena a
     lista e abre as transações na Busca. O número é contado na hora, nunca gravado
     na entidade, para não ficar desatualizado.
     O filtro **Sem transações** mostra só as que têm 0, inclusive as inativas, para
     marcar todas e excluir de uma vez.
3. A aba Regras mostra cada regra em uma linha, com as colunas **Se** e **Então**.
   Tem uma busca e um filtro por campo, porque são centenas.

### A parte "Se"

Uma regra tem uma ou mais condições, e **todas** precisam valer:

| Campo | Como compara |
| --- | --- |
| Descrição | Igual a, começa com ou contém. Aceita vários textos, e basta um deles servir |
| Entidade | É uma das escolhidas |
| Conta | É uma das escolhidas |
| Valor | Igual a, maior que, menor que ou entre. Compara sem o sinal, e a regra pode valer só para entradas ou só para saídas |
| Data | Dentro de um período, com data inicial e final. Uma das duas pode ficar em branco: "a partir de" ou "até". Os dois dias das pontas contam |
| Grupo | É um dos escolhidos |
| Subgrupo | É um dos escolhidos |

1. Maiúsculas, minúsculas e acentos não fazem diferença nos textos.
2. Uma condição de entidade, grupo ou subgrupo vale também para o que outra regra
   acabou de preencher. Assim, uma regra pode dar a entidade e outra, a partir
   dela, o grupo.

### A parte "Então"

1. Uma regra preenche um ou mais destes campos: **entidade, grupo, subgrupo e
   autonomia**.
2. Descrição, conta, valor e data só aparecem no "Se". Eles vêm do banco, e trocá-los
   mudaria saldos e a identificação de repetidas.
3. Para a entidade, há três opções:
   - uma entidade da lista, ou uma nova, criada ali mesmo;
   - **o nome que vem depois do texto**, que é a regra que cria entidades (spec 005).
     Exige a condição "descrição começa com";
   - **não gerar entidade**, que impede a opção anterior (spec 005).
4. O subgrupo precisa pertencer ao grupo dado pela regra ou, se ela não der um, ao
   grupo que está no "Se".

### Campos já preenchidos

1. Uma regra **só preenche campos vazios**. O que já está preenchido, à mão ou por
   outra regra, não muda. É como funciona hoje.
2. Quando a regra dá grupo, o grupo, o subgrupo e a autonomia dela entram juntos, e só
   se o grupo estiver vazio. A autonomia já preenchida continua como está. Se a regra que
   deu o grupo não traz autonomia, vale a da próxima regra que serve, como a da entidade.
   É como funciona hoje.
3. Uma regra que dá só o subgrupo ou só a autonomia preenche esse campo, se vazio.

### Quando duas regras servem

O app decide **campo por campo**, nesta ordem:

1. Vale a regra com **mais condições**. "Descrição x e conta y" vence "descrição x".
2. Com o mesmo número, vale a condição mais específica: descrição, depois entidade,
   valor, subgrupo, grupo, data e, por último, conta.
3. Entre descrições, "igual a" vence "começa com", que vence "contém". Depois, vale
   o texto mais longo.
4. Se ainda empatar, vale a regra mais antiga.

Para a entidade, uma escolhida na lista vence "não gerar entidade", que vence "o nome
que vem depois", qualquer que seja o número de condições. É a ordem da spec 005.

**Uma coisa muda:** hoje o grupo padrão da entidade vence a regra de descrição. Passa a
ser o contrário, porque o texto diz mais que a entidade. A entidade ifood, por
exemplo, poderá ter um grupo, e "farmácia" na descrição ainda levará a Saúde.

O app não deixa ter duas regras ativas com as mesmas condições. O mesmo texto em períodos
diferentes pode: "descrição x até 2025" leva a um grupo e "descrição x a partir de 2026",
a outro.

### Criar uma regra

1. A janela é a mesma em todo lugar: na página, e em "Criar regra" no menu "⋮" de uma
   transação. "Criar entidade" sai desse menu, porque agora é uma regra.
2. A partir de uma transação, ela já vem com a descrição, a entidade, o grupo, o
   subgrupo e a autonomia dela. Nayme ajusta antes de salvar.
3. Uma **prévia** mostra quantas transações a regra encontra, quantas ela vai preencher
   e quantas ficam como estão, por já estarem preenchidas ou porque outra regra vence.
4. "Criar" só guarda a regra. "Criar e classificar pendentes" também a aplica. É como
   funciona hoje.

### Desligar uma regra

1. Uma regra pode ser **desativada** e reativada, no menu "⋮", uma ou várias de uma vez.
2. Desativada, ela não preenche nada nem conta no desempate. O que já preencheu fica
   como está.
3. As desativadas ficam ocultas na lista, com um botão para mostrá-las, como nas outras
   páginas.
4. Dá para desativar uma regra e criar outra com as mesmas condições, para testar. Para
   reativar a primeira, é preciso antes desativar a segunda.

### Qual regra preencheu a transação

1. Ao abrir uma transação para editar, o app mostra qual regra preencheu a entidade, o
   grupo, o subgrupo e a autonomia, que podem ter vindo de regras diferentes. Clicar na
   regra a abre para correção.
2. Se o valor veio de outra transação, como em um estorno, o app diz isso no lugar da
   regra.
3. Quando Nayme muda um campo, à mão ou em lote, a indicação daquele campo some.
4. O app mostra a regra como ela está agora. Se ela foi excluída, diz "regra excluída".
5. Só vale para o que for preenchido depois desta mudança. Nas outras, não aparece nada.
6. Corrigir a regra **não corrige** as transações que ela já preencheu, porque regras só
   preenchem campos vazios. Essas são trocadas na própria transação ou em lote, na
   Busca.

### O que continua igual

- Estornos, devoluções, créditos e impostos seguem a transação original, acima de
  qualquer regra (specs 004 e 005).
- As regras rodam no fim da sincronização e da importação e em "Aplicar regras".
- Escolher uma entidade em um formulário preenche o grupo vazio, agora pela regra
  "Se a entidade é".
- Uma entidade renomeada ou juntada continua sendo reconhecida pelos nomes antigos.
- Entidade inativa não é preenchida nem criada de novo.

### Entidades, grupos e contas usados em regras

1. Juntar entidades passa as regras de todas para a que fica. O grupo escolhido na
   janela vira a regra "Se a entidade é" dela, no lugar das anteriores. Se duas regras
   ficarem com as mesmas condições, a mais antiga continua ativa, a outra é desativada, e
   o app avisa.
2. Só dá para excluir entidade **sem transações**. Vale para uma ou várias de uma vez:
   - antes, uma janela mostra quantas entidades e quantas regras serão excluídas, e
     avisa que não dá para desfazer;
   - saem as regras que levam à entidade e as que têm só ela na condição. Se a regra
     aceita outras entidades, só a excluída sai da condição;
   - se uma das marcadas tiver transações, ela fica, e o app diz qual. As outras são
     excluídas;
   - se o nome aparecer em uma transação nova, a regra "o nome que vem depois" cria a
     entidade de novo. Para impedir, é preciso desativá-la em vez de excluir.
3. Grupo ou subgrupo usado em regra não pode ser excluído, só desativado.

### Mudança do que já existe

1. Tudo o que está cadastrado vira regra, sem Nayme precisar digitar nada:

| Hoje | Vira |
| --- | --- |
| Textos de uma entidade | Se a descrição é um desses textos, então a entidade |
| Grupo, subgrupo e autonomia padrão | Se a entidade é essa, então grupo, subgrupo e autonomia |
| Regra de Descrições | Se a descrição é o texto, então grupo e subgrupo |
| "O nome vem depois de" e "Não gerar entidade" | A mesma regra, com a opção correspondente |

2. Uma regra de Descrições que repete o que a entidade já faz não é copiada.
3. Poucas regras de Descrições dão um grupo diferente do padrão da entidade e hoje
   perdem para ele. Nayme recebe a lista e decide quais ficam. Sem resposta, vale o
   resultado de hoje.
4. **Nenhuma transação muda** com a troca.
5. Os cadastros antigos ficam guardados até Nayme conferir.

## Efeito nos números

Nenhum total muda com a troca. Depois dela, os totais só mudam quando uma regra
preenche o grupo de uma transação que estava sem.

## Fora do escopo

- Regra que troca campos já preenchidos. Para isso existe a edição em lote da Busca.
- Condição "ou" entre campos diferentes: são duas regras.
- Data que se repete, como "todo dia 5" ou "todo mês de dezembro".
- Ordenar as regras à mão.
- Regra que muda descrição, conta, valor ou data.

## Critérios de pronto

- [x] O menu tem Regras no lugar de Entidades e Descrições, e os endereços antigos
      levam para ela.
- [x] Dá para criar uma regra com cada um dos sete campos e com vários combinados.
- [x] Uma regra com período vale só para as transações dentro dele, contando o primeiro e
      o último dia, e funciona só com a data inicial ou só com a final.
- [x] A regra "descrição x e conta y" preenche entidade, grupo e subgrupo nas
      transações dessa conta e não mexe nas de outra.
- [x] Uma regra dá a entidade e outra, a partir dela, o grupo, na mesma aplicação.
- [x] Quando duas regras servem, vale a ordem desta spec.
- [x] Nenhuma regra muda um campo já preenchido.
- [x] Uma regra desativada não preenche nada, e volta a preencher quando reativada.
- [x] Uma transação preenchida depois da mudança mostra a regra de cada campo, e o
      clique abre a regra. Depois de uma troca à mão, a indicação daquele campo some.
- [x] A prévia mostra os mesmos números que a aplicação faz.
- [x] Com todas as transações sem classificação, em uma simulação, as regras
      convertidas dão o mesmo resultado que os cadastros de hoje. As diferenças, se
      houver, estão na lista que Nayme conferiu.
- [x] Os totais por mês e por grupo são iguais antes e depois da troca.
- [x] Criar entidades pelo nome, juntar, renomear e desativar continuam funcionando.
- [x] A aba Entidades mostra a quantidade de transações de cada uma, igual à da Busca,
      e dá para ordenar por ela. Clicar no número mostra essas transações.
- [x] O filtro "Sem transações" mostra só as entidades com 0, e dá para excluir várias de
      uma vez, com as regras delas, depois de confirmar. Nenhuma transação muda.
- [x] Estornos e impostos continuam seguindo a original.
- [x] A página e a janela funcionam no computador e no celular.
- [x] Há testes para as condições, a ordem entre regras e a conversão.
- [x] As skills afetadas estão atualizadas, e nenhum dado pessoal entrou no
      repositório.
