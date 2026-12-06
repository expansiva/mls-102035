/// <mls fileReference="_102047_/l4/compras/access.defs.ts" enhancement="_blank"/>

import type { Ns5AccessArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasAccess = {
  "schemaVersion": "2026-09-12-ns5-access-v3",
  "moduleName": "compras",
  "actors": [
    {
      "actorId": "comprador",
      "kind": "internal",
      "origin": "named",
      "title": "Comprador",
      "description": "Cadastra fornecedores e os produtos que cada um fornece, abre e envia solicitações de compra e pesquisa solicitações e pedidos.",
      "personEntity": ""
    },
    {
      "actorId": "gerenteCompras",
      "kind": "internal",
      "origin": "named",
      "title": "Gerente de compras",
      "description": "Autoriza ou rejeita solicitações de compra escolhendo uma opção pesquisada, pesquisa solicitações e pedidos e acompanha o painel de compras.",
      "personEntity": ""
    },
    {
      "actorId": "almoxarife",
      "kind": "internal",
      "origin": "named",
      "title": "Almoxarife",
      "description": "Registra o recebimento total ou parcial dos pedidos de compra, dando entrada no estoque dos produtos recebidos.",
      "personEntity": ""
    }
  ],
  "grants": [
    {
      "grantId": "gerenciarFornecedores",
      "actorRef": "comprador",
      "title": "Cadastrar e manter fornecedores e produtos fornecidos",
      "description": "Permite ao comprador cadastrar fornecedores (empresa com CNPJ, razão social e contato) e informar quais produtos cada um fornece com o preço combinado.",
      "entityRefs": [
        "Fornecedor",
        "ProdutoFornecedor"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todos os fornecedores e produtos fornecidos da organização."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O comprador lê o registro completo dos fornecedores e dos produtos fornecidos."
      }
    },
    {
      "grantId": "operarSolicitacoesPedidos",
      "actorRef": "comprador",
      "title": "Abrir solicitações e pesquisar compras",
      "description": "Permite ao comprador abrir e enviar solicitações de compra, consultar as opções pesquisadas e pesquisar solicitações e pedidos por produto, fornecedor, situação e período.",
      "entityRefs": [
        "SolicitacaoCompra",
        "OpcaoFornecedor",
        "PedidoCompra",
        "Produto"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todas as solicitações, opções e pedidos de compra da organização, com os produtos do catálogo."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O comprador lê o registro completo das solicitações, opções, pedidos e produtos."
      }
    },
    {
      "grantId": "autorizarSolicitacoes",
      "actorRef": "gerenteCompras",
      "title": "Autorizar ou rejeitar solicitações e pesquisar compras",
      "description": "Permite ao gerente de compras analisar as solicitações com as opções pesquisadas, autorizar escolhendo uma opção ou rejeitar com motivo, e pesquisar solicitações e pedidos.",
      "entityRefs": [
        "SolicitacaoCompra",
        "OpcaoFornecedor",
        "PedidoCompra",
        "Fornecedor",
        "Produto"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todas as solicitações, opções, pedidos, fornecedores e produtos da organização."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O gerente lê o registro completo das solicitações, opções, pedidos, fornecedores e produtos."
      }
    },
    {
      "grantId": "painelCompras",
      "actorRef": "gerenteCompras",
      "title": "Ver painel de compras",
      "description": "Permite ao gerente de compras acompanhar o painel com solicitações aguardando autorização, pedidos em aberto e atrasados e o total comprado por fornecedor no mês.",
      "entityRefs": [
        "PainelCompras"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Os totais e contagens agregados de compras de toda a organização."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O registro do painel já traz só totais e contagens recalculados, sem linhas de outros registros."
      }
    },
    {
      "grantId": "registrarRecebimento",
      "actorRef": "almoxarife",
      "title": "Registrar recebimento de pedidos",
      "description": "Permite ao almoxarife conferir os pedidos de compra e registrar o recebimento total ou parcial, dando entrada no estoque dos produtos recebidos.",
      "entityRefs": [
        "PedidoCompra",
        "Recebimento",
        "Fornecedor",
        "Produto"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todos os pedidos de compra e recebimentos da organização, com os fornecedores e produtos relacionados."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O almoxarife lê o registro completo dos pedidos, recebimentos, fornecedores e produtos."
      }
    },
    {
      "grantId": "compradorEstatisticaRecebimento",
      "actorRef": "comprador",
      "title": "Situação do pedido pelos recebimentos",
      "description": "Totais e contagens dos recebimentos, para a situação e o atraso do pedido na pesquisa de compras.",
      "entityRefs": [
        "Recebimento"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todas as solicitações, opções e pedidos de compra da organização, com os produtos do catálogo."
      },
      "disclosure": {
        "mode": "aggregateOnly",
        "description": "Totais e contagens dos recebimentos, para a situação e o atraso do pedido na pesquisa de compras."
      }
    },
    {
      "grantId": "gerenteComprasEstatisticaRecebimento",
      "actorRef": "gerenteCompras",
      "title": "Situação dos pedidos pelos recebimentos",
      "description": "Totais e contagens dos recebimentos, para a situação e o atraso dos pedidos na pesquisa e no painel de compras.",
      "entityRefs": [
        "Recebimento"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todas as solicitações, opções, pedidos, fornecedores e produtos da organização."
      },
      "disclosure": {
        "mode": "aggregateOnly",
        "description": "Totais e contagens dos recebimentos, para a situação e o atraso dos pedidos na pesquisa e no painel de compras."
      }
    }
  ]
} as const satisfies Ns5Readonly<Ns5AccessArtifact>;

export type ComprasAccessType = typeof comprasAccess;

export default comprasAccess;
