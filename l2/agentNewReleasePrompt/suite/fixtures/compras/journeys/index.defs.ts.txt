/// <mls fileReference="_102047_/l4/compras/journeys/index.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyIndexArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasJourneyIndex = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "moduleName": "compras",
  "journeys": [
    {
      "journeyId": "cadastrarFornecedor",
      "actorRef": "comprador",
      "title": "Cadastrar fornecedor"
    },
    {
      "journeyId": "cadastrarProdutoFornecedor",
      "actorRef": "comprador",
      "title": "Cadastrar produto e preço"
    },
    {
      "journeyId": "abrirSolicitacaoCompra",
      "actorRef": "comprador",
      "title": "Abrir solicitação de compra"
    },
    {
      "journeyId": "decidirSolicitacaoCompra",
      "actorRef": "gerenteCompras",
      "title": "Autorizar solicitação de compra"
    },
    {
      "journeyId": "registrarRecebimento",
      "actorRef": "almoxarife",
      "title": "Registrar recebimento"
    },
    {
      "journeyId": "pesquisarComprasComprador",
      "actorRef": "comprador",
      "title": "Pesquisar compras"
    },
    {
      "journeyId": "pesquisarComprasGerente",
      "actorRef": "gerenteCompras",
      "title": "Pesquisar compras"
    },
    {
      "journeyId": "verPainelCompras",
      "actorRef": "gerenteCompras",
      "title": "Ver painel de compras"
    }
  ],
  "systemDecisions": []
} as const satisfies Ns5Readonly<Ns5JourneyIndexArtifact>;

export type ComprasJourneyIndexType = typeof comprasJourneyIndex;

export default comprasJourneyIndex;
