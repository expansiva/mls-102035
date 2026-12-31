# agentPlannerL4: o que o agente é, para quem não leu o código

Conferido contra `mls-102035@13b5badc` (21/12/2026). Documentação para pessoas e para agentes de outras filas. **Nenhum código lê este arquivo.**

Regra de manutenção: o commit que muda um passo, uma conferência ou um tipo deste agente muda também este arquivo, ou diz na mensagem "skill sem mudança" e por quê.

## 1. O que recebe e o que escreve

**Recebe:** o nome de um módulo que já existe em `l4/` e está completo. Quem escolhe o caminho é o módulo (§3b): no anterior, completo é `pipeline.status: complete`; no dos quatro arquivos, é não ter `pipeline/pipeline.json`. As tabelas e os passos abaixo (§1 a §3) são do caminho anterior. Com `/candidate`, lê a versão em edição (`l4/<módulo>/tobe/plan`) ou uma revisão selada, no lugar do L4 vigente.

**Escreve:**

| arquivo | o que guarda | quem lê depois |
|---|---|---|
| `l4/<módulo>/pool/l2/web/l4diff.json` e `pool/l1/web/l4diff.json` | a diferença entre a versão selada e a candidata | planejador do L2 (`mls-102020`) e do L1 (`mls-102021`) |
| `l4/<módulo>/pool/l4/changeEffort.json` | o esforço da mudança, item a item e por master (com `/candidate`); só é gravado se a conferência aceitar. Numa versão com os quatro arquivos, o código o escreve a partir das tarefas. Pode trazer `lists` (`l2` e `l1`, a forma `PlanEffortList`); ausente, a conferência aceita e não devolve o campo | New Release (a tela e o `/apply`), os planejadores |
| `l4/<módulo>/pool/l2/effortList.json` e `pool/l1/effortList.json` | a lista que o agente de esforço da camada gravou; a leitura só confere a forma | o circuito do L4 (ainda não ligado) |
| `l4/<módulo>/tobe/effortTest.json` | o que limitar o esforço (`l2` e `l1`, listas de nomes). Ausente não é erro. Ilegível ou sem uma das chaves é erro, no idioma do módulo, dizendo qual | lido antes de chamar os agentes |
| mensagens em `l4/<módulo>/pool/{l1,l2,l4}/` | a caixa de correio do planejamento, sempre com `mode: estimate` | os planejadores do L2 e do L1, e o próprio agente (`pool/l4`) |
| `l4/<módulo>/pipeline/pipeline.json` | o que foi apagado do pool, a rodada, o rastro das mensagens | diagnóstico e o New Release |
| `l5/config.json` | acrescenta `102020` e `102021` às dependências, se faltam | o projeto |

Os arquivos `pool/l2/web/menu.json`, `backend.json` e `pool/l1/web/needs.json` **não são dele**: quem escreve é o planejador do L2.

## 2. Os conceitos

**Pool.** A pasta `l4/<módulo>/pool/`, com a caixa de correio entre as camadas e os arquivos de planejamento. É derivada do L4: cada rodada nova apaga e planeja de novo. *Não é* fonte de verdade e *não é* onde o módulo é implementado; nada em `l1/` ou `l2/` nasce durante o planejamento. Tipos em `solution/pool.ts`.

**Esforço (`estimate`).** O quanto custa a mudança. Com `/candidate`, cada item do `l4diff` é respondido por cada *master* do projeto (declarados em `l5/project.json`; cada master tem uma função de descrever o esforço) e a união vira `changeEffort.json`; só abre a conversa com os planejadores do L2 e do L1 quando a resposta pede contrato ou mexe em definições do L2. Sem `/candidate`, o esforço vem só da conversa entre os planejadores, em resposta à mensagem. Todo o laço deste agente só escreve e lê `mode: estimate`. `mode: implement` é escrito em outro lugar, pelo aceite do New Release.

**`l4diff`.** A comparação, por código, entre a versão selada do módulo e a candidata. É o que diz ao L2 e ao L1 o que mudou. A lista de artefatos (`listPlArtifacts`) e o diff do manifesto ignoram `catalog.defs.ts` e `improve.defs.ts`: não são artefatos de negócio.

