# agentNewReleasePrompt: o que o agente é, para quem não leu o código

Conferido contra `mls-102035@3065ce90` (14/12/2026). Documentação para pessoas e para agentes de outras filas. **Nenhum código lê este arquivo.**

Regra de manutenção: o commit que muda um passo, um prompt, uma conferência ou um tipo deste agente muda também este arquivo, ou diz na mensagem "skill sem mudança" e por quê.

## 1. O que recebe e o que escreve

**Recebe:** `{"moduleName": "...", "request": "..."}`. O pedido é texto livre de quem quer mudar um módulo pronto. Lê o L4 vigente do módulo.

**Forma do Improve (l4_p4_374):** `{"moduleName": "...", "improve": ["<id da sugestão>", ...]}`, sem `request` (junto dele é recusado; 1 a 50 ids). O agente monta o texto com o mesmo `buildImproveRequest` da tela, seleciona no store os ids que faltam (origem `human`, ator = quem mandou) e **recusa** se o store já seleciona outro id (`improve.selection_differs`). Antes de qualquer passo grava os recibos que a tela grava (revisão do pedido, vínculo de origem `human`, reserva da tentativa) e, no `entry10`, a tarefa do pedido. O `improveRef` fica na memória da tarefa. No `write50`, se a gravação escreveu arquivo, a revisão pós-prompt é selada ali, a partir do módulo (o recibo da operação desta tarefa), e a resposta traz `changeId` e `revisionId`. Gravação que não escreve nada não sela. Sem `improve`, nada disso acontece e o pedido em texto livre segue como sempre. A forma curta de `@@agentReviewSolution` só lê esse selo; não sela.

**Todas as `must`, uma vez (l4_p4_408):** `{"moduleName": "...", "improve": "must"}`. Qualquer outro texto em `improve` é recusado. Conferido em 22/12/2026.

- **Quais:** todas as elegíveis automáticas (`must`, não descartada nem implementada; se tem relatos, todos `moduleGap` + `verified`) gravadas na base vigente. Vão num pedido só; ninguém escolhe a dedo.
- **Uma vez por módulo:** se o histórico já tem uma escolha (`selected`) de origem `automatic`, recusa (`improve.must_already_used`, com a data); repetir é por id. A tentativa conta mesmo que o resto falhe depois da escolha. O `/rebuild all` do L4 apaga o histórico, e o módulo ganha a vez de novo.
- **Nenhuma elegível:** recusa (`improve.must_none`, dizendo quantas elegíveis há em base antiga) sem gastar a vez.
- **Gravação:** uma entrada `selected` de origem `automatic` por id, inclusive para a que uma pessoa já tinha escolhido. Escolha aberta de sugestão fora dessa lista recusa (`improve.selection_differs`) antes de gravar.
- Daí em diante é o caminho dos ids; o vínculo da rodada continua de origem `human`.

**Escreve:**

| arquivo | o que guarda | quem lê depois |
|---|---|---|
| `l4/<módulo>/tobe/plan/` | a versão em edição: uma cópia do L4 com a mudança aplicada. Def cujo valor é o do módulo fica com o texto do módulo; def alterado ou novo ganha `// createdAt` (a data do vizinho copiado sai) | `agentReviewSolution`, `agentPlannerL4 /candidate`, a tela do New Release |
| `l4/<módulo>/pipeline/changes/<mudança>/revisions/<revisão>/l4` | a mudança ativa e a revisão selada, cópia imutável da versão em edição | `agentReviewSolution`, `agentPlannerL4 /adopt` e `/apply` |
| `l4/<módulo>/pipeline/newReleasePrompt.json` | o relato: a triagem, o que mudou, as conferências, as chamadas | diagnóstico e a tela |
| `l4/<módulo>/pipeline/newReleasePrompt-review.json` | só em módulo com `assumptions`: a versão que a próxima chamada lê e, depois da releitura, a versão lida e os achados | `review45`, `gate40` e `assumptions46` |

