# agentImproveSolution: o que o agente é, para quem não leu o código

Conferido contra `mls-102035@3065ce90` (14/12/2026). Documentação para pessoas e para agentes de outras filas. **Nenhum código lê este arquivo.**

Regra de manutenção: o commit que muda um passo, um prompt, uma conferência ou um tipo deste agente muda também este arquivo, ou diz na mensagem "skill sem mudança" e por quê.

## 1. O que recebe e o que escreve

**Recebe:** `{"moduleName": "...", "direction": "..."}`. A direção é opcional (até 2000 caracteres; qualquer outra chave é recusada); sem ela vale "deixar o módulo completo". Lê o L4 vigente do módulo, nunca a versão em edição, e o arquivo `improve.defs.ts` que já existir.

**Escreve:**

| arquivo | o que guarda | quem lê depois |
|---|---|---|
| `l4/<módulo>/pipeline/improve/<rodada>.json` | a análise como saiu do modelo, e qual modelo respondeu | diagnóstico |
| `l4/<módulo>/pipeline/improve/<rodada>.request.txt` | o pedido para o New Release, uma linha por sugestão obrigatória elegível; **vazio (0 byte) quando não há nenhuma** | quem envia ao `agentNewReleasePrompt` |
| `l4/<módulo>/improve.defs.ts` | relatos, sugestões e histórico de decisões do módulo | este agente, a aba Improve do New Release, outros produtores |

O agente **não muda o L4 e não chama o New Release**. Enviar o pedido é outro envio, feito por quem opera.

## 2. Os conceitos

**Relato (`report`).** Um fato observado sobre o módulo, por um autor (`source.producer`). Identidade: módulo + requisito + alvo + causa. O mesmo relato visto de novo troca o texto e junta as evidências, não duplica. *Não é* uma sugestão e *não é* um pedido de mudança.

**As duas marcas do relato.** Classe: `moduleGap` (falta na definição do módulo), `generatorDefect` (defeito de gerador, exige dono) ou `unclassified`. Medida: `verified`, `blocked`, `notMeasured` ou `contradicted`. As marcas são a palavra de quem escreve: **o agente não reconfere se a falta existe.**

**Sugestão.** Uma proposta de mudança no L4, com prioridade `must`, `should`, `could` ou `wont`. Só nasce de um relato `moduleGap` + `verified`, ou de uma ideia sem relato. *Não é* decisão: a decisão fica no histórico.

**Item da análise.** O que a análise do próprio agente escreve: uma sugestão por item da lista do modelo, com `key` (o tema em lowerCamel), `priority`, `basis` (`request`, `essential` ou `idea`), a mudança proposta e a referência do recibo, pelo caminho de ideia (`upsertIdea`). Não cria mais relato `unclassified` (l4_p4_371). A mesma `key` em duas rodadas dá uma sugestão só, e uma sugestão `dismissed` ou `implemented` não volta a `proposed`. O contexto mostra uma linha por sugestão já gravada (`key`, título, prioridade, situação). Esta sugestão não vem de relato verificado, então **não é elegível automática** e não entra no pedido.

**Elegível automático.** Sugestão `must`, não descartada nem implementada, com todos os relatos `moduleGap` + `verified`. Só as elegíveis da base vigente viram linha no pedido. A rodada conta e diz as que ficaram de fora por base velha. Na prática, o pedido só tem linha quando **outro produtor** mediu uma falta; a lista do modelo sozinha não põe nada.

**Histórico.** As decisões sobre cada sugestão (escolhida, descartada, reaberta, calculada, implementada), com quem e quando. Descartar só existe pela tela do New Release, com a pessoa logada como autora. Uma análise nova não reabre o que foi descartado.

**Produtor.** Quem escreve relatos no `improve.defs.ts`: este agente (só os itens da análise vão como ideia, sem relato) e agentes de outras camadas, como o do backend, pela função `writeImproveContribution` (`solution/improve/store.ts`).

## 3. Os passos

| passo | o que faz | código ou modelo |
|---|---|---|
| `entry10` | confere o comando e que o módulo existe | código |
| `context10` | monta o contexto: pedido original, L4 inteiro, jornadas resumidas, relatos, decisões e uma linha por sugestão já gravada | código |
| `research20` | notas curtas, em inglês e sem nome de produto, sobre o que sistemas desse tipo costumam ter; pede busca na web (o pedido não prova que houve busca: a plataforma só liga a busca se o modelo da vez a aceita) | modelo |
| `moscow30` | compara pedido, notas e módulo; devolve até 10 sugestões com prioridade | modelo |
| `write40` | grava a análise, grava cada item como sugestão no `improve.defs.ts` e escreve o pedido a partir dos elegíveis | código |

Não há conferência do conteúdo da lista do modelo, nem reparo: o limite de 10 é só o esquema, a citação do pedido (`requestQuote`) é só um campo que ninguém compara com o pedido, e a regra de prioridade é uma frase do prompt. O que existe é a leitura do formato (`moscow30/gate.ts`): resposta que não é uma lista de sugestões legível reprova a tarefa e nada é gravado; lista vazia vale.

## 4. O que o agente não faz, e de quem é

- Não mede se uma falta existe. Quem mede é o produtor que relata.
- Não fecha nem apaga relato que deixou de valer. Hoje nada faz isso.
- Não descarta sugestão: só a pessoa, pela tela.
- Não edita o L4: é o `agentNewReleasePrompt`, com o pedido que este agente escreve.
- Não distingue "L4 ambíguo" de outra observação: o formato não tem essa marca.
- A tela do New Release lista sugestões. Relato sem sugestão fica no arquivo e não aparece para ninguém.