**Candidata, revisão, vigente.** Vigente é `l4/<módulo>/` como está. Candidata é a versão em edição em `tobe/plan`. Revisão selada é uma cópia imutável em `pipeline/changes/<mudança>/revisions/<revisão>/l4`.

**Rodada.** Uma volta L2 → L1 → L2. Segunda e terceira só se chegar mensagem nova com rodada maior. Terceira rodada com a caixa ainda cheia é `disputed`.

## 3. Os passos

| passo | o que faz | código ou modelo |
|---|---|---|
| `entry10` | lê o comando, recusa o que não pode, **apaga o pool do módulo**, ajusta `l5/config.json` | código |
| `diff20` | escreve os dois `l4diff.json` | código |
| `dispatch20` | lista os artefatos e escreve a mensagem `l4→l2` (nenhuma para o L1: ele lê o `l4diff.json` do disco); com `/candidate`, antes disso calcula o esforço dos masters e grava `changeEffort.json` | código; modelo só quando um master pede |
| `loop30` | chama os planejadores do L2 e do L1 como passos da mesma tarefa, em rodadas, e esvazia `pool/l4` | código |

O agente não chama modelo por conta própria. A única chamada é a do esforço de manutenção, no `dispatch20`, quando um master pede o modelo (tool `submitEffort`). Os planejadores que ele chama é que usam modelo.

**Comandos de fechamento, sem a tela do New Release:** `/adopt` torna ativa a revisão que a revisão automática marcou; `/apply` aplica a revisão ao L4 vigente (o botão "Aplicar"); `/implemented` lista os comandos de L2 e L1 que ficaram pendentes, e com `/confirm` fecha a mudança. Nenhum dos três planeja, apaga o pool ou roda agente do L2 ou do L1. Quando não sobra comando pendente, o próprio `/apply` conclui a mudança e fecha a rodada do Improve ligada à revisão, como a tela; se a rodada não fechar, a aplicação vale e a resposta `applied` traz o motivo em `improveRoundNotClosed`. Ao confirmar a revisão, o `/implemented /confirm` também fecha a rodada do Improve ligada a ela (marca o atendido no `improve.defs.ts`, como a tela); sem rodada ligada, nada muda lá.

**Fecho em `releases/`** (módulo com as duas definições; `solution/candidate/releaseArchive.ts`). Com a versão confirmada e a rodada do Improve fechada (último ato do `/implemented /confirm`, e do `/apply` sem comando pendente), o código grava `l4/<m>/releases/release-<n>.json` (pedido, quem e quando, `items`, tarefas e anotações dos `tobe_`, sugestões que entraram e o L4 e o plano de antes, pelo texto), relê e compara (o arquivo leva também a cópia dos três logs; os logs continuam em `l4/<m>/`); só então zera os `tobe_` (a tarefa com `failed` fica, a nota que sobrou vai ao caderno da camada, e a resposta a lista em `failed`) e apaga `pipeline/`, `pool/` e `tobe/` (pedidos de outro módulo em `tobe/integration/` ficam). Sobra de `pool/` ou `tobe/` que não se apaga para o fecho antes de `pipeline/`: a resposta lista em `stayed` e traz em `repeat` o comando que continua. Falha ou rodada aberta: não limpa, a resposta traz `releaseNotClosed`, e o `/implemented /confirm` repete. Sem mudança aberta, o mesmo comando fecha a versão da criação, se cada camada com tarefa tem defs, não tem linha em `running` no log e não tem pasta dos agentes de defs ou dos materializadores (o que falta no código fica pendente, como abaixo); tarefa com `failed` fica no `tobe_`; nada é apagado.

