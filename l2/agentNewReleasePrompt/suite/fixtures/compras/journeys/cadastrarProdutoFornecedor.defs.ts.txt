/// <mls fileReference="_102047_/l4/compras/journeys/cadastrarProdutoFornecedor.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const cadastrarProdutoFornecedorJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "cadastrarProdutoFornecedor",
  "business": {
    "actorRef": "comprador",
    "title": "Cadastrar produto e preço",
    "goal": "Cadastrar os produtos que um fornecedor fornece, com o preço combinado.",
    "entry": {
      "mode": "contextOrLookup"
    },
    "steps": [
      {
        "stepId": "localizarFornecedor",
        "kind": "locate",
        "entity": "Fornecedor",
        "title": "Localizar fornecedor",
        "description": "Encontrar o fornecedor para o qual será informado o produto."
      },
      {
        "stepId": "conferirFornecedor",
        "kind": "inspect",
        "entity": "Fornecedor",
        "title": "Conferir fornecedor",
        "description": "Ver os dados do fornecedor antes de cadastrar o produto."
      },
      {
        "stepId": "informarProdutoPreco",
        "kind": "act",
        "entity": "ProdutoFornecedor",
        "effect": "create",
        "title": "Informar produto e preço",
        "description": "Cadastrar o produto fornecido e o preço combinado."
      }
    ],
    "outcome": {
      "statement": "Produto cadastrado para o fornecedor com o preço combinado.",
      "evidence": [
        "ProdutoFornecedor criado",
        "Preço combinado registrado"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type CadastrarProdutoFornecedorJourneyType = typeof cadastrarProdutoFornecedorJourney;

export default cadastrarProdutoFornecedorJourney;
