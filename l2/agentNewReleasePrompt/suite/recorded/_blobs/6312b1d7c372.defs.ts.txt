/// <mls fileReference="_102047_/l4/comandaRestaurante/access.defs.ts" enhancement="_blank"/>

import type { Ns5AccessArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comandaRestauranteAccess = {
  "schemaVersion": "2026-09-12-ns5-access-v3",
  "moduleName": "comandaRestaurante",
  "actors": [
    {
      "actorId": "garcom",
      "kind": "internal",
      "origin": "named",
      "title": "Garçom",
      "description": "Profissional do restaurante que abre comandas para as mesas, lança os itens consumidos com quantidade e observação, e pode cancelar um item lançado por engano enquanto a comanda estiver aberta.",
      "personEntity": ""
    },
    {
      "actorId": "caixa",
      "kind": "internal",
      "origin": "named",
      "title": "Caixa",
      "description": "Profissional do restaurante que fecha a comanda, confere o total, aplica desconto opcional, registra a forma de pagamento e libera a mesa.",
      "personEntity": ""
    },
    {
      "kind": "internal",
      "title": "Gerente do restaurante",
      "origin": "named",
      "actorId": "gerente",
      "description": "Profissional responsável pelo restaurante que monta o salão e o cardápio, cadastrando e editando as mesas e os itens do cardápio.",
      "personEntity": ""
    }
  ],
  "grants": [
    {
      "grantId": "garcomOperaComandas",
      "actorRef": "garcom",
      "title": "Operação de comandas do garçom",
      "description": "Permite ao garçom localizar mesas e itens do cardápio, abrir comandas, lançar itens com quantidade e observação e cancelar lançamentos por engano enquanto a comanda está aberta.",
      "entityRefs": [
        "Table",
        "MenuItem",
        "Tab",
        "TabItem"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todos os registros de mesas, cardápio, comandas e itens lançados do restaurante."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "Leitura integral dos registros de mesas, itens do cardápio, comandas e itens lançados."
      }
    },
    {
      "grantId": "caixaFechaComandas",
      "actorRef": "caixa",
      "title": "Fechamento de comandas do caixa",
      "description": "Permite ao caixa localizar comandas abertas, conferir o total e os itens consumidos, aplicar desconto opcional, registrar a forma de pagamento e encerrar a comanda liberando a mesa.",
      "entityRefs": [
        "MenuItem",
        "Tab",
        "TabItem",
        "Payment"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todos os registros de comandas, itens, pagamentos e cardápio do restaurante."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "Leitura integral das comandas, seus itens, pagamentos e itens do cardápio."
      }
    },
    {
      "title": "Gestão de mesas e cardápio do gerente",
      "grantId": "gerenteGerenciaMesasCardapio",
      "actorRef": "gerente",
      "dataScope": {
        "mode": "organization",
        "description": "Todos os registros de mesas e itens do cardápio do restaurante."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "Leitura e edição integrais dos registros de mesas e itens do cardápio."
      },
      "entityRefs": [
        "Table",
        "MenuItem"
      ],
      "description": "Permite ao gerente cadastrar e editar as mesas do salão e os itens do cardápio do restaurante."
    }
  ]
} as const satisfies Ns5Readonly<Ns5AccessArtifact>;

export type ComandaRestauranteAccessType = typeof comandaRestauranteAccess;

export default comandaRestauranteAccess;
