# 008: Plano das três triagens e do bypass

Como a [spec](spec.md) será executada.

- **Situação:** aprovado por Nayme em 28/12/2026, em duas entregas

## Em duas entregas

| Entrega | O que entra | Precisa do Claude? |
| --- | --- | --- |
| **A** | 1ª e 2ª triagens, página Regras simples e conversão das regras | Não |
| **B** | Os dois arquivos, a 3ª triagem e o bypass | Sim |

São dois pull requests em vez de um. A entrega A já melhora o app, mesmo se o teste da
tarefa do Claude falhar.

## O que Nayme precisa fazer

1. Rodar duas migrações no SQL Editor do Supabase: `0031` na entrega A e `0032` na B.
2. Criar a tarefa do Claude em [claude.ai/code/routines](https://claude.ai/code/routines),
   uma vez só. Claude passa o texto pronto para colar e diz o que marcar.
3. Gerar a chave da tarefa nessa mesma tela e colar o endereço e a chave na Vercel. A chave
   aparece uma única vez, e Claude não a vê.

## Entrega A

### Classificação

| Parte | Mudança |
| --- | --- |
| `copy-last.ts` (novo) | A 1ª triagem. Fica separada do banco, para ser testada |
| `classify-transactions.ts` | Ordem nova: estorno e IOF seguem a original, depois a cópia, depois as regras. A prévia da janela usa a mesma função e dá os mesmos números |
| `rules.ts` | Só descrição e conta. Regra com conta vence a sem conta |
| `classify-pending.ts` | Lê também os registros anteriores com a mesma descrição e conta, em páginas de 1.000 |
| `pluggy-actions.ts` e `import-actions.ts` | As triagens só rodam se entrou registro novo. A importação de extrato segue a mesma regra |
| Quem preencheu | Além da regra e da original, passa a guardar "copiado de" com o registro de origem |

O botão **Aplicar regras** continua, para os 222 registros que hoje estão sem grupo. Ele roda
a 1ª e a 2ª triagens.

### Telas

| Tela | Mudança |
| --- | --- |
| Janela da regra | Descrição, conta (opcional), entidade, grupo, subgrupo e autonomia, em uma tela só. Prévia em uma linha e um botão **Salvar** |
| Lista de regras | Colunas Descrição, Conta e Resultado, com uma busca. Desativar e excluir continuam no "⋮" |
| Juntar entidades | O grupo escolhido passa para as regras de descrição da entidade que fica |
| Editar registro | Mostra "Copiado de" com a data e o valor do registro de origem |

### Banco

A migração `0031` ajusta as funções de salvar regra e de juntar entidades. As colunas de
valor e data ficam sem uso até Nayme conferir, e saem depois.

### Conversão das regras

As regras vão de 289 para 171. A simulação usou o código de verdade nos 3.945 registros de
hoje, só lendo, como se nenhum tivesse classificação:

| Resultado | Registros |
| --- | --- |
| Igual ao das regras de hoje | 3.901 |
| Só as regras convertidas preenchem | 44 |

- **Os 44** têm a mesma descrição, que nenhuma regra de hoje cobre. O grupo deles já é o que
  a regra convertida daria. Só a entidade, hoje vazia, seria preenchida.
- **Farmácia e mercado pelo iFood** ganham duas regras próprias, como "começa com
  ifd*drogaria", para não irem para o grupo do iFood.
- **O grupo de costume da entidade continua**: um registro com entidade e sem regra que dê
  grupo recebe o da regra mais antiga daquela entidade. Sem isso, 101 registros ficariam sem
  grupo.

## Entrega B

### Teste antes do código

Feito em 28/12/2026: a tarefa regravou uma descrição com o mesmo texto, sem parar para pedir
autorização, e o banco confirmou a gravação.

### Banco

| Onde | O que guarda |
| --- | --- |
| `rule_files` (nova) | O texto das Regras do Claude e do Bypass |
| `classification_runs` (nova) | Cada pedido ao Claude: tipo, situação, data e resumo |
| `classification_changes` (nova) | Cada mudança proposta: valores antigos e novos, título da regra e se foi aplicada |
| Funções | Entregar as propostas, aplicar a lista do bypass e desfazer. Cada uma faz tudo ou nada |
| Esquema `claude` | Só o que a tarefa pode usar. O app não tem acesso a ele |

As instruções da tarefa mandam o Claude **não gravar direto nos registros**: ele entrega as
propostas a uma função do banco, que confere cada uma. Na 3ª triagem, a função só preenche
campos vazios. No bypass, ela só guarda a lista, até Nayme aprovar.

### Como funciona

1. O app cria o pedido no banco e chama o endereço da tarefa. A chamada não leva dados. As
   instruções da tarefa estão em [tarefa-do-claude.md](tarefa-do-claude.md).
2. O Claude lê os pedidos abertos, o arquivo e os registros, e entrega as propostas.
3. Na 3ª triagem, entram os registros sem grupo que chegaram depois do último pedido.
   Se um pedido falhar, os registros dele entram no próximo.
4. Se a chamada falhar ou não houver resposta em 30 minutos, o app avisa e mostra **Tentar
   de novo**.

### Telas

| Tela | Mudança |
| --- | --- |
| Regras, aba **Arquivos** (nova) | Os dois textos, com Salvar, e o resumo do último pedido ao Claude |
| Regras, botão **Aplicar bypass** | Inicia o pedido. Quando a lista chega, um aviso leva a ela |
| Lista do bypass | Registro, valor atual, valor novo e regra, com caixas para desmarcar. As trocas do que foi feito à mão vêm no topo. Botões **Aplicar** e, depois, **Desfazer** |
| Editar registro | Mostra o título da regra do arquivo |

## Etapas

1. **A:** código e testes, migração `0031` por Nayme, simulação com o código de verdade,
   cópia de segurança e conversão, merge automático, conferência dos totais.
2. **Conferência de Nayme** das triagens 1 e 2 na próxima atualização das contas.
3. **B:** Nayme cria a tarefa, teste de gravação, código e testes, migração `0032`, chave na
   Vercel, merge automático.
4. **Conferência de Nayme** com uma regra de teste em cada arquivo.
5. **Limpeza:** com o sim de Nayme, saem as colunas sem uso e a cópia de segurança.

## Testes

- cópia: mesma descrição em outra conta, acentos, último registro sem grupo, estorno e IOF;
- ordem das triagens, e nenhuma troca de campo já preenchido;
- regra com e sem conta, e o desempate entre regras;
- conversão de cada tipo de regra atual;
- em um banco local: proposta inválida recusada, bypass sem aprovação não grava, linha
  desmarcada não muda, registro alterado depois da lista não muda, e Desfazer.

As telas são conferidas no navegador, em tamanho de computador e de celular.

## Riscos

| Risco | Como evitamos |
| --- | --- |
| A cópia repetir uma exceção | O registro mostra de onde foi copiado. Corrigir o último registro corrige os próximos |
| O Claude interpretar mal uma regra | Na 3ª triagem, só preenche campo vazio, e o registro mostra a regra. No bypass, Nayme aprova a lista |
| Um texto estranho em uma descrição, como a mensagem de um Pix, tentar dar ordens ao Claude | A tarefa trata descrições só como dados e grava só pela função. Mesmo assim, o conector do Supabase dá acesso amplo ao banco, e esse risco não chega a zero |
| O acionamento por endereço mudar, por estar em fase de testes | As triagens 1 e 2 não dependem dele |
| Precisar voltar atrás | Cópia das regras antes da conversão, e Desfazer no bypass |
