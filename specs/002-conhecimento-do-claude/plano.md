# 002: Plano para organizar o conhecimento do Claude

Como a [spec](spec.md) será executada. **Situação:** aprovado por Nayme em
26/12/2026.

## Como fica

De 10 skills para 14, todas menores. Hoje, assuntos diferentes dividem o mesmo
arquivo; separados, cada tarefa carrega só o seu.

| Skill | Hoje | Limite | O que muda |
| --- | --- | --- | --- |
| `table-page-conventions` | 37 KB | 10 KB | Fica só o que vale para toda lista. A árvore da página Groups vai para `groups.md`, na mesma pasta |
| `symbol-display` | nova | 4 KB | Regra dos símbolos (categoria, tipo, autonomia, conta), hoje dentro de `table-page-conventions` |
| `dashboard-monthly-table` | 26 KB | 10 KB | Sai a história; ficam as regras |
| `dashboard-conventions` | 9 KB | 4 KB | Sai a história dos gráficos e cartões removidos |
| `search-page-conventions` | 21 KB | 10 KB | Sai a história; o formato dos filtros na URL vai para `filters.md`, na mesma pasta |
| `transactions-column-formatting` | 6 KB | 4 KB | Encurtada |
| `accounts-page` | 7 KB | 5 KB | Era `accounts-column-formatting`; recebe o menu "+" de contas |
| `amount-color-conventions` | 3 KB | 2 KB | Encurtada |
| `button-hover-names` | 2 KB | 2 KB | Quase igual |
| `transaction-description-rules` | 7 KB | 4 KB | Encurtada |
| `google-drive-conventions` | 11 KB | 5 KB | Só o Drive, que está guardado e fora da tela |
| `statement-import` | nova | 5 KB | Importação de CSV, em uso, hoje dentro da skill do Drive |
| `pluggy-sync` | nova | 6 KB | Escrita a partir de `pluggy-actions.ts` |
| `budget-conventions` | nova | 4 KB | Escrita a partir de `src/app/budget/` |

A mudança no Dashboard usada como medida na spec passa a carregar
`table-page-conventions`, `symbol-display`, `dashboard-monthly-table`,
`dashboard-conventions`, `transactions-column-formatting` e
`amount-color-conventions`: no máximo 34 KB, contra 80 KB hoje.

## Outros arquivos

| Arquivo | Mudança |
| --- | --- |
| `CLAUDE.md` | Índice das 14 skills, pasta `specs/` e forma de trabalho, regra sobre chaves e senhas, e regra de atualizar a skill no mesmo pull request |
| `README.md` | Reescrito: o que é o app, páginas, serviços e como rodar |
| `HANDOFF-google-drive.md` | Removido (continua no histórico do Git) |
| `VIBE-CODING-CHECKLIST.md` | Ficam só as pendências técnicas |
| `AGENTS.md`, `PITFALLS.md`, `TODO.md` | Não mudam |
| Comentários no código que citam skills | Corrigidos só se o nome citado mudar ou o texto estiver errado |
| Memória do projeto | Passa a apontar para os lugares novos |

## Destino de cada regra

- **Mantida:** fica como está, com pouca ou nenhuma mudança de texto.
- **Encurtada:** a regra fica; saem a história e a repetição.
- **Movida:** vai para o lugar indicado, encurtada.
- **Retirada:** não vale mais, ou repete outra.

### `table-page-conventions`

| Regra | Destino |
| --- | --- |
| Estrutura de página de lista (servidor busca, tabela no cliente) | Encurtada; corrige `classes-table.tsx`, que não existe mais |
| Groups: categorias e classes em uma árvore | Movida para `groups.md` |
| Marcação da tabela, sem largura fixa | Encurtada |
| `truncate` sempre com `max-w-*` | Encurtada; o motivo fica, porque evita o erro |
| Larguras máximas de cada página | Mantida |
| Seleção de linhas; caixa sempre visível no toque | Encurtada |
| Menu "⋮" com todas as ações da seleção | Encurtada |
| Transações e contas não podem ser excluídas, só desativadas | Mantida |
| Barra: grupos da esquerda e da direita; "+" visível com lista vazia | Encurtada |
| "Apply rules" e "Create rule" são ações diferentes | Mantida |
| Botão Sync de contas fora do "⋮" | Movida para `accounts-page` |
| Mostrar, ocultar e reordenar colunas; padrão no celular | Encurtada |
| Tamanhos para toque ficam em `ui/` | Encurtada |
| Título da página oculto no celular | Encurtada |
| Ícones no cabeçalho das colunas | Encurtada |
| Cabeçalhos centralizados | Encurtada |
| Ordenação pela URL; `onSort` só no Dashboard | Encurtada |
| Botões "+" só com ícone | Encurtada; aponta para `button-hover-names` |
| Menu "+" de contas | Movida para `accounts-page` |
| Janelas de adicionar e editar; onde o erro aparece | Encurtada |
| Categoria tem ícone, não cor | Movida para `symbol-display` |
| Símbolo fora da tabela de origem, com exceção de seletores e Budget | Movida para `symbol-display` |
| Categoria e classe como coluna: só ícone, centralizado | Movida para `symbol-display`; retirado o trecho que diz que a conta não tem ícone |
| Ações em lote, `revalidatePath` e `updated_at` | Encurtada; corrige "Last sync" para "Last update" |