**Releitura depois da edição (l4_p4_417).** Num módulo que tem `assumptions`, quando a edição muda algum arquivo, o L4 editado é relido contra os pedidos, com o pedido novo já entre os `laterRequests`, nas duas chamadas do NS5 (`solution/reviewReading.ts`, com os prompts e esquemas do `review72` e do `assumptions74`):

1. **Achados (`review45`).** A chamada do `review72`, e neste passo cada achado diz também `fromLatest`: o pedido novo é o que o causa. Conta o achado com ao menos um lugar (`ref`) que é novo ou mudou de conteúdo com este pedido, **ou** com `fromLatest` verdadeiro (é o que pega o que uma remoção deixa para trás). Os outros vão só ao relato. Os que contam voltam **uma vez** à edição, um reparo por tipo de `changeIn` (o mesmo do `gate40`), que lê como pedido o original e os seguintes (vale o mais novo) e os outros lugares, com o conteúdo, como o que fica. Depois o L4 é conferido. **Não há segunda leitura de achados.**
2. **Suposições (`assumptions46`).** A chamada do `assumptions74`, sobre a versão que vai ser gravada. As suposições do módulo passam a ser as desta resposta, e o que ela diz que continua aberto (`stillOpen`) é aviso no relato e na resposta. Também são aviso: achado que conta e não tem onde mudar, e o de um tipo cujo reparo foi recusado.

**Nada recusa o pedido por causa disto.** Chamada de achados que falha avisa e as suposições são lidas assim mesmo. Chamada de suposições que falha grava a versão, mantém as suposições que o módulo tinha, e o que voltou à edição vira aviso. Reparo que não é aceito, ou que a conferência não aceita, grava a versão que foi lida, com aviso. Cada uma das duas chamadas tem uma retentativa, como no NS5, para chamada que falha ou resposta sem a lista; os avisos acima são de quando a retentativa também falha.

**Pedidos seguintes (l4_p4_417).** Quando o `write50` grava uma mudança num módulo que tem `assumptions` no `module.defs.ts` (lista vazia conta), ele acrescenta `{changeId, at, text}` a `laterRequests` na versão em edição: na ordem, com a data ISO e o texto recebido (o do Improve já montado). O `sourcePrompt` não muda. Pedido que não grava nada não entra. Módulo sem `assumptions` fica como antes. O campo anda com o arquivo no `/apply` e na volta atrás. Quem lê: a releitura do L4 e o contexto do Improve.

O L4 vigente (`l4/<módulo>/*.defs.ts`) **não é tocado** por este agente. Ele só muda quando a revisão é aplicada (`agentPlannerL4 /apply` ou o botão da tela).

## 2. Os conceitos

**Versão em edição (`tobe/plan`).** Cópia do L4 onde a mudança é escrita. Se a pasta já existe, o agente a reaproveita em vez de copiar de novo. *Não é* o módulo vigente. Atenção: quando a triagem recusa o pedido, a pasta fica no disco; a limpeza só acontece quando a gravação falha.

**Triagem.** A primeira chamada de modelo: decide se o pedido é válido, se precisa de uma pergunta, e quais tipos de artefato pode mudar (jornadas, ontologia, regras, acessos, processos, integração). Também devolve a intenção, os ids alvo, as marcas mecânicas, os ids novos que outra edição vai citar e as suposições. Só recusa o pedido que não tem caminho na especificação: vazio, fora do módulo (pergunta geral, infraestrutura, publicação) ou já satisfeito (e então diz qual item o satisfaz). Pedido curto ("um campo nome") **não** é recusado por vago: acrescenta com o padrão mais provável e anota a suposição. A pergunta ao dono só sai quando aplicar o pedido pode quebrar o módulo ou os dados (apagar ou renomear o que existe, mudar tipo, tirar acesso de ator que usa) ou quando ele contradiz uma regra do índice. Recusa ou pergunta encerra a tarefa sem editar nada.

