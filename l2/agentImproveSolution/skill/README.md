# agentImproveSolution: o que o agente é, para quem não leu o código

É o agente da **Evolução Contínua do Módulo**. Ao construir um módulo, o plano e cada camada decidem o que o L4 deixou vago e anota. O Improve junta as anotações, mede contra o L4 e monta a lista. Só o obrigatório pode entrar sem ninguém escolher, e uma vez só; o resto espera a pessoa. Esse é o modo cadernos. Há também o modo ideias, em que uma pessoa pede sugestões.

Documentação para pessoas e para agentes de outras filas. **Nenhum código lê este arquivo.** O contrato de quem mexe no código (comando, passos, contexto, modelos, esquemas, conferências, arquivos e falhas) está em [`../readme.md`](../readme.md), em inglês.

Conferido contra `mls-102035@b4b51298` (24/12/2026).

Regra de manutenção: o commit que muda um passo, um prompt, uma conferência ou um tipo deste agente muda também este arquivo, ou diz na mensagem "skill sem mudança" e por quê.

## 1. O que recebe e o que escreve

**Recebe** um comando em um de três modos. O modo é dito no comando, e não adivinhado pela falta de direção.

| modo | comando | o que faz |
|---|---|---|
| **cadernos** (a rodada automática) | `{"moduleName": "...", "mode": "notes"}` | junta as anotações do L1 e do L2 por assunto, mede contra o L4 e reavalia as sugestões abertas. Sem pesquisa e sem assunto próprio. |
| **ideias** (uma pessoa pede) | `{"moduleName": "...", "direction": "..."}` | pesquisa o que sistemas desse tipo têm e sugere. A direção é opcional; sem ela vale "deixar o módulo completo". Não lê os cadernos. |
| **práticas** (uma pessoa pede) | `{"moduleName": "...", "mode": "practices"}` | lê o L4 contra os `.md` de `practices`. Cada arquivo dali é uma prática em uso; outro texto não mora ali. Sem pesquisa e sem prática própria. A prioridade é sempre `could`: nunca entra sozinha no pedido automático. |

**Escreve:**

| arquivo | o que guarda | quem lê depois |
|---|---|---|
| `l4/<módulo>/improve.defs.ts` | relatos, sugestões e histórico de decisões do módulo | este agente, a aba Improve do New Release, outros produtores, o `agentNewReleasePrompt` |
| `l4/<módulo>/pipeline/improve/<rodada>.json` | o recibo: a análise como saiu do modelo e qual modelo respondeu; no modo cadernos, as anotações, os assuntos e as reavaliações (**é onde fica a origem de cada sugestão**); no modo práticas, todas as respostas, com motivo e trecho | diagnóstico e a própria gravação |
| `l4/<módulo>/pipeline/improve/<rodada>.request.txt` | o pedido para o New Release, uma linha por sugestão obrigatória elegível; **vazio (0 byte) quando não há nenhuma** | quem envia ao `agentNewReleasePrompt` |

**Sem obrigatório no pedido**, o próprio agente fecha a rodada: apaga `pipeline/improve/` e não guarda o recibo em `releases/`. Não fecha se faltar um dos quatro arquivos do plano do módulo, se houver mudança aberta ou versão aplicada por fechar. Arquivo que não se consegue apagar fica, e a mensagem diz qual. Com obrigatório, `pipeline/improve/` fica.

**Enviar o obrigatório.** O agente **não muda a definição do módulo e não chama o New Release**. Enviar é outro envio, feito por quem opera, de um destes dois jeitos (cada um é uma task):

- mandar o texto de `<rodada>.request.txt` como pedido: `@@agentNewReleasePrompt {"moduleName":"...","request":"..."}`;
- mandar `@@agentNewReleasePrompt {"moduleName":"...","improve":"must"}`, que pega todas as obrigatórias elegíveis da base vigente e vale **uma vez por módulo**.

Arquivo vazio quer dizer que não há o que enviar.

## 2. Os conceitos

**Relato (`report`).** Um fato observado sobre o módulo, por um autor (`source.producer`). Identidade: módulo + requisito + alvo + causa. O mesmo relato visto de novo troca o texto e junta as evidências, não duplica. *Não é* uma sugestão e *não é* um pedido de mudança.

**As duas marcas do relato.** Classe: `moduleGap` (falta na definição do módulo), `generatorDefect` (defeito de gerador, exige dono) ou `unclassified`. Medida: `verified`, `blocked`, `notMeasured` ou `contradicted`. As marcas são a palavra de quem escreve: **o agente não reconfere se a falta existe.**

**Caderno (`l<camada>/<módulo>/improve.defs.ts`).** Onde uma camada (L1 ou L2) anota o que o L4 deixou vago e o que ela decidiu. Cada uma escreve o seu. O Improve, no modo cadernos, lê os dois e, num módulo com os quatro arquivos do plano, as notas (`notes`) de `tobe_frontend_web.json` e `tobe_backend.json`; **apaga** os cadernos e marca cada nota do plano lida (`readByImprove`, e não a lê de novo; ela sai no fecho da versão) depois de conferir que a lista do L4 tem o que a rodada trouxe; anotação que não virou sugestão também sai, porque está no recibo. Se a gravação falhar, ou um desses arquivos mudar durante a rodada, tudo fica. Uma anotação de importância `none` serve à camada e não vai ao modelo.

**Sugestão.** Uma proposta de mudança no L4, com prioridade `must`, `should`, `could` ou `wont`. Só nasce de um relato `moduleGap` + `verified`, ou de uma ideia sem relato. *Não é* decisão: a decisão fica no histórico.

