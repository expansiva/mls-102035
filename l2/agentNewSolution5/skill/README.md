# agentNewSolution5 (NS5): o que o agente é, para quem não leu o código

Conferido contra `mls-102035@13b5badc` (21/12/2026). Este arquivo é documentação para pessoas e para agentes de outras filas. **Nenhum código o lê.** O que o modelo lê fica em `skills/` e em `steps/<passo>/prompt.md`.

Regra de manutenção: o commit que muda um passo, um prompt, uma conferência ou um tipo deste agente muda também este arquivo, ou diz na mensagem "skill sem mudança" e por quê.

## 1. O que recebe e o que escreve

**Recebe:** o pedido em texto do dono do módulo (`sourcePrompt`) e, opcional, o nome do módulo. Lê também os catálogos da plataforma em `mls-102034/l4/ontology/` e, quando existem, os atores e os módulos irmãos da organização.

**Comandos:**

| comando | o que faz |
|---|---|
| `@@newSolution5 <pedido> /module <nome>` | gera o módulo com esse nome de pasta; sem `/module`, o `module10` propõe o nome |
| `/fast` | não para nas âncoras de esclarecimento (hoje nenhuma tem tela) e aprova cada passo |
| `@@newSolution5 /rebuild all <módulo>` | apaga o módulo (`l4`, `l2`, `l1`, `l5`, o registro dele na organização) e gera de novo; os vizinhos ficam; confere que não sobrou arquivo (se sobrou, para com o caminho) e a mensagem do `module10` diz quantos havia por nível; onde o programa sabe apagar pasta, as pastas vazias do módulo em `l1`, `l2` e `l4` saem também |
| `@@newSolution5 /resume <módulo>` | continua uma rodada que parou, sobre o L4 que está no disco (`l4_p4_426`) |

Um módulo que já existe é recusado sem `/rebuild all`, e nada muda.

**Retomada (`/resume`).** Não leva texto de pedido nem `/rebuild all`; o `/fast` é o que está no `pipeline.json`. Recusa sem tocar em nada: módulo que não existe, sem `pipeline.json` do NS5, `complete`, sem o `module10` aprovado ou sem passo por rodar. Rodam os passos não aprovados e os que dependem deles (falha no `access60` com `rules40` aprovado: `access60`, `integration70` e o que vem depois; `rules40` fica). O rascunho de quem vai rodar é apagado, menos o do passo que falhou, que volta ao modelo como rascunho atual. `pipeline.json` e o relato da rodada guardam `resumedFrom`. A rodada retomada pode misturar dois geradores: **rodada que vale para a régua é sempre inteira.**

**Escreve o L4 do módulo**, em `l4/<módulo>/`:

| arquivo | o que guarda | quem lê depois |
|---|---|---|
| `module.defs.ts` | nome, idioma, o pedido original e as suposições do desenho (`assumptions`, do `assumptions74`, e no New Release do `assumptions46`: cada uma com os lugares do L4 que a dizem). Num módulo com suposições, o New Release acrescenta `laterRequests` (os pedidos seguintes, com `changeId` e data); `sourcePrompt` não muda. Guarda também `research`, a pesquisa do `operation15` (como o pedido funciona, o que o mercado teria a mais e ninguém pediu, e as fontes): é complemento, o `sourcePrompt` vale | todos os passos seguintes; o Improve; o New Release; as suposições são para o cliente confirmar |
| `journeys/<id>.defs.ts` + `journeys/index.defs.ts` | as jornadas: o que cada ator faz; no fim do índice, as de onboarding (`aboutModule` e `gettingStarted<Entidade>`) | planejador do L2 (menu e necessidades), New Release, Improve |
| `ontology/<Entidade>.defs.ts` + `ontology/index.defs.ts` (a lista de entidades e de ligações) | entidades, campos, relacionamentos, capacidades, estados | planejador do L2, agentes do L1 (backend), New Release |
| `rules.defs.ts` | as regras, um nome e uma frase cada | L1 (implementa a regra), New Release |
| `workflows.defs.ts` | processos que andam sozinhos ou por tempo | L1, New Release |
| `access.defs.ts` | quem pode o quê e o que vê | L2 e L1 (autorização), New Release |
| `integration.defs.ts` | o que entra e sai do módulo, sistemas de fora. Num evento que sai, `carries` lista os campos do registro que outro módulo pode usar; sem a lista, vale o registro inteiro. Numa chegada de módulo irmão, `maps` diz campo a campo de onde vem cada valor; quando o produtor não tem o dado, `whenMissing` diz o que este módulo faz sem ele (valor fixo, calculado, uma pessoa completa depois, ou o registro começa sem) | L1, New Release |
| `l4/<outro módulo>/tobe/integration/<este>--<evento>.defs.ts` | pedido a um módulo irmão que ainda não publica um evento que este módulo espera (conferência I11) | o NS5 daquele módulo, o New Release |
| `pipeline/operation.md` | como o pedido funciona no dia a dia, com as fontes (ou por que o passo foi pulado) | pessoas; os passos leem o rascunho `operation15-draft.json` |
| `pipeline/*.json` | rascunho de cada passo, estado e recibo da rodada | só diagnóstico; não é fonte. A pasta inteira é apagada quando a rodada passa |