**Fase pronta é o que está no disco.** Antes de fechar, o `/implemented /confirm` lê o arquivo que cada comando pendente deixa (o `pipeline.json` do agente de defs do L2) ou, no `/rebuild` e no `/listed` e na materialização, pergunta ao código da camada, e responde `done`, `repeat` ou `failed`. Um arquivo sem data, ou anterior ao aceite da aplicação, é vencido (`stale`): o comando não rodou ou falhou antes de escrever. Uma fase que não está `done` recusa com `l4.implemented_not_ready` e nada é gravado. **Defs das duas camadas:** sem tarefa sem `failed` no `tobe_` da camada, a fase é `done` e verificada (arquivo ausente também). Com tarefa, `repeat`, dizendo quais. Corrida aberta no log recusa. Falta já no log fica pendência e não recusa. **Fases de materialização: pasta ausente não quer dizer terminado.** Com a pasta do materializador, a fase é `repeat` (a tarefa não chegou ao fim). **Falta no código não recusa: fica pendente** (`solution/candidate/closePendencies.ts`). Recusa linha em `running` no log da camada (está gerando ou caiu; a resposta diz o que rodar), camada sem defs, erro na pergunta ao `moduleGaps` e log ilegível (com o caminho). O que falta e nenhum log conta vira linha `error` no `log.json` do L4 (`todo: generator`). A resposta traz `pending` (linhas `error` e `abend` dos três logs) e `lines`; zero é "pronto". **O `/implemented /confirm` só se manda depois que a tarefa de cada materializador terminar sem falha.** A pergunta ao código não vê ajuda ou navegação que falhou nem `.ts` que não compila; quem diz isso é a tarefa, que termina em falha. A resposta do `/confirm` diz quantos defs mudaram (`changedDefs`) e quantas fases ficaram sem recibo (`phasesWithoutReceipt`), sem recusar. A lista viva depende de `layers`: defs do L2, defs do L1 (`/rebuild` em `all`, `/listed` em `listed`), código do L1 e código do L2. Camada `none` não tem comando. Sem `layers`, as duas são `all`. Depois vêm os `runAgents`. Registro antigo ou inicial não é conferido.

## 3b. `/l4files`: a conversa sobre os quatro arquivos do plano

Módulo com algum dos quatro arquivos, ou sem `pool/l2/web/menu.json`, vai por aqui, com `@@agentPlannerL4 <módulo>` ou com `/l4files` (é o mesmo); o outro segue o caminho anterior (com ou sem `/candidate`) e recusa `/l4files`. A entrada deste caminho não lê o conteúdo de `pipeline/` (recusa se `pipeline/pipeline.json` existe), não lê nem grava `l5/config.json` e recusa, sem tocar em nada, quando falta um dos dois planejadores. Ele não roda nenhum dos passos acima e não apaga o pool no começo. O passo `l4files` (`steps/l4files/`) cria os passos dos dois planejadores e conta as voltas; não chama modelo.

