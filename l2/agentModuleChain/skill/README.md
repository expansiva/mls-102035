# agentModuleChain: o que o agente é, para quem não leu o código

É o condutor da cadeia: com um comando só, um módulo vai do pedido ao fecho. Ele não usa modelo. A cada passo olha o módulo, escolhe o próximo comando, roda o agente até o fim numa task própria, confere e segue. Os outros agentes não mudam, e quem manda comando por comando continua podendo.

Documentação para pessoas e para agentes de outras filas. **Nenhum código lê este arquivo.** O contrato de quem mexe no código está em [`../README.md`](../README.md), em inglês.

## Como se usa

`@@agentModuleChain {"moduleName":"<m>"}`, com `"request":"…"` quando o módulo ainda não existe. Para recomeçar, manda-se o mesmo comando: o estado é o próprio módulo.

## O que ele faz e o que não faz

- O Improve e o New Release do obrigatório entram sozinhos **uma vez só**, e antes da materialização.
- Para no primeiro erro, com o agente, o comando e o motivo. Não conserta e não apaga nada. Recomeçar manda de novo, uma vez, o comando cujo arquivo diz que falhou; na mesma corrida ele não se repete.
- A fumaça é um comando do sistema. No Studio a cadeia para nela e mostra o comando; na linha de comando, o roteiro `nodejsRunChain.ts` a roda e segue.
- O teto de custo e o de passos de quem envia valem **para cada task, e não para a cadeia**. No fim o condutor mostra a soma do custo.

Regra de manutenção: o commit que muda o que este agente faz muda também este arquivo, ou diz na mensagem "skill sem mudança" e por quê.
