/// <mls fileReference="_102047_/l4/conteudo/rules.defs.ts" enhancement="_blank"/>

import type { Ns5RulesArtifactV2, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoRules = {
  "schemaVersion": "2026-09-16-ns5-rules-v2",
  "moduleName": "conteudo",
  "rules": {
    "conteudoVerdadeRepositorio": "O conteúdo de verdade de um arquivo markdown é o que está no repositório de conteúdo; o módulo não guarda cópia do texto.",
    "gravacaoViaIntegracao": "Toda gravação de um arquivo de conteúdo é enviada ao repositório por meio do módulo de integração.",
    "atualizacaoMudancaExterna": "Quando o repositório de conteúdo muda por fora, o módulo atualiza a lista de conteúdo.",
    "novoConteudoExigePastaTituloTexto": "Criar um conteúdo novo exige escolher a pasta, o título e o texto.",
    "pastasConteudo": "As pastas de conteúdo disponíveis para navegação e criação são blog, docs e site.",
    "historicoPublicacao": "O histórico de publicações registra a pessoa que publicou e quando a publicação aconteceu."
  }
} as const satisfies Ns5Readonly<Ns5RulesArtifactV2>;

export type ConteudoRulesType = typeof conteudoRules;

export default conteudoRules;