- **Quem grava o quê.** Durante as voltas nada sai do `pool/`: cada lado entrega o plano inteiro no seu `round-<n>.json`. No fim bom, o `l4files` confere e grava os quatro arquivos de uma vez.
- **Voltas.** L2, depois L1, no máximo três. Volta ao L2 só com item de ação de tela (`cannot`, `canIf` ou dúvida); oferta sozinha volta uma vez. Ação sem resposta não abre volta, mas, se o L2 voltar sem mudar nada e sobrar `unanswered`, o L1 é chamado mesmo assim.
- **Erro do L2.** Ação que mudou (ela, quem a faz ou, nas `see`, o `shows` da entidade que traz e o das que esse registro aponta) fora de `changed` faz a tarefa falhar; a função é a `changedPlanActions` com a `planBroughtEntities`, a mesma dos dois lados. Rótulo, descrição, ícone, ordem, `withoutScreen` e ação retirada não contam.
- **Fim.** `cannot`, `canIf` aberta e ação sem resposta viram tarefa com `failed`; o resultado lista as anotações pelo assunto. O `pool/` é apagado, também com ação sem resposta (ela já é tarefa com `failed`).
- **Fim de volta.** É o `round-<n>.json` do lado, não o passo terminado. Volta que não veio, ou que não passa na conferência: a tarefa para, os quatro arquivos do plano ficam como estavam e nada fecha com a volta anterior (`l4_p4_509`). Planejador que falha: a corrida fica aberta no log, e reiniciar o passo dele pede só o que faltava. Planejador que termina sem gravar a volta: a linha da parada vai ao log, com o lado e a volta, e só repetir o comando resolve (paga as voltas de novo); reiniciar o passo de espera só lê outra vez. Erro do provedor: a tarefa fica `paused`, continuar a tarefa retoma.
- **O que a conferência reprova não para o módulo pronto:** sai do plano e vira linha no log (tela reprovada sai, ou fica a de antes; resposta reprovada vira tarefa com `failed`). O que ainda reprovar depois do corte também vira linha, e o plano é gravado (`steps/l4files/planLog.ts`). Numa versão, reprovação não grava nada.
- **Log** (`l4/<módulo>/log.json`). O agente registra a rodada e escreve o que ficou de fora, o que não foi feito e por que parou (`helpers/plLog.ts`). Numa versão (`/candidate`) não há log: a falha aparece na tarefa, e o `/apply` não toma a versão como revista. No caminho anterior, planejador que falha ou não entrega para o passo.
- **Recusas, sem tocar em nada:** junto com `/adopt`, `/apply`, `/seal`, `/implemented` ou `/languages`; `/answers` (não existe mais); módulo com item pronto (sem `/candidate`).
- **Numa versão** (`/candidate <raiz de revisão selada>`): a mesma conversa, na raiz da versão, para rever o plano de um módulo pronto; `tobe/plan` é recusado, porque não tem base. Antes da 1ª volta o código copia os arquivos do plano que existem (um `tobe_` ausente não tem tarefa), grava o `l4diff.json` e o `changes-1.json` que o L2 recebe; o L1 recebe `input-1.json` sempre, mesmo sem ação mudada, e `changed` é a lista que o L2 deu. Oferta não abre volta. No fim, a tarefa diz só que o item entrou, mudou ou saiu do plano, e a retirada leva o motivo de quem retirou. Com mudança no L4, depois do fecho vêm `agentEffortL2` e `agentEffortL1`; as listas viram as tarefas dos dois `tobe_` (`server` entra no `tobe_backend`). A linha final diz, por camada, o que será refeito. A falha do próprio passo tira as cópias; se quem falha é o planejador, elas ficam, e o `/apply` recusa. O módulo só muda no `/apply`. Recusa, antes de qualquer passo, a falta de um dos dois agentes de esforço, um `effortTest.json` que não se lê ou sem `l2` ou `l1`, e a camada que ainda tem tarefa sem `failed`, dizendo quais.
- **O esforço da versão** (`pool/l4/changeEffort.json`, `solution/plan/effort.ts`): a conversa apaga o anterior antes de tudo e grava o novo no fim, a partir das tarefas, com `lists` quando os dois agentes rodaram. Tela e menu no master `l2`, operação e tabela no `l1`; `change` vira `regenerateDefs`; toda tarefa fica sob a primeira mudança. Tarefa com `failed` vira `abend`, e o `/apply` recusa; a que já vinha com `failed` fica fora do esforço (segue no `tobe_`). Operação e tabela apontam para `l4/<m>/backend.json`. Sem mudança no L4 o esforço é vazio: o `/apply` fecha na hora e as tarefas abertas ficam no `tobe_`.
- **A conferência do plano** (`solution/plan/check.ts`, chamada pelos planejadores): o que uma tela mostra vem de uma ação `see` dela, direto ou como registro apontado por um que ela lê (um salto, pela ligação `N:1` ou `1:1` cuja chave, `via`, está no registro lido); cada jornada `gettingStarted…` vai no `help` de uma tela, e de uma só, que o ator dela usa, e nada mais entra em `help` (falta, repetição e ator errado voltam uma vez, como o lugar; ator sem nenhuma tela é só aviso, em `L4_PLAN_WARN_ONLY`); entidade que vive fora do módulo é citada em `from` por `<connectionId>.<operationId>` (conexão `call` com `effect` e `entityRefs`; `list` e `read` em `see`, os outros em `do`); o acesso pede uma das `entityRefs`; e `pageId` e `actionId` têm de ser lowerCamel.

**Cadastros e acesso.** `planRegisters` só monta o cadastro de quem vê a organização inteira (`solution/plan/registerAccess.ts`); o campo que o grant nega sai, com linha no log, e o campo que aponta para um registro sem esse acesso também. O que só é lido e está escondido sai sem linha.

## 4. O que o agente não faz, e de quem é

- Não lê a ontologia para opinar e não confere o conteúdo do L4.
- Não escreve menu, necessidades nem contrato: é do planejador do L2 (`mls-102020`).
- Não gera L2 nem L1: os materializadores são outros agentes, chamados por quem opera.
- Não cria módulo (`agentNewSolution5`) nem edita o L4 (`agentNewReleasePrompt`).
- Uma rodada nova invalida o aceite anterior: mensagem `implement` não consumida é apagada junto com o pool.
