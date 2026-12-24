# agentImproveSolution: o que o agente é, para quem não leu o código

Conferido contra `mls-102035@3065ce90` (14/12/2026); os dois modos, o caderno, o `must` e o elegível automático conferidos em 22/12/2026 (l4_p4_407 e l4_p4_408). Documentação para pessoas e para agentes de outras filas. **Nenhum código lê este arquivo.**

Regra de manutenção: o commit que muda um passo, um prompt, uma conferência ou um tipo deste agente muda também este arquivo, ou diz na mensagem "skill sem mudança" e por quê.

## 1. O que recebe e o que escreve

**Recebe**, em um de dois modos. O modo é dito no comando, e não adivinhado pela falta de direção.

| modo | comando | o que faz |
|---|---|---|
| **ideias** (uma pessoa pede) | `{"moduleName": "...", "direction": "..."}` | pesquisa o que sistemas desse tipo têm e sugere. A direção é opcional (até 2000 caracteres); sem ela vale "deixar o módulo completo". Não lê os cadernos. |
| **cadernos** (a rodada automática) | `{"moduleName": "...", "mode": "notes"}` | junta as anotações do L1 e do L2 por assunto e mede contra o L4. Sem pesquisa e sem sugestão própria. Com `direction` é recusado. |

`mode` só aceita `notes`, e qualquer chave desconhecida é recusada. Nos dois modos ele lê o L4 vigente do módulo, nunca a versão em edição, e o arquivo `improve.defs.ts` que já existir.

**Escreve:**

| arquivo | o que guarda | quem lê depois |
|---|---|---|
| `l4/<módulo>/pipeline/improve/<rodada>.json` | a análise como saiu do modelo, e qual modelo respondeu; no modo cadernos, as anotações, os assuntos e as reavaliações (**é onde fica a origem de cada sugestão**) | diagnóstico e a própria gravação |
| `l4/<módulo>/pipeline/improve/<rodada>.request.txt` | o pedido para o New Release, uma linha por sugestão obrigatória elegível; **vazio (0 byte) quando não há nenhuma** | quem envia ao `agentNewReleasePrompt` |
| `l4/<módulo>/improve.defs.ts` | relatos, sugestões e histórico de decisões do módulo | este agente, a aba Improve do New Release, outros produtores, o `agentNewReleasePrompt` |

O agente **não muda o L4 e não chama o New Release**. Enviar o pedido é outro envio, feito por quem opera.

## 2. Os conceitos

**Relato (`report`).** Um fato observado sobre o módulo, por um autor (`source.producer`). Identidade: módulo + requisito + alvo + causa. O mesmo relato visto de novo troca o texto e junta as evidências, não duplica. *Não é* uma sugestão e *não é* um pedido de mudança.

**As duas marcas do relato.** Classe: `moduleGap` (falta na definição do módulo), `generatorDefect` (defeito de gerador, exige dono) ou `unclassified`. Medida: `verified`, `blocked`, `notMeasured` ou `contradicted`. As marcas são a palavra de quem escreve: **o agente não reconfere se a falta existe.**

**Rodada sem obrigatório** (módulo com os quatro arquivos, sem mudança aberta nem versão aplicada por fechar): o `write40` copia o recibo para `l4/<módulo>/releases/improve-<n>.json`, relê e compara, e apaga `pipeline/improve/` (e `pipeline/`, se ficou vazia). Se a cópia falhar, nada é apagado e a mensagem diz. Com obrigatório, `pipeline/improve/` fica para o New Release.

**Caderno (`l<camada>/<módulo>/improve.defs.ts`).** Onde uma camada anota o que o L4 deixou vago e o que ela decidiu. **Quem escreve** é a própria camada (L1 e L2), cada uma o seu, por `replaceImproveNotes` (`solution/improve/notes.ts`). É um arquivo de dado, sem import e sem `.ts` ao lado. **Quem lê** é só este agente, no modo cadernos; ele não grava no caderno. **Quem apaga** é o `write40`, depois de conferir que a lista do L4 tem cada sugestão e cada reavaliação da rodada e que o caderno ainda tem as anotações lidas. Se a gravação ou a conferência falhar, os dois ficam e o passo falha; se um caderno mudou no meio, nenhum é apagado; se só o apagar de um falhar, a mensagem diz qual ficou. Anotação que não virou sugestão também sai, porque está no recibo da rodada. Uma anotação de importância `none` serve à camada e não vai ao modelo. Caderno que existe e não se lê derruba a rodada, com o caminho na mensagem.

**Sugestão.** Uma proposta de mudança no L4, com prioridade `must`, `should`, `could` ou `wont`. Só nasce de um relato `moduleGap` + `verified`, ou de uma ideia sem relato. *Não é* decisão: a decisão fica no histórico.

**Origem (`origins`).** A sugestão nascida de anotações guarda, na lista do L4, a camada (1 ou 2) e o `where` de cada anotação do assunto, sem repetição e na ordem das anotações. Quem lê é o New Release do L1, para refazer os casos por trás dela: o caderno já foi apagado. Sugestão do modo ideias não tem o campo; uma contribuição sem ele não apaga o que havia; a tela não mostra.