Cada arquivo guarda só o que é dele e cita o resto **por id**: nada de cópia de regra, de texto de história ou de referência a tela e operação.

O que o sistema ajusta sozinho na resposta do modelo fica gravado em `pipeline.json`, em `steps.<passo>.normalizations`. Fora da ontologia, o código também arruma só a forma (l4_p4_425): id fora de lowerCamel; campo que o tipo do passo da jornada não leva; jornada ou entidade num alerta; `entityRef`/`effect` de tarefa diferentes da primeira entrada; regra escrita duas vezes com a mesma frase; lista que mostra todos os campos (vira o registro inteiro); `generated` em ajuste não secreto; linha de `maps` repetida. Na ontologia, o que é só de forma (grafia de um id, cardinalidade, coluna da chave que o plano declarou, índice, chave que sobra) o código conserta antes da conferência, e o nome de exibição que a entidade não criou é escolhido pelo código entre os campos que ela tem; o que é de sentido volta ao modelo (l4_p4_422). Um erro que só aparece com todas as entidades juntas, mas é de uma entidade só, volta a ela enquanto houver volta de conserto; acabadas as voltas, se o único erro é a falta da coluna `status`, o código a escreve a partir dos estados da entidade, com o código do estado no lugar do nome que faltar, e o passo avisa (l4_p4_435).

Não escreve o `pool/` (é do `agentPlannerL4`), nem L2, nem L1.

## 2. Os conceitos

Cada entrada: o que é, o que não é, quem escreve, quem lê por código e quem lê por modelo.

**Jornada.** O que uma pessoa faz para chegar a um resultado: um ator, um objetivo, passos. *Não é* tela. Cada cadastro que alguém precisa manter, e que nenhuma outra jornada cria, tem a sua jornada: localizar, cadastrar, corrigir e tirar de uso; quando o cadastro decide preço, limite ou pessoas, ele fica com quem responde pelo dinheiro ou pela equipe. O que se abre por engano tem saída (corrigir, cancelar ou tirar de uso), e a jornada diz o que acontece quando já há algo dentro: se ainda pode ser cancelado e o que vira o conteúdo. Um registro que fica aberto entre uma visita e outra tem, para cada ator que trabalha nele, o caminho de voltar a ele, sem depender de tê-lo acabado de começar. Escreve: `journeys20` (modelo), com o pedido, a descrição do `operation15` e os atores, antes de existir ontologia. Lê por código: o planejador do L2 (as gravações de cada página saem dos passos `act`), o `judge35`, o `finalize80`. Lê por modelo: os passos seguintes do NS5 e o Improve.

**Jornada de onboarding.** O que a pessoa lê antes de confirmar o módulo e de começar a usá-lo. `aboutModule` só tem passos `explain`; cada `gettingStarted<Entidade>` é de um cadastro inicial, todos os passos com essa entidade: `explain` e, quando o cadastro se faz ali, um `act` de criar. Havendo ator interno, a primeira depois de `aboutModule` é `gettingStartedPeople`, só com `explain`: quem dá cada perfil e como se tira (o acesso é dado na organização, pela equipe da pessoa, fora do módulo). Escreve: `onboarding75` (modelo), depois do L4 pronto. O formato é o da jornada de negócio.

