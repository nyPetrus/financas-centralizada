# 006: Juntar entidades

- **Situação:** aprovada em 27/12/2026; [plano](plano.md) aprovado no mesmo dia; no ar desde 27/12/2026
- **Pedido por:** Nayme, em 27/12/2026
- **Continua:** [005, regras que geram a entidade](../005-regras-de-entidade/spec.md)

## Objetivo

Reunir várias entidades em uma só, pela tela. Serve para dois casos:

- **negócios do mesmo tipo**, em que o nome de cada um não importa, como vários
  cartórios que viram "cartório";
- **o mesmo negócio com nomes diferentes**, como "loja x" e "loja x ltda".

## Situação atual

As regras criam uma entidade para cada nome que o banco escreve. Para reunir duas,
é preciso trocar a entidade em cada transação, copiar os textos e excluir a
que sobrou. Mesmo assim, a regra cria a entidade excluída de novo na próxima
transação.

## Regras

### Como juntar

1. Em Entidades, Nayme marca duas ou mais e escolhe **Juntar** no menu "⋮". Com
   uma só marcada, a opção não aparece.
2. Uma janela mostra as entidades marcadas, com o número de transações de cada
   uma, e pede:
   - o **nome** da entidade que fica. Já vem com o da que tem mais transações, e
     dá para escolher outro da lista ou escrever um novo;
   - o **grupo, o subgrupo e a autonomia padrão**, que são opcionais. Só vêm
     preenchidos se todas as marcadas que têm padrão tiverem o mesmo.
3. Se o nome escrito já é de uma entidade que não foi marcada, ou foi herdado por
   ela, o app avisa e não junta.
4. O botão mostra o que vai acontecer, como "Juntar 3 entidades". A janela
   avisa que **não dá para desfazer**.

### O que muda

1. Todas as transações das entidades marcadas passam para a que fica.
2. As outras entidades deixam de existir.
3. A que fica está ativa e sem a marca "Automática", mesmo que alguma das marcadas
   estivesse inativa.
4. **Juntar não muda mais nada nas transações**: grupo, subgrupo, autonomia,
   descrição, valor e data ficam iguais.
5. Se a entidade que fica tem grupo padrão, a próxima sincronização, importação ou
   "Aplicar regras" preenche com ele as transações dela que estão **sem grupo**, novas e
   antigas. As que já têm grupo não mudam. É o que já acontece hoje ao editar uma
   entidade, e a janela avisa quantas estão sem grupo.
6. Ou tudo é feito, ou nada: se algo falhar no meio, as entidades ficam como
   estavam.

### Transações novas

1. A entidade que fica herda todos os textos das outras.
2. Ela também herda os **nomes** das outras: o que aparece na lista e o que veio do
   banco, que são diferentes quando Nayme renomeou a entidade. Uma transação nova com
   qualquer um deles entra nela, e a regra não cria a entidade antiga de novo.
3. Um nome que ainda não apareceu não é reconhecido só por ser do mesmo tipo. Para isso,
   Nayme acrescenta um texto à entidade, como `contém "cartorio"`, em Editar.
4. Em Entidades, a coluna Textos mostra também os nomes herdados. Em Editar, dá para
   **remover** um nome herdado. Assim, se um nome foi juntado por engano, as próximas
   transações dele voltam a ter entidade própria. As antigas são trocadas pela edição
   em lote da Busca.

## Fora desta spec

- Sugerir sozinho quais entidades juntar.
- Desfazer a junção ou separar uma entidade em várias.
- Ter dois níveis, com o tipo de negócio e, dentro dele, o nome de cada um. Depois de
  juntar, o nome continua na descrição, e a Busca o encontra.

## Critérios de pronto

- [x] Juntar três entidades deixa uma só, com a soma das transações das três.
- [x] Uma transação nova com o nome de qualquer uma das três entra na que ficou, e
      "Aplicar regras" não cria nenhuma delas de novo.
- [x] Uma transação nova com um texto de qualquer uma das três também entra nela.
- [x] Isso vale também para uma entidade que tinha sido renomeada.
- [x] Depois de remover um nome herdado, uma transação nova com ele não entra mais na
      entidade.
- [x] Juntar entidades que já foram juntadas antes mantém todos os nomes e textos.
- [x] O grupo, o subgrupo e a autonomia de todas as transações são iguais antes e
      depois de juntar, e os totais por mês e por grupo também.
- [x] A janela mostra quantas transações estão sem grupo quando há um grupo padrão.
- [x] Um nome que já é de outra entidade é recusado com um aviso.
- [x] Uma falha no meio não deixa nada pela metade.
- [x] A janela funciona no computador e no celular.
- [x] Há testes para os nomes e textos herdados.
- [x] As skills afetadas estão atualizadas, e nenhum dado pessoal entrou no
      repositório.