**Origem (`origins`).** A sugestão nascida de anotações guarda, na lista do L4, a camada (1 ou 2) e o `where` de cada anotação do assunto, sem repetição e na ordem das anotações. Quem lê é o New Release do L1, para refazer os casos por trás dela: o caderno já foi apagado. Sugestão do modo ideias, ou só de notas do plano, não tem o campo; uma contribuição sem ele não apaga o que havia; a tela não mostra.

**Obrigatória (`must`).** Nos dois modos: algo que a pessoa pediu no pedido não funciona, ou sai errado, sem a mudança. No modo cadernos, também: um trecho do L4 nega outro, seja o que for que a camada decidiu (aí `requestQuote` fica vazio). No modo ideias um `must` vem com `basis: request`, e `essential` é no máximo `should`. A importância de uma anotação é a opinião de uma camada, não a resposta. A regra está no prompt e no esquema; o código não a confere.

**Item da análise.** O que a análise do próprio agente escreve: uma sugestão por item da lista do modelo (modo ideias), por assunto que virou sugestão (modo cadernos) ou por prática que cabe (modo práticas), com `key` (o tema em lowerCamel; na prática, o nome dela), `priority`, `basis` quando há, a mudança proposta e a referência do recibo, pelo caminho de ideia (`upsertIdea`). Não cria relato `unclassified` (l4_p4_371). A mesma `key` em duas rodadas dá uma sugestão só, e uma sugestão `dismissed` ou `implemented` não volta a `proposed`. O contexto mostra uma linha por sugestão já gravada (`key`, título, prioridade, situação). Ela não tem relato, então uma `must` dessas **é elegível automática** (l4_p4_408). Uma prática é sempre `could` e `basis: idea`: nunca é obrigatória e nunca entra sozinha no pedido. Quem cabe vira uma sugestão selecionável (sem relato). Quem não cabe não entra na lista; o motivo fica no recibo.

**Elegível automático.** Sugestão `must`, não descartada nem implementada; se tem relatos, todos `moduleGap` + `verified`. Só as elegíveis da base vigente viram linha no pedido. A rodada conta e diz as que ficaram de fora por base velha. Valem as do próprio agente (sem relato) e as que outro produtor mediu.

**Histórico.** As decisões sobre cada sugestão (escolhida, descartada, reaberta, calculada, implementada), com quem, quando e a origem (`human` ou `automatic`). Descartar só existe pela tela do New Release, com a pessoa logada como autora. Uma análise nova não reabre o que foi descartado. Uma escolha `automatic` marca que o módulo já usou a sua única vez automática (`"improve": "must"` no `agentNewReleasePrompt`).

**Produtor.** Quem escreve relatos no `improve.defs.ts`: este agente (só os itens da análise vão como ideia, sem relato) e agentes de outras camadas, como o do backend, pela função `writeImproveContribution` (`solution/improve/store.ts`).

## 3. Os passos

Modo cadernos: `entry10 → context10 → notes25 → write40`. Modo ideias: `entry10 → context10 → research20 → moscow30 → write40`. Modo práticas: `entry10 → context10 → practices27 → write40`.

| passo | o que faz | código ou modelo |
|---|---|---|
| `entry10` | confere o comando e que o módulo existe | código |
| `context10` | monta o que o modelo vai ler: o pedido original, os pedidos seguintes (vale o mais novo), o L4 e o que a lista já tem | código |
| `notes25` | (cadernos) junta as anotações (cadernos e plano) por assunto, diz o que o L4 já diz, o que não é do L4 e o que vira sugestão, e reavalia as sugestões abertas. Sem anotação e sem sugestão a reavaliar, conclui sem modelo. Quando dois trechos do L4 se contradizem, fica o mais próximo do pedido | modelo |
| `practices27` | (práticas) lê o L4 contra os `.md` de `practices` e diz quais cabem. Cada arquivo dali é uma prática em uso. Uma chamada, sem reparo. Não grava. | modelo |
| `research20` | (ideias) notas curtas sobre o que sistemas desse tipo costumam ter; pede busca na web, o que não prova que houve busca | modelo |
| `moscow30` | (ideias) compara pedido, notas e módulo; devolve até 10 sugestões com prioridade | modelo |
| `write40` | grava a análise e as sugestões, escreve o pedido; apaga os cadernos (modo cadernos) e fecha a rodada sem obrigatório | código |

**O quanto se confere.** No modo ideias, só o formato da lista: o conteúdo não é conferido. No modo cadernos o código garante que nenhuma anotação se perde, e o que não passa depois de um reparo vira `could`, nunca `must`.

**O que o modo cadernos muda numa sugestão que já existe:** só mexe em sugestão que ninguém tocou (sem entrada no histórico). A reavaliada que não se sustenta vira `wont` com o motivo; a que se sustenta passa à base vigente. O relato é o que a camada viu e não é reescrito.

## 4. O que o agente não faz, e de quem é

- Não mede se uma falta existe. Quem mede é o produtor que relata.
- Não fecha nem apaga relato que deixou de valer. O modo cadernos só reavalia a sugestão aberta.
- Não descarta sugestão: só a pessoa, pela tela.
- Não edita o L4: é o `agentNewReleasePrompt`, com o pedido que este agente escreve.
- Não distingue "L4 ambíguo" de outra observação no formato do `improve.defs.ts`: a origem fica no recibo da rodada.
- A tela do New Release lista sugestões. Relato sem sugestão fica no arquivo e não aparece para ninguém.