**Obrigatória (`must`).** Uma definição só, nos dois modos: algo que a pessoa pediu no pedido não funciona, ou sai errado, sem a mudança. No modo ideias um `must` vem com `basis: request`, e `essential` é no máximo `should`. A importância de uma anotação é a opinião de uma camada, não a resposta. A regra está no prompt e no esquema; o código não a confere.

**Item da análise.** O que a análise do próprio agente escreve: uma sugestão por item da lista do modelo (modo ideias) ou por assunto que virou sugestão (modo cadernos), com `key` (o tema em lowerCamel), `priority`, `basis` quando há, a mudança proposta e a referência do recibo, pelo caminho de ideia (`upsertIdea`). Não cria relato `unclassified` (l4_p4_371). A mesma `key` em duas rodadas dá uma sugestão só, e uma sugestão `dismissed` ou `implemented` não volta a `proposed`. O contexto mostra uma linha por sugestão já gravada (`key`, título, prioridade, situação). Ela não tem relato, então uma `must` dessas **é elegível automática** (l4_p4_408).

**Elegível automático.** Sugestão `must`, não descartada nem implementada; se tem relatos, todos `moduleGap` + `verified`. Só as elegíveis da base vigente viram linha no pedido. A rodada conta e diz as que ficaram de fora por base velha. Valem as do próprio agente (sem relato) e as que outro produtor mediu.

**Histórico.** As decisões sobre cada sugestão (escolhida, descartada, reaberta, calculada, implementada), com quem, quando e a origem (`human` ou `automatic`). Descartar só existe pela tela do New Release, com a pessoa logada como autora. Uma análise nova não reabre o que foi descartado. Uma escolha `automatic` marca que o módulo já usou a sua única vez automática (`"improve": "must"` no `agentNewReleasePrompt`).

**Produtor.** Quem escreve relatos no `improve.defs.ts`: este agente (só os itens da análise vão como ideia, sem relato) e agentes de outras camadas, como o do backend, pela função `writeImproveContribution` (`solution/improve/store.ts`).

## 3. Os passos

Modo ideias: `entry10 → context10 → research20 → moscow30 → write40`. Modo cadernos: `entry10 → context10 → notes25 → write40`.

| passo | o que faz | código ou modelo |
|---|---|---|
| `entry10` | confere o comando e que o módulo existe | código |
| `context10` | monta o contexto: pedido original, os pedidos seguintes do módulo (`laterRequests`, logo depois dele; vale o mais novo), L4 inteiro (jornadas com o texto dos passos e do resultado), relatos, decisões e uma linha por sugestão já gravada; no modo cadernos, guarda os números das anotações vistas | código |
| `research20` | (ideias) lê o pedido original, os seguintes do módulo (`laterRequests`; vale o mais novo) e a direção; notas curtas, em inglês e sem nome de produto, sobre o que sistemas desse tipo costumam ter; pede busca na web (o pedido não prova que houve busca: a plataforma só liga a busca se o modelo da vez a aceita) | modelo |
| `moscow30` | (ideias) compara pedido, notas e módulo; devolve até 10 sugestões com prioridade | modelo |
| `notes25` | (cadernos) junta as anotações por assunto, mede cada um contra o L4 e o pedido (`alreadyInL4`, `notL4` ou `suggestion`) e reavalia as sugestões abertas; não grava nada. Sem anotação e sem sugestão a reavaliar, conclui sem modelo. Quando dois trechos do L4 se contradizem, fica o mais próximo do pedido (l4_p4_412) | modelo |
| `write40` | grava a análise, grava as sugestões no `improve.defs.ts` e escreve o pedido a partir das elegíveis | código |

**Conferência no modo ideias:** nenhuma sobre o conteúdo da lista, nem reparo: o limite de 10 é só o esquema, a citação do pedido (`requestQuote`) é só um campo que ninguém compara com o pedido, e a regra de prioridade é uma frase do prompt. O que existe é a leitura do formato (`moscow30/gate.ts`): resposta que não é uma lista de sugestões legível reprova a tarefa e nada é gravado; lista vazia vale.

**Conferência no modo cadernos** (`notes25/subjects.ts`): toda anotação sai em algum assunto; o trecho citado como já dito existe no L4 enviado; a sugestão tem `key`, título, mudança e prioridade; assunto sem anotação de origem é descartado. Há um reparo só; o que ainda falhar vira uma sugestão `could` com o texto da anotação, nunca `must`.

**O que o modo cadernos muda numa sugestão que já existe:** só mexe em sugestão que ninguém tocou (sem entrada no histórico). A reavaliada que não se sustenta vira `wont` com o motivo; a que se sustenta passa à base vigente. A reavaliação muda **só a sugestão**: o relato é o que a camada viu e não é reescrito. Assunto que cai numa sugestão já decidida não é gravado, e o traço do `write40` diz quantos foram e as chaves.

## 4. O que o agente não faz, e de quem é

- Não mede se uma falta existe. Quem mede é o produtor que relata.
- Não fecha nem apaga relato que deixou de valer. O modo cadernos só reavalia a sugestão aberta.
- Não descarta sugestão: só a pessoa, pela tela.
- Não edita o L4: é o `agentNewReleasePrompt`, com o pedido que este agente escreve.
- Não distingue "L4 ambíguo" de outra observação no formato do `improve.defs.ts`: a origem fica no recibo da rodada.
- A tela do New Release lista sugestões. Relato sem sugestão fica no arquivo e não aparece para ninguém.
