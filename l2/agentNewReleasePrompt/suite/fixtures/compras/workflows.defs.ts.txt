/// <mls fileReference="_102047_/l4/compras/workflows.defs.ts" enhancement="_blank"/>

import type { Ns5WorkflowsArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasWorkflows = {
  "schemaVersion": "2026-09-17-ns5-workflows-v3",
  "moduleName": "compras",
  "processes": [
    {
      "processId": "fluxoSolicitacaoCompra",
      "title": "Fluxo de solicitação de compra",
      "description": "Da abertura da solicitação pelo comprador à decisão do gerente de compras, passando pela pesquisa de opções de fornecedor por IA.",
      "trigger": {
        "kind": "manual",
        "actorRef": "comprador"
      },
      "tasks": [
        {
          "taskId": "abrirSolicitacao",
          "kind": "human",
          "actorRef": "comprador",
          "journeyRef": "abrirSolicitacaoCompra",
          "next": [
            "pesquisarOpcoes"
          ],
          "description": "O comprador abre e envia a solicitação de compra com produto, quantidade, justificativa e data em que precisa; o sistema confere se está completa antes de prosseguir."
        },
        {
          "taskId": "pesquisarOpcoes",
          "kind": "llm",
          "entityRef": "OpcaoFornecedor",
          "effect": "create",
          "entityEffects": [
            {
              "entityId": "OpcaoFornecedor",
              "effects": [
                "create"
              ]
            },
            {
              "entityId": "SolicitacaoCompra",
              "effects": [
                "update"
              ]
            }
          ],
          "next": [
            "decidirSolicitacao"
          ],
          "description": "A IA pesquisa até três opções de fornecedor e preço na web e nas compras e fornecedores já registrados, guardando cada opção como estimativa na solicitação sem autorizar nem comprar nada."
        },
        {
          "taskId": "decidirSolicitacao",
          "kind": "human",
          "actorRef": "gerenteCompras",
          "journeyRef": "decidirSolicitacaoCompra",
          "next": [],
          "description": "O gerente de compras analisa a solicitação com as opções pesquisadas e autoriza escolhendo uma opção, ou rejeita informando o motivo."
        }
      ],
      "room": "exclusive",
      "functions": [
        {
          "functionId": "abrirFluxoSolicitacaoCompra",
          "description": "O comprador chama para abrir uma ocorrência; pede ao cm a mensagem de origem e a Task que referencia a solicitação; valida que o chamador é o comprador; retorna a ocorrência com a primeira etapa e o turno do comprador; chamada repetida não duplica a ocorrência."
        },
        {
          "functionId": "avancarFluxoSolicitacaoCompra",
          "description": "Avança uma etapa do fluxo; aplica a transição ou registra o progresso da etapa, passa o turno para a próxima etapa e pede ao cm que notifique o responsável; chamada repetida para a mesma etapa não avança duas vezes."
        },
        {
          "functionId": "definirCompradorSolicitacao",
          "description": "Resolve quem é o comprador da etapa de abertura; retorna o comprador responsável pela ocorrência."
        },
        {
          "functionId": "definirGerenteSolicitacao",
          "description": "Resolve quem é o gerente de compras da etapa de decisão; retorna o gerente responsável pela ocorrência."
        }
      ]
    },
    {
      "processId": "gerarPedidoCompra",
      "title": "Gerar pedido de compra",
      "description": "Ao autorizar a solicitação, gera o pedido de compra para o fornecedor escolhido.",
      "trigger": {
        "kind": "event",
        "event": "SolicitacaoCompra.autorizar"
      },
      "tasks": [
        {
          "taskId": "criarPedido",
          "kind": "mechanical",
          "entityRef": "PedidoCompra",
          "effect": "create",
          "entityEffects": [
            {
              "entityId": "PedidoCompra",
              "effects": [
                "create"
              ]
            }
          ],
          "next": [],
          "description": "Gera o pedido de compra para o fornecedor escolhido, com o produto, a quantidade e o preço da opção autorizada."
        }
      ],
      "room": "exclusive",
      "functions": [
        {
          "functionId": "abrirGerarPedidoCompra",
          "description": "O cm chama quando chega a transição SolicitacaoCompra.autorizar; valida que a solicitação está autorizada e com uma opção escolhida; abre a ocorrência; retorna a ocorrência com a etapa de criação do pedido; chamada repetida para a mesma solicitação não abre nova ocorrência."
        },
        {
          "functionId": "avancarGerarPedidoCompra",
          "description": "Avança a etapa mecânica; cria o pedido de compra para o fornecedor escolhido com produto, quantidade e preço; registra o progresso e pede ao cm que notifique o comprador e o gerente; chamada repetida não cria outro pedido."
        }
      ]
    },
    {
      "processId": "acompanharEntregaPedido",
      "title": "Acompanhar entrega de pedido",
      "description": "Verifica todo dia os pedidos em aberto e lembra o almoxarife na data prevista de entrega e a cada dia de atraso.",
      "trigger": {
        "kind": "scheduled",
        "schedule": "todo dia"
      },
      "tasks": [
        {
          "taskId": "lembrarAlmoxarifeEntrega",
          "kind": "alert",
          "actorRef": "almoxarife",
          "next": [],
          "description": "O sistema verifica todo dia os pedidos que não chegaram e lembra o almoxarife na data prevista de entrega e a cada dia de atraso; quando o pedido chegar, ele registra o recebimento total ou parcial (registrarRecebimento)."
        }
      ],
      "room": "person",
      "functions": [
        {
          "functionId": "abrirVerificacaoDiariaEntrega",
          "description": "A rotina diária chama para abrir a verificação; seleciona os pedidos em aberto cuja data prevista de entrega chegou ou está atrasada; abre uma ocorrência para cada; retorna a lista de ocorrências; chamada repetida no mesmo dia não duplica ocorrências."
        },
        {
          "functionId": "avancarVerificacaoEntrega",
          "description": "Avança a etapa de alerta; registra o lembrete e pede ao cm que notifique o almoxarife na conversa da ocorrência; chamada repetida no mesmo dia não notifica de novo."
        },
        {
          "functionId": "definirAlmoxarifeEntrega",
          "description": "Resolve quem é o almoxarife responsável pelo lembrete; retorna o almoxarife da ocorrência."
        }
      ]
    }
  ],
  "journeyDecisions": [
    {
      "journeyId": "cadastrarFornecedor",
      "inProcess": false
    },
    {
      "journeyId": "cadastrarProdutoFornecedor",
      "inProcess": false
    },
    {
      "journeyId": "abrirSolicitacaoCompra",
      "inProcess": true,
      "processId": "fluxoSolicitacaoCompra"
    },
    {
      "journeyId": "decidirSolicitacaoCompra",
      "inProcess": true,
      "processId": "fluxoSolicitacaoCompra"
    },
    {
      "journeyId": "registrarRecebimento",
      "inProcess": false
    },
    {
      "journeyId": "pesquisarComprasComprador",
      "inProcess": false
    },
    {
      "journeyId": "pesquisarComprasGerente",
      "inProcess": false
    },
    {
      "journeyId": "verPainelCompras",
      "inProcess": false
    }
  ]
} as const satisfies Ns5Readonly<Ns5WorkflowsArtifact>;

export type ComprasWorkflowsType = typeof comprasWorkflows;

export default comprasWorkflows;