### `dashboard-monthly-table`

| Regra | Destino |
| --- | --- |
| "Tabela dinâmica" é esta, e não a de transações | Mantida |
| Quatro níveis configuráveis | Encurtada |
| Ordem e conteúdo de cada nível; "Uncategorized" | Encurtada |
| O total do pai pode ser maior que a soma dos filhos | Mantida |
| Transferências somam com sinal | Mantida |
| Rodapé soma todas as transações, não as linhas | Encurtada |
| Sem casas decimais; zero aparece vazio | Encurtada |
| Linhas só com símbolo; tamanho do símbolo de tipo | Encurtada |
| Nomes dos meses em lista fixa, sem `Intl` | Encurtada |
| Cor herdada do tipo | Encurtada |
| Menu de meses; a coluna do ano soma sempre os 12 meses | Encurtada |
| Celular mostra um mês por vez | Encurtada |
| Expandir e recolher tudo; começa recolhida | Encurtada |
| Clique no nome só expande; clique no valor filtra | Encurtada |
| Sem cursor de mão nem seleção de texto | Mantida, em uma frase |
| Colunas se ajustam ao conteúdo | Encurtada |
| Cabeçalho, rodapé e colunas congelados | Encurtada |
| Seleção que filtra a tabela de transações | Encurtada |
| Por que não há cartões de resumo | Retirada; repete `dashboard-conventions` |

### `dashboard-conventions`

| Regra | Destino |
| --- | --- |
| Estrutura da página e navegação por ano | Encurtada |
| Largura da página | Encurtada |
| Sem gráficos e sem cartões; não recriar sem pedido | Encurtada, em uma frase |
| Filtro por clique; nada aparece sem seleção | Encurtada |
| Painel inferior no celular | Encurtada |
| Tabela compartilhada com Search e suas diferenças | Encurtada |
| Sem `R$` | Movida para `transactions-column-formatting` |
| Texto menor nas linhas | Encurtada |

### `search-page-conventions`

| Regra | Destino |
| --- | --- |
| Sem filtro, não há consulta | Mantida |
| Barra de filtros em uma linha, com etiquetas e editores | Encurtada |
| Cada mudança aplica na hora | Encurtada |
| Estado na URL | Encurtada |
| Formato de cada filtro na URL | Movida para `filters.md` |
| Autonomia é filtrada depois da consulta | Movida para `filters.md` |
| Consulta em páginas de 1000 linhas | Encurtada; aponta para `PITFALLS.md` |
| Resumo com contagem e total | Encurtada |
| Tabela compartilhada | Encurtada |
| Cartões no celular; tocar abre a edição | Encurtada |
| Editores em painel inferior no celular | Encurtada |
| Edição em lote; "No change" é diferente de limpar | Encurtada |
| Páginas atualizadas após cada ação | Encurtada; sai `deleteTransactions`, que não existe |
| `/transactions` leva a Search | Encurtada |
| Abre no mês atual; `cleared=1` mantém vazio | Encurtada |
| Posição no menu | Retirada; o item vizinho citado não existe mais |

### `transactions-column-formatting`

| Regra | Destino |
| --- | --- |
| Saldo no fim do dia | Formato fica; o cálculo é movido para `pluggy-sync` |
| Valor sem `R$`, com duas casas | Encurtada; passa a ser o único lugar da regra |
| Data com ano em Search e sem ano no Dashboard | Encurtada |
| Conta com ícone e nome | Encurtada |
| Classe só com ícone | Retirada; repete `symbol-display` |
| Largura máxima de descrição e conta | Encurtada |
| Cabeçalhos só com ícone | Encurtada |

### `accounts-column-formatting` (vira `accounts-page`)

