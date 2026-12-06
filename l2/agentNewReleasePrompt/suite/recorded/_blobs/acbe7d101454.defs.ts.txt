/// <mls fileReference="_102047_/l4/controleEstoque/journeys/cadastrarProduto.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const cadastrarProdutoJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "cadastrarProduto",
  "business": {
    "actorRef": "estoquista",
    "title": "Cadastrar produto",
    "goal": "Registrar um novo produto no estoque com nome, SKU e saldo mínimo.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "localizarProduto",
        "kind": "locate",
        "entity": "Product",
        "title": "Localizar produto",
        "description": "Busca produtos já cadastrados para evitar duplicidade antes de criar um novo."
      },
      {
        "stepId": "cadastrarProduto",
        "kind": "act",
        "entity": "Product",
        "effect": "create",
        "title": "Cadastrar produto",
        "description": "Registra o novo produto com identificação, SKU e saldo mínimo."
      }
    ],
    "outcome": {
      "statement": "Produto cadastrado e disponível para movimentação.",
      "evidence": [
        "Produto visível na lista de produtos",
        "Saldo inicial zerado disponível para entradas"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CadastrarProdutoJourneyType = typeof cadastrarProdutoJourney;

export default cadastrarProdutoJourney;