**Passo de jornada.** Tem um tipo: `locate`, `inspect`, `act`, `decide`, `handoff`, `explain`. Só `act` grava, e diz o efeito: `create`, `update` ou `transition`. `explain` só explica, não lê nem grava. *Não é* uma operação do backend.

**Entidade.** Uma coisa do negócio que o módulo guarda. A chamada da entidade pede os campos numa lista plana, com o caminho no `id`; o código remonta a árvore e o arquivo continua com `record.fields` aninhado. Um campo pode ser um grupo de campos, até três níveis de grupo; no quarto nível só há campo simples. Três formas: `role`, um papel sobre um cadastro mestre da plataforma (pessoa, veículo, produto), que guarda só o ramo `details.<módulo>` (pessoa e empresa são sempre `role`; produto e serviço quando existem fora do módulo; local e ativo só quando o pedido os trata como cadastro compartilhado; o que o módulo opera e cujo estado ele move é `entity`); `entity`, uma tabela do próprio módulo (`core`, `event` ou `supporting`); e `external`, um registro que mora fora do módulo, identificado por um id do catálogo de conexões, sem tabela local. Escreve: `ontology30`. Um valor, preço, quantidade ou desconto que não faz sentido abaixo de zero tem `min: 0`; o que se conta em unidades inteiras é `integer`, com `min: 1` quando zero não faz sentido, e quando se aceita fração a descrição diz.

**Capacidade.** A função de acesso aos dados de uma entidade. O identificador vem de um catálogo fechado da plataforma: `mdm.defs.ts` (cadastro mestre), `tdm.defs.ts` (tabela do módulo, 18 ids como `read.byId`, `locate.byColumn`, `listByForeignKey`, `create`, `update`) e `ddm.defs.ts` (o que é recalculado). O catálogo diz o que cada id promete e se a plataforma já entrega. O NS5 escolhe os ids e escreve uma frase por entidade, que diz o que a capacidade traz ou muda (na leitura, quais registros e por qual filtro; na escrita, em que situação) e só depois quem usa; a conferência recusa id fora do catálogo (`NS5_ONTOLOGY_CAPABILITY_UNKNOWN`). O módulo pode ter capacidade própria, com o nome do módulo na frente. ***Não é* a lista do que a pessoa faz** (isso são as jornadas) e *não diz* quem pode usar (isso são os acessos). O código das camadas seguintes lê o id; a frase é para leitura.

**`writer`.** Quem grava a entidade: `journey` (um ato de jornada), `crud` (cadastro de referência, cuja jornada só cadastra, corrige e tira de uso) ou `inbound` (chega de fora). Também conta o filho gravado junto com o pai e o cadastro mestre anexado por um ato de criar. É o que a conferência I10 usa para garantir que toda entidade tem quem a grave.

**Campo `derived` e `filledBy`.** `derived: true` é valor calculado ao ler, nunca guardado; a descrição diz a conta. `filledBy` diz quem grava um valor guardado: `platform` é a plataforma (campos copiados do papel, como `subtype` e `status`); `module` é o fluxo do próprio módulo, e a pessoa nunca envia (a `description` diz quando e de onde vem o valor; sem origem, a pessoa informa ou o campo não existe); sem marca, uma pessoa preenche. Um valor que muda por um ato da pessoa (tirar de uso e trazer de volta) é dela, mesmo sem ela o digitar. Ids, códigos de estado e valores de enum são sempre em inglês. O modelo só escolhe `module` ou `person`; `platform` vem da cópia do catálogo (`fromPlatform`). `system` é legado (L4 escrito antes de 18/12/2026): só é lido, nunca produzido. **Um grupo (campo com `fields`) não leva marca:** cada campo dentro dele diz quem o preenche; a ferramenta tem `fieldGroup` sem `filledBy` e o gate recusa (`NS5_ONTOLOGY_GROUP_FILLED_BY`) um grupo marcado (l4_p4_372). Qualquer marca tira o campo das necessidades da chegada e o deixa somente leitura; só `module` conta como escrito pelo módulo (I10 do finalize). O código ajusta três casos e registra cada um (l4_p4_420): um campo cuja descrição cita uma capacidade do catálogo (id com ponto, da família do registro) faz o registro declará-la; a ligação (`record`) com um registro que a jornada localiza antes de criar este é escolha da pessoa e perde o `module`; o `status` de um registro com ciclo de vida é sempre `module`. O registro que a pessoa escolhe, ou em que está trabalhando quando age, é dela; estar em uso é um único `boolean`, e um valor calculado com lista de valores diz qual vale em todos os casos, também para o registro fora de uso. *Não é* garantia de que os dados da conta existem: nada confere isso. Um campo obrigatório da plataforma que tem `default` no catálogo aparece para o modelo como opcional, preenchido pela plataforma quando ninguém o envia, e só fica no papel quando o pedido ou uma jornada pede que alguém o leia ou preencha. O arquivo gerado continua `required`.

