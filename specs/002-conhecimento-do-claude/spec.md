# 002: Organizar o conhecimento do Claude

- **Situação:** executada, aguardando a liberação do merge por Nayme
- **Pedido por:** Nayme, em 26/12/2026

## Objetivo

Fazer o Claude ler menos texto para cada tarefa, sem perder nenhuma regra do
app, e deixar claro para Nayme onde cada informação fica.

"Mais eficiente" foi interpretado assim, em ordem de importância:

1. **Confiável:** o que está escrito corresponde ao app de hoje.
2. **Enxuto:** cada tarefa carrega só o que precisa.
3. **Fácil de achar:** cada informação tem um único lugar.

## Situação atual

Levantamento feito no commit `68fbe67`.

| Onde | O que tem | Tamanho | Quando o Claude lê |
| --- | --- | --- | --- |
| `CLAUDE.md`, `AGENTS.md`, `PITFALLS.md` | Regras gerais | 6 KB | Sempre |
| `.claude/skills/` | 10 skills, com as regras de cada tela | 129 KB | Quando a tarefa toca no assunto |
| `HANDOFF`, `VIBE-CODING-CHECKLIST`, `TODO`, `README` | Histórico e pendências | 10 KB | Só quando alguém pede |
| `specs/` | Especificações | 3 KB | Quando a tarefa pede |
| Projeto no claude.ai | Instruções, memória e `preferences.md` | 6 KB | Só nas conversas do projeto |

### Problemas encontrados

1. **Skills longas.** `table-page-conventions` tem 37 KB e
   `dashboard-monthly-table`, 26 KB. Uma mudança no Dashboard que envolva a
   tabela de transações pode carregar cinco skills, cerca de 80 KB.
2. **História misturada com regra.** As skills contam como cada tela era antes
   e por que mudou. Isso já está no histórico do Git.
3. **Trechos desatualizados ou contraditórios.** Exemplos conferidos no código:
   - `google-drive-conventions` diz que o painel do Drive foi retirado da tela
     e, mais adiante, que ele aparece na página Accounts. Ele não aparece.
   - `table-page-conventions` diz que a conta aparece sem ícone na tabela de
     transações; `transactions-column-formatting` diz que tem ícone. Tem.
   - `accounts-column-formatting` cita um botão "Connect bank" na barra da
     tabela; `table-page-conventions` diz que ele não existe. Não existe.
   - `search-page-conventions` cita a exclusão de transações, que foi removida,
     e um item Transactions no menu, que também não existe mais.
   - `HANDOFF-google-drive.md` diz que a importação de extratos não existe. Ela
     existe, por CSV.
   - `README.md` é o texto padrão do Next.js e não fala do app.
4. **Lacunas.** Não há skill para o orçamento nem para a sincronização da
   Pluggy, as partes que mais afetam os números.
5. **Índice incompleto.** O `CLAUDE.md` lista 4 das 10 skills e não menciona a
   pasta `specs/` nem a forma de trabalho por especificação.
6. **Regras fora do repositório.** A regra de não ler nem guardar chaves e
   senhas só existe no `preferences.md` do projeto. Quem abre o repositório em
   outro lugar não a vê.

## Regras

### Um lugar para cada informação

| Informação | Lugar |
| --- | --- |
| Regras que valem para qualquer tarefa, e o índice do resto | `CLAUDE.md` |
| Erros que já aconteceram e não podem se repetir | `PITFALLS.md` |
| Regras de uma tela ou de um assunto | Uma skill em `.claude/skills/` |
| O que vai mudar, e por quê | `specs/` |
| Pendências de Nayme, ligadas ao Todoist | `TODO.md` |
| Pendências técnicas | `VIBE-CODING-CHECKLIST.md` |
| O que é o app e como rodar | `README.md` |
| Preferências de Nayme e decisões fora do código | Memória do projeto |

Quando um arquivo precisa de algo que está em outro, ele aponta para lá, sem
repetir.

### Como escrever uma skill

- Descreve o app como ele é hoje, sem contar como era.
- Uma decisão de Nayme que alguém poderia desfazer sem querer continua escrita,
  em uma frase. Exemplo: "Contas e transações não podem ser excluídas, só
  desativadas."
- O motivo só fica quando evita um erro.
- O `SKILL.md` tem no máximo 10 KB. Detalhes raros vão para um arquivo ao lado,
  lido só quando necessário.
- A descrição, que o Claude lê sempre, diz quando usar a skill e tem no máximo
  400 caracteres.
- As skills continuam em inglês, como o código. As specs continuam em
  português.

### Manutenção

- Uma mudança no app que altere uma regra escrita atualiza a skill no mesmo pull
  request. Essa regra entra no `CLAUDE.md`.

### Segurança da mudança

- Nenhuma regra em vigor se perde. O plano traz a lista das regras de cada skill
  e o destino de cada uma: mantida, encurtada, movida ou retirada, com o motivo.
- Quando o texto e o código discordam, vale o código. Se parecer que o erro está
  no código, Nayme decide.
- O repositório é público: nenhum dado pessoal ou financeiro entra nos arquivos.

## Fora do escopo

- Mudar telas, cálculos ou dados do app. No código, só podem mudar comentários
  que citem o nome de uma skill.
- Resolver as pendências do `TODO.md` e da checklist técnica.
- Corrigir as duas mensagens de erro da Pluggy que mandam usar o botão
  "Connect bank", que não existe mais. Fica como sugestão de ajuste separado.

## Critérios de pronto

- [x] Cada `SKILL.md` tem no máximo 10 KB, e cada descrição, no máximo 400
      caracteres.
- [x] As skills de uma mudança no Dashboard que envolva a tabela de transações
      somam no máximo 40 KB (hoje, 80 KB).
- [x] As contradições listadas acima foram corrigidas.
- [x] Todo arquivo, função e componente citado nas skills existe no código.
- [x] Orçamento e sincronização da Pluggy têm skill própria, escrita a partir do
      código atual.
- [x] O `CLAUDE.md` lista todas as skills, a pasta `specs/`, a forma de trabalho
      e a regra sobre chaves e senhas.
- [x] `HANDOFF-google-drive.md` foi removido, e o que ainda vale nele está na
      skill do Google Drive.
- [x] O `README.md` descreve o app.
- [x] Toda regra das skills atuais tem destino registrado no plano.
- [x] O build passa, e nenhum comportamento do app mudou.
- [ ] A memória do projeto aponta para os lugares novos (depois do merge).