| Regra | Destino |
| --- | --- |
| Saldo sem `R$` | Encurtada; aponta para `transactions-column-formatting` |
| Significado de "Last update" por tipo de conta | Encurtada |
| Formato de "Last update" | Encurtada |
| Uma linha por conta, sem rolagem horizontal | Encurtada |
| Ícone do tipo antes do nome; ícone da origem antes da data | Encurtada |
| Nome é de Nayme; a sincronização não o altera | Mantida; também citada em `pluggy-sync` |
| Botão "Connect bank" na barra | Retirada; o botão não existe |
| Cartões no celular | Encurtada |

### `amount-color-conventions`, `button-hover-names` e `transaction-description-rules`

| Regra | Destino |
| --- | --- |
| Só valores positivos têm cor nas transações | Encurtada |
| Despesa vermelha no Dashboard é exceção | Encurtada |
| Cores de `chart-colors.ts` guardadas para gráficos futuros | Encurtada |
| A variação do Budget é outro conceito | Encurtada; aponta para `budget-conventions` |
| Todo botão sem texto mostra o nome ao passar o mouse | Mantida |
| Descrição sempre em minúsculas | Mantida |
| Uma única categorização em lote, só do que não tem categoria | Encurtada |
| Erro amigável para regra repetida | Encurtada |
| "Save and map description" e "Sort unmapped" | Encurtada |

### `google-drive-conventions`

| Regra | Destino |
| --- | --- |
| Drive guardado, fora da tela | Mantida |
| Leitura só por clique, sem tarefa automática | Encurtada |
| Permissão `drive.readonly` e por quê | Encurtada |
| Cliente próprio, sem pacote do Google | Encurtada |
| Renovação de acesso; endereço de retorno | Encurtada |
| Desconectar; erro de conexão não derruba a página | Encurtada |
| Painel acima da tabela de contas | Encurtada; corrigida para dizer que não aparece |
| Formatos de CSV, detecção e duplicidade | Movida para `statement-import` |
| Importar vale para qualquer conta | Movida para `statement-import` |

### `HANDOFF-google-drive.md`

| Conteúdo | Destino |
| --- | --- |
| O que ainda não existe (subpastas e atualização em lote) | Movida para `google-drive-conventions` |
| Decisões e cuidados | Conferidos no código; o que ainda valer vai para `google-drive-conventions` |
| Perguntas em aberto e itens já feitos | Retirados |

## O que entra nas skills novas

- **`pluggy-sync`:** espera pela atualização do banco, valor sempre em reais,
  sinal de despesas e da dívida do cartão, corte de transações pendentes,
  duplicatas da fatura, saldo no fim do dia, remoção do que o banco deixou de
  informar e o que a sincronização não pode alterar.
- **`budget-conventions`:** transferências ficam fora, transações sem categoria
  não contam, como o planejado e o realizado são somados, variação e cores,
  edição da grade anual e por que ela mostra `R$` e o nome das categorias.

## Ponto para Nayme decidir: a variação do Budget

Ao ler o código para a skill nova, encontrei um erro de cálculo em
`src/app/budget/monthly-execution.tsx`. As despesas são gravadas com sinal
negativo, o planejado é digitado positivo, e a variação é "planejado menos realizado". Com R$ 500 planejados e
R$ 600 gastos, a conta é 500 − (−600) = R$ 1.100, em verde, quando o esperado
seria −R$ 100, em vermelho. A barra de progresso faz a conta certa.

Corrigir muda números do app, então fica fora desta spec. Proponho uma spec
003. Até lá, `budget-conventions` descreve o cálculo atual e avisa do problema.

## Etapas

1. Escrever `symbol-display`, `statement-import`, `pluggy-sync` e
   `budget-conventions`.
2. Encurtar as skills existentes, conferindo cada regra no código.
3. Atualizar `CLAUDE.md`, `README.md` e a checklist, e remover o `HANDOFF`.
4. Conferir tamanhos, nomes citados e o destino de cada regra; rodar o lint e o
   build.
5. Levar o resultado a Nayme, com cada critério da spec conferido. O merge só
   acontece depois da liberação.
6. Depois do merge, atualizar a memória do projeto.

## Banco de dados e telas

Nenhuma migração e nenhuma mudança de tela.

## O que mudou durante a execução

- A regra "erro de conexão não derruba a página", do Google Drive, não se aplica
  mais: a página Accounts deixou de consultar a conexão. Ela ficou como cuidado
  para quando o Drive voltar.
- O item da checklist sobre usar pull requests saiu, porque já é a prática.
- As skills novas e as antigas foram conferidas no código. Além do Budget, dois
  comportamentos do app ficaram descritos nelas, sem alteração:
  - Transações e contas desativadas continuam contando nos totais do Dashboard,
    do Budget e de Search.
  - Data, descrição e valor editados à mão em uma transação do banco voltam ao
    original na sincronização seguinte. Categoria, classe e autonomia ficam.