**Coluna e `details`.** Numa tabela do módulo, um campo só é coluna (`indexed: true`) quando algo filtra, ordena ou busca por ele. O resto vai em `details`. As colunas indexadas são o que `locate.byColumn` pode filtrar.

**Relacionamento.** A ligação entre duas entidades, com a chave (`via`) e se é obrigatório. É o que dá a chave de `listByForeignKey` e a ordem de dependência entre cadastros. Do lado que tem a chave, a ligação sai obrigatória quando o campo da chave é obrigatório, qualquer que seja a frase de condição que o modelo mandou; com chave opcional a condição fica como frase. Do lado que não tem a chave (quem diz é o `via`, nunca o `direction`) a ligação não leva `required`.

**Estados e transição.** Só existem quando há um `act` com efeito `transition` ou um `decide`. A transição diz de onde, para onde e quem (`by`). Uma condição que decorre dos dados não é estado: é campo `derived`.

**Regra.** Um nome e uma frase. *Não é* estrutura: nada lê a frase por código. A entidade reserva o nome da regra; o `rules40` escreve a frase depois. Quando uma jornada tira um registro de uso, uma regra diz o que deixa de se poder fazer com ele e outra se ele pode sair de uso com algo aberto que depende dele. Uma regra que compara um valor guardado no registro com um calculado diz em que atos é conferida, inclusive os que mudam a conta. A regra é da entidade cuja gravação ela recusa: essa passa a citá-la, mesmo que a ontologia já a tenha citado em outra.

**Acesso (grant).** Um ator, as entidades, o alcance dos dados (toda a organização, só os próprios, sob medida) e o que é mostrado. É a única fonte de "quem pode". Para ator interno o alcance é a organização toda, salvo quando o pedido ou uma jornada diz que a pessoa vê só os seus; guardar quem fez o registro não restringe. "Só os próprios" vale mesmo quando a ligação com a pessoa pode ficar vazia: registro sem pessoa ligada não é de ninguém e não aparece para ator externo.

**Processo (workflow).** Algo que anda por gatilho de tempo ou de evento, com etapas humanas, mecânicas, de modelo ou de espera. *Não é* cópia dos passos da jornada nem a máquina de estados da entidade.

**Integração.** O que entra e sai: evento para módulo irmão, chegada, sistema de fora (`externalSystems`, com as configurações que o admin informa e quais são segredo) e conexões do catálogo da plataforma. Cada linha de `maps` sem origem diz o que o módulo faz sem o campo (`whenMissing`); linha de campo opcional sem origem não diz nada e o código a retira. Um evento de saída leva (`carries`) os fatos do ato, porque quem recebe não lê o banco deste módulo. O caminho curto `<Entidade>.<nome>` que só pode ser um campo (o último pedaço de um só caminho, ou a ligação N:1, que vira a chave) é completado pelo código, em `carries` e no `field` de `maps`; com mais de um candidato ele volta ao modelo com a lista dos caminhos.

## 3. Os passos

Ordem: `module10 → operation15 → journeys20 → workflows50 → ontology30 → judge35 → {rules40, access60} → integration70 → review72 → {assumptions74, onboarding75} → finalize80` (`docs/flow.json` é o contrato).

