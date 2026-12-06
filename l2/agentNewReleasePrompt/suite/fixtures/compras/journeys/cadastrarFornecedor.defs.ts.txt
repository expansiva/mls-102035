/// <mls fileReference="_102047_/l4/compras/journeys/cadastrarFornecedor.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const cadastrarFornecedorJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "cadastrarFornecedor",
  "business": {
    "actorRef": "comprador",
    "title": "Cadastrar fornecedor",
    "goal": "Cadastrar um fornecedor com CNPJ, razão social e contato.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "buscarFornecedor",
        "kind": "locate",
        "entity": "Fornecedor",
        "title": "Buscar fornecedor",
        "description": "Procurar se o fornecedor já está cadastrado antes de criar."
      },
      {
        "stepId": "cadastrarFornecedor",
        "kind": "act",
        "entity": "Fornecedor",
        "effect": "create",
        "title": "Cadastrar fornecedor",
        "description": "Registrar a empresa com CNPJ, razão social e contato."
      }
    ],
    "outcome": {
      "statement": "Fornecedor cadastrado com identificação e contato.",
      "evidence": [
        "Fornecedor criado na base",
        "CNPJ, razão social e contato registrados"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CadastrarFornecedorJourneyType = typeof cadastrarFornecedorJourney;

export default cadastrarFornecedorJourney;