**Arquivo novo.** O id que a triagem lista como novo só vira arquivo pela regra dos ids novos, que diz de que tipo ele é (hoje, a jornada declarada em jornadas); citado também nos alvos, não vira arquivo em outro tipo. Uma jornada nova não é pedida à ontologia como entidade, e um campo ou uma transição novos não são arquivo. Se mesmo assim o modelo manda criar, numa edição, o id que outro tipo do mesmo pedido declara, só essa operação sai: o relato diz o id e o dono, e as outras valem. Se o dono não está entre os tipos do pedido, a resposta é recusada e a recusa diz de quem é o id.

**Edição mecânica.** A parte da mudança que o código aplica sozinho, sem modelo. O que sobra vai ao modelo, uma chamada por tipo de artefato.

**Conferência.** Cada tipo de artefato mudado passa pela mesma conferência do NS5, mais uma conferência entre artefatos. Reprovado, há um reparo por tipo. Segunda reprovação: nada é gravado. Na integração, a linha de `maps` que a mudança cria ou reescreve sem origem (`from` vazio) precisa dizer em `whenMissing` o que o módulo faz sem o dado; a linha que o módulo já tinha não é cobrada. A linha nova de um campo opcional sem origem não diz nada: o código a retira e diz isso no relato. O evento que sai pode listar em `carries` os campos que leva, todos do registro de `on`. Numa integração que a mudança editou, o caminho curto `<Entidade>.<nome>` de `carries` ou de `maps` que só pode ser um campo é completado pelo código antes da conferência, como na geração.

**Pedido.** O texto que entra. Pode vir de uma pessoa ou do arquivo que o `agentImproveSolution` escreve. O agente completa o que o pedido não diz com o padrão mais provável e anota a suposição; por isso quem escreve o pedido deve dizer a regra tocada e o lugar exato, se quer exatamente aquilo.

## 3. Os passos

| passo | o que faz | código ou modelo |
|---|---|---|
| `entry10` | recusa se há aplicação em andamento; aponta a rodada para a versão em edição; cria `tobe/plan` se não existe | código |
| `index10` | monta um índice compacto do módulo para a triagem | código |
| `triage20` | decide o que o pedido pode mudar, ou para | modelo |
| `edit30` | aplica as edições mecânicas e pede ao modelo o resto, um tipo por vez | código e modelo |
| `gate40` | confere cada tipo mudado e o conjunto; um reparo por tipo | código, e modelo só no reparo |
| `review45` | só em módulo com `assumptions`: relê o L4 editado contra o pedido, com a chamada de achados do `review72` do NS5, e manda os que contam uma vez ao reparo do `gate40` | modelo |
| `assumptions46` | só em módulo com `assumptions`: depois do `review45` e dos reparos, a chamada do `assumptions74`: suposições e o que continua aberto | modelo |
| `write50` | grava a versão em edição, a revisão selada e o relato, só depois de a conferência passar; se a gravação falha ou nada é gravado, descarta a mudança (apaga `tobe/plan`). Pedido do Improve por comando (`improveRef`) sela a revisão a partir do módulo quando grava arquivo | código |

## 4. O que o agente não faz, e de quem é

- Não aplica a mudança ao módulo vigente: é o `/apply` do `agentPlannerL4` ou a tela.
- Não faz a revisão da revisão selada: é o `agentReviewSolution`. A releitura do `review45` e do `assumptions46` só compara o L4 editado com os pedidos.
- Não calcula esforço nem chama L2 e L1: é o `agentPlannerL4`.
- Não cria módulo novo: é o `agentNewSolution5`.
- Não decide o que deve mudar: recebe o pedido pronto. Quem sugere é o `agentImproveSolution` ou uma pessoa.
- Recusa pedido novo enquanto houver uma aplicação em andamento (`new-release.application_active`).

A sequência completa sem tela está no `README.md` do `agentPlannerL4` ("The chain with no screen").