| passo | o que decide | código ou modelo |
|---|---|---|
| `module10` | nome (título de até 60 caracteres), idioma e atores | modelo, uma chamada |
| `operation15` | como o pedido funciona no dia a dia (parte 1) e o que o mercado teria a mais (parte 2, só sugestão). A parte 1 entra depois do pedido nos passos `journeys20`, `workflows50`, `ontology30`, `rules40`, `access60` e `integration70`; onde divergir, o pedido vale | modelo (`agent_high`), com busca na internet. Falhou ou voltou sem parte 1: o passo é pulado, a geração segue e o `finalize80` avisa |
| `journeys20` | as jornadas, com o pedido, a descrição e os atores | modelo, uma chamada |
| `workflows50` | os processos; só roda se houver sinal de tempo ou evento | modelo, quando roda |
| `ontology30` | primeiro um plano (lista de entidades, uma frase de cada, relacionamentos), depois uma chamada por entidade, que recebe a frase do plano já fechada e devolve os campos numa lista plana. No conserto, o pedido de cada entidade está no passo pai; a entidade sem pedido não recebe o de outra | modelo; o código remonta o registro e fecha |
| `judge35` | se falta jornada para uma transição que a ontologia deu a uma pessoa; manda consertar (uma rodada de ontologia e até duas de jornadas); nunca reprova a rodada | a lista de candidatos por código; o veredito por modelo, só se a lista não for vazia |
| `rules40` | a frase de cada regra; recebe o pedido, as jornadas e a ontologia inteira | modelo |
| `access60` | os acessos por ator | modelo |
| `integration70` | integrações; só roda se houver sinal | modelo, quando roda |
| `review72` | relê o L4 inteiro contra o pedido e a descrição do `operation15` e só aponta o que está errado (`findings`: contradição ou falta), com os lugares envolvidos (`refs`) e os que mudam (`changeIn`). O dono sai de `changeIn`; os outros lugares vão a ele como o que fica, com o conteúdo. Numa falta em que a correção dá a uma pessoa um ato para o qual a entidade não tem campo, estado ou capacidade, a entidade entra em `changeIn` junto (l4_p4_433). Uma volta de conserto, um dono depois do outro na ordem do NS5, e **não relê**. O `journeys20` escreve só as jornadas citadas, mais uma nova quando falta; o código conserva as outras. Conserto que não passa no gate do dono é desfeito sem derrubar a rodada. Depois de um conserto de jornada ou de processo, o código roda os gates que existem sobre o L4 inteiro, e o que passou a falhar entra na mesma volta. Uma regra que o conserto fez a ontologia citar e o catálogo não tem vai ao `rules40` na mesma volta, com o id exato e a transição que a cita (l4_p4_429). No fim da volta roda a conferência do `finalize80`: se ela reprova, o L4 volta inteiro ao que era antes e todos os achados viram aviso com o motivo. Lugar citado que não existe é tirado pelo código, sem repetir a chamada (o caminho de um campo escrito sem o `fields` do meio é o mesmo campo, e é gravado na forma do arquivo, aqui e nas suposições); achado sem lugar para mudar vira aviso Os pedidos seguintes (`laterRequests`) entram logo depois do pedido; vale o mais novo. Na mesma volta entra, por código, o que a conferência do `finalize80` reprovaria, no dono que pode mudar (I1 o arquivo citado; I2 e I9 a entidade; I4 o `rules40`; I3 o `journeys20` quando o ator não tem jornada, o `access60` quando falta concessão; I5 o `access60`; I10 o `journeys20` quando nenhum ato grava o registro, o `integration70` quando falta a chegada, o `access60` para um cadastro sem ator interno, sem mudar o `writer`; I12 o `integration70`; a conferência que não roda vira aviso no relatório), mesmo quando a releitura não responde; o que sobrar no fim continua erro (l4_p4_425). Entra também, por código, o papel do módulo que ninguém dá a ninguém (nenhum ato, nenhuma ligação obrigatória de um registro criado por ato, nada que venha de fora), ao `journeys20`, com as jornadas que o citam; é só achado, nenhuma conferência reprova por ele (l4_p4_433). | modelo (`reasoning_max`), uma chamada e no máximo uma repetição (falha de transporte ou resposta sem forma). Depois disso o passo é pulado com aviso |
| `assumptions74` | roda ao lado do `onboarding75`. Lê o L4 já consertado, grava em `module.defs.ts` as suposições (`assumptions`: o que o pedido não diz e podia ser de outro jeito, com os lugares do desenho; para cada coisa que outro módulo poderia ter, uma delas diz se é só deste módulo ou da organização) e diz quais achados mandados a conserto o desenho ainda não resolve (`stillOpen`), que viram aviso do `finalize80` | modelo (`reasoning`, esforço `medium`), uma chamada e no máximo uma repetição. Qualquer falha pula o passo com aviso; nunca derruba a rodada |
| `onboarding75` | o onboarding, com o L4 pronto. O código lista os candidatos (toda entidade que não é externa, de chegada, recalculada (`ddm`) nem tem `initialData`), cada um com a jornada que já o registra e os registros que precisam dele. O modelo decide quais são cadastros iniciais, na ordem de cadastrar, e deixa os outros em `leftOut` com o motivo (fica no rascunho); todo candidato fica em exatamente uma das duas listas, senão a resposta volta. Só há ato de criar quando nenhuma jornada registra, o `writer` é `crud` e um ator interno tem acesso. Cada configuração de sistema de fora vira um `explain`. `limits` só existe se o `operation15` escreveu a parte 2. O código monta as jornadas e o modelo escreve o texto. Antes de gravar: a conferência do `journeys20` e a de acesso, sobre todas as jornadas. As jornadas de negócio e as linhas delas no índice não mudam | modelo (`reasoning`), uma chamada e um reparo. Falhou, reprovou, ou o módulo já tem jornada de onboarding: o passo é pulado sem gravar, a geração segue e o `finalize80` avisa. Arquivo que não se lê é falha |
| `finalize80` | conferências de integridade (I1 a I7, I9 a I12 e I14; I8 e I13 não existem mais), registro da organização, `l5`, fim da rodada; se passou, apaga `pipeline/` | código, sem modelo; erro de conferência reprova a rodada, aviso não |

