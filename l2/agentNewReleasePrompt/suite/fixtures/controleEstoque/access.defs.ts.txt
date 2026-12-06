/// <mls fileReference="_102047_/l4/controleEstoque/access.defs.ts" enhancement="_blank"/>

import type { Ns5AccessArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const controleEstoqueAccess = {
  "schemaVersion": "2026-09-12-ns5-access-v3",
  "moduleName": "controleEstoque",
  "actors": [
    {
      "actorId": "estoquista",
      "kind": "internal",
      "origin": "named",
      "title": "Estoquista",
      "description": "Opera o controle de estoque: registra produtos, entradas e saídas, acompanha o saldo atual por produto e responde ao aviso quando o saldo fica abaixo do mínimo.",
      "personEntity": ""
    }
  ],
  "grants": [
    {
      "grantId": "operarEstoque",
      "actorRef": "estoquista",
      "title": "Operação do estoque",
      "description": "Registra produtos e movimentações de entrada e saída, e consulta o saldo atual, o mínimo e o aviso de estoque mínimo.",
      "entityRefs": [
        "Product",
        "StockMovement"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todos os produtos e movimentações de estoque da organização."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "Leitura completa dos produtos e das movimentações de estoque."
      }
    }
  ]
} as const satisfies Ns5Readonly<Ns5AccessArtifact>;

export type ControleEstoqueAccessType = typeof controleEstoqueAccess;

export default controleEstoqueAccess;
