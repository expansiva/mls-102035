# agentReviewSolution: o que o agente é, para quem não leu o código

Conferido contra `mls-102035@d032f08a` (15/12/2026), a partir de `docs/flow.json`, dos `readme.md` dos passos, de `agentReviewSolution.ts`, de `helpers/reviewByModule.ts` e de `steps/review20/` (código e prompt). Os passos `reconcile30`, `validate40`, `correction45` e `finalize50` foram conferidos pelo `flow.json` e pelos `readme.md`, não linha a linha. Documentação para pessoas e para agentes de outras filas. **Nenhum código lê este arquivo.**

Regra de manutenção: o commit que muda um passo, um prompt, uma conferência ou um tipo deste agente muda também este arquivo, ou diz na mensagem "skill sem mudança" e por quê.

## 1. O que recebe e o que escreve

**Recebe:** o módulo, o caminho da versão de base selada (`l4/<módulo>/pipeline/releases/<base>/l4`), o caminho da versão em edição (`l4/<módulo>/tobe/plan`) e o pedido que originou a mudança. Pela tela, recebe também a revisão esperada. Há uma forma curta, `@@agentReviewSolution <módulo>`: o agente acha sozinho a mudança ativa e a revisão selada ativa, usa o pedido gravado nela e recusa (`review.no_active_change`, `review.no_sealed_revision`, `review.no_request_text`) se faltar algum. Se a mudança ativa tem um pedido do Improve aberto (`@@agentNewReleasePrompt {"improve":[…]}`), a forma curta **só lê** o módulo: revisão já selada e ativa, ou já seguida por outra, segue; mais de um pedido, selo ambíguo, sem selo, ou selada e não ativada (`pending`) recusa com `review.improve_unsealed` e diz o que falta (l4_p4_508). Não lê a tarefa nem sela. Sem pedido do Improve, nada muda. O pedido entra na revisão **como está gravado**, sem cortar espaços nem a quebra de linha final (o texto do Improve termina em uma), e é comparado byte a byte com a revisão selada (l4_p4_432). Na entrada, o inventário de `tobe/plan` ignora `catalog.defs.ts` e `improve.defs.ts`: não são artefatos de negócio.

**Escreve:** uma **revisão de saída** em `l4/<módulo>/pipeline/changes/<mudança>/revisions/<review-…>/l4`, e devolve o caminho dela. Antes do último passo, os rascunhos ficam só no estado privado da tarefa.

| o que sai | quem lê depois |
|---|---|
| a revisão de saída | `agentPlannerL4 /candidate <caminho>` (calcula o esforço) e `/adopt` (torna ativa) |

O L4 vigente e a versão em edição **não são alterados** por este agente.

## 2. Os conceitos

**Base selada.** A cópia imutável do L4 antes da mudança. É a referência da revisão.

**Candidata selada.** A versão editada pelo `agentNewReleasePrompt`, congelada numa revisão. A revisão lê esta cópia, não a pasta `tobe/plan` viva.

**Proposta.** Trocas de valores simples (`replace` de uma folha escalar existente) ou um pedido de esclarecimento. Cada troca diz a base: `base-unchanged` (o valor ainda é o da base) ou `refine-candidate-edit` (o campo já foi editado pela candidata; só se troca com o valor atual exato e uma razão). Adicionar ou remover não é proposta: vira esclarecimento. *Não é* uma reescrita do L4.

**Contexto de validação congelado.** Os catálogos da plataforma, o plano da ontologia e o registro de módulos, lidos uma vez na entrada. Todas as conferências usam essa cópia, não o disco no momento.

**Correção dirigida.** Quando a validação reprova um valor, o código pode devolver exatamente aquele valor ao que estava na base. Sem modelo, no máximo três tentativas. *Não é* um reparo pelo modelo.

**Saídas possíveis.** Pronta, esclarecimento, não suportada ou inválida. Revisão ativa ausente ou vencida é recusa, não reescrita.

## 3. Os passos

| passo | o que faz | código ou modelo |
|---|---|---|
| `entry10` | confere projeto, módulo, base, mudança, revisão e os hashes; congela o contexto de validação | código |
| `review20` | se a candidata já difere da base (o caso normal depois do New Release), registra essa diferença como proposta, sem modelo; só quando candidata e base são iguais faz uma chamada estruturada que propõe trocas ou pede esclarecimento, sem nova tentativa automática | código; modelo (uma chamada) só se não há diferença |
| `reconcile30` | roda só as conferências de dependência demonstráveis; não altera a proposta | código |
| `validate40` | valida o rascunho com o contexto congelado e classifica o resultado | código |
| `correction45` | devolve à base o valor exato que reprovou, quando isso é seguro | código |
| `finalize50` | refaz a validação, relê a revisão imutável e a base, confere que nada mudou byte a byte, confirma uma marca autoritativa e publica a revisão de saída com permissão; se uma tentativa já foi publicada, só a repete | código |

Por isso, na cadeia sem tela, a revisão quase sempre roda sem chamada de modelo (README do `agentPlannerL4`).

## 4. O que o agente não faz, e de quem é

- Não edita o L4 a partir do pedido: é o `agentNewReleasePrompt`.
- Não calcula esforço, não adota e não aplica: são os comandos `/candidate`, `/adopt` e `/apply` do `agentPlannerL4`.
- Não dispara planejador nem materializador.
- Não declara a mudança aceita nem a versão concluída.
- Não inventa dependência: o que não consegue demonstrar vira esclarecimento ou "não suportada".