Cada passo com modelo tem uma conferência por código depois da resposta; reprovada, o passo pede reparo ao modelo.

**As conferências do `finalize80`:**

| id | o que confere | se falhar |
|---|---|---|
| I1 | todo id citado entre os arquivos existe | erro |
| I2 | estado inicial e transições: o ato de jornada cita uma transição declarada, que o ator pode fazer a partir de um estado alcançável | erro; alguns casos são aviso |
| I3 | todo ator tem jornada e acesso; a entidade que a jornada usa tem acesso | erro |
| I4 | toda regra citada existe em `rules.defs.ts` ou é da plataforma | erro |
| I5 | cadastro mestre tem subtipo; acesso "só os próprios" chega até uma pessoa | erro |
| I6 | passagem de bastão sem processo; transição do sistema sem etapa que a faça | aviso |
| I7 | os arquivos de `journeys/` e `ontology/` são exatamente os do índice | erro |
| I9 | a chave única só cita colunas que existem | erro |
| I10 | toda entidade com campo gravado tem quem a grave; cadastro `crud` tem acesso de ator interno | erro |
| I11 | evento esperado de um módulo irmão que ele não publica: fica um pedido no `tobe` do irmão | aviso |
| I12 | o que sai, os eventos da organização, os `usedBy` de conexões e as entidades citadas na integração existem | erro |
| I14 | entidade externa de um catálogo tem uma operação de chamada que a cita; chegada respondida por processo existe | erro |

I8 e I13 não existem mais.

## 4. O que o agente não faz, e de quem é

- Não confere se a capacidade de alterar ou apagar tem jornada que a use, nem se um campo que "fica vazio até…" tem quem o preencha. Por código, só a transição declarada é conferida (`judge35`); o `review72` procura faltas pelo modelo, sem garantia.
- Não confere se a frase de uma regra cita dados que existem.
- Não pergunta nada ao dono do módulo durante a geração.
- Não dá o mesmo resultado em duas rodadas do mesmo pedido: o que o pedido escreve com verbo se repete; o resto varia (medido em 14/12/2026).
- Não muda módulo pronto: isso é do New Release (`agentNewReleasePrompt`). Regerar um módulo existente só com `/rebuild all`, que apaga o módulo.
- Não escreve o `pool/` de planejamento (`agentPlannerL4`), nem páginas e contratos (planejador e materializador do L2, `mls-102020`), nem backend (`mls-102021`).
- Não roda fora do navegador do Studio; o envio por linha de comando simula o navegador.
