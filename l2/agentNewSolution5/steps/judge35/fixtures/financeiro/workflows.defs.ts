/// <mls fileReference="_102047_/l4/financeiro/workflows.defs.ts" enhancement="_blank"/>

import type { Ns5WorkflowsArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroWorkflows = {
  "schemaVersion": "2026-09-17-ns5-workflows-v3",
  "moduleName": "financeiro",
  "processes": [
    {
      "processId": "receberNoCaixa",
      "title": "Receber título no caixa",
      "description": "O caixa conduz o recebimento conforme a forma apresentada pelo pagador; quando for cartão, o atendimento aguarda a confirmação da Stripe.",
      "trigger": {
        "kind": "manual",
        "actorRef": "caixa"
      },
      "tasks": [
        {
          "taskId": "conduzirRecebimento",
          "kind": "human",
          "actorRef": "caixa",
          "journeyRef": "receberTitulo",
          "next": [
            "aguardarConfirmacaoCartao"
          ],
          "description": "Conduza o recebimento conforme a forma apresentada pelo pagador e encaminhe à espera apenas os pagamentos com cartão ainda pendentes de confirmação.",
          "icon": "wallet"
        },
        {
          "taskId": "aguardarConfirmacaoCartao",
          "kind": "wait",
          "next": [],
          "description": "Aguarde a confirmação da Stripe vinculada a este atendimento, sem dar baixa enquanto o pagamento estiver pendente.",
          "icon": "clock",
          "wake": {
            "mode": "none"
          }
        }
      ],
      "room": "exclusive",
      "functions": [
        {
          "functionId": "abrirAtendimentoCaixa",
          "description": "Chamado pelo caixa via BFF, valida o título e o responsável pelo atendimento, pede ao cm a mensagem de origem e a tarefa vinculada ao título, registra a abertura, avisa o caixa e retorna a ocorrência; repetir a mesma abertura devolve a ocorrência já criada."
        },
        {
          "functionId": "resolverCaixaResponsavel",
          "description": "Chamado pela rotina ao atribuir a tarefa, valida o vínculo do caixa que abriu a ocorrência com o atendimento, registra a atribuição e devolve o responsável à rotina para notificação; repetir mantém a atribuição sem novo aviso."
        },
        {
          "functionId": "avancarAtendimentoCaixa",
          "description": "Chamado pelo BFF ao concluir a etapa do caixa ou pela rotina após a baixa confirmada pela Stripe, valida a etapa ativa, o responsável ou a confirmação correlacionada, registra o avanço, encaminha cartão ainda pendente à espera e encerra quando o resultado já foi registrado; solicita ao cm que avise o caixa ao encerrar uma espera e retorna a etapa atual sem repetir progresso ou aviso."
        }
      ]
    },
    {
      "processId": "confirmarPagamentoCartao",
      "title": "Aplicar pagamento confirmado pela Stripe",
      "description": "Aplica ao título o pagamento com cartão confirmado pela Stripe, tanto no caixa quanto no portal.",
      "trigger": {
        "kind": "event",
        "event": "stripe.pagamentoConfirmado"
      },
      "tasks": [
        {
          "taskId": "aplicarPagamentoConfirmado",
          "kind": "mechanical",
          "entityRef": "Recebimento",
          "effect": "create",
          "entityEffects": [
            {
              "entityId": "Recebimento",
              "effects": [
                "create"
              ]
            },
            {
              "entityId": "TituloReceber",
              "effects": [
                "update"
              ]
            }
          ],
          "next": [],
          "description": "Registre o recebimento confirmado e dê baixa no título pelo valor pago uma única vez, preservando eventual saldo em aberto.",
          "icon": "credit-card"
        }
      ],
      "room": "exclusive",
      "functions": [
        {
          "functionId": "abrirConfirmacaoCartao",
          "description": "Chamado pela Stripe, valida a autenticidade da confirmação e o vínculo entre o pagamento, o valor e o título, registra a ocorrência e pede ao cm a mensagem de origem e a tarefa vinculada ao título; responde com o aceite e, em reentregas, reutiliza a ocorrência, sem aviso antes da baixa.",
          "receives": "stripe.pagamentoConfirmado"
        },
        {
          "functionId": "concluirConfirmacaoCartao",
          "description": "Chamado pela rotina, valida a ocorrência e a conclusão da baixa, registra o progresso, sinaliza o atendimento do caixa que estiver aguardando a mesma confirmação e devolve o resultado registrado; no portal, o resultado fica disponível para consulta pelo pagador, e repetir não reaplica a baixa nem repete a sinalização."
        }
      ]
    },
    {
      "processId": "registrarCobrancaRestaurante",
      "title": "Registrar cobrança do restaurante",
      "description": "Cria um título a receber quando chega o fechamento de uma comanda do restaurante.",
      "trigger": {
        "kind": "event",
        "event": "restaurante.comandaFechada"
      },
      "tasks": [
        {
          "taskId": "criarTituloDaComanda",
          "kind": "mechanical",
          "entityRef": "TituloReceber",
          "effect": "create",
          "next": [],
          "description": "Crie o título com o pagador, o valor, o vencimento e a referência da comanda de origem.",
          "icon": "receipt"
        }
      ],
      "room": "exclusive",
      "functions": [
        {
          "functionId": "abrirCobrancaRestaurante",
          "description": "Chamado pelo restaurante, valida a origem e os dados da cobrança, registra a abertura e pede ao cm a mensagem de origem e a tarefa vinculada à referência da comanda; retorna o aceite e, na repetição da mesma cobrança, reutiliza a ocorrência sem novo aviso.",
          "receives": "restaurante.comandaFechada"
        },
        {
          "functionId": "concluirCobrancaRestaurante",
          "description": "Chamado pela rotina, valida o vínculo do título criado com a cobrança da comanda, registra o encerramento e retorna o título à rotina sem notificação humana; repetir retorna o mesmo resultado sem criar outro título."
        }
      ]
    },
    {
      "processId": "registrarCobrancaAcademia",
      "title": "Registrar mensalidade da academia",
      "description": "Cria um título a receber quando chega uma mensalidade gerada pela academia.",
      "trigger": {
        "kind": "event",
        "event": "academia.mensalidadeGerada"
      },
      "tasks": [
        {
          "taskId": "criarTituloDaMensalidade",
          "kind": "mechanical",
          "entityRef": "TituloReceber",
          "effect": "create",
          "next": [],
          "description": "Crie o título com o pagador, o valor, o vencimento e a referência da mensalidade de origem.",
          "icon": "receipt"
        }
      ],
      "room": "exclusive",
      "functions": [
        {
          "functionId": "abrirCobrancaAcademia",
          "description": "Chamado pela academia, valida a origem e os dados da mensalidade, registra a abertura e pede ao cm a mensagem de origem e a tarefa vinculada à referência da mensalidade; retorna o aceite e, na repetição da mesma cobrança, reutiliza a ocorrência sem novo aviso.",
          "receives": "academia.mensalidadeGerada"
        },
        {
          "functionId": "concluirCobrancaAcademia",
          "description": "Chamado pela rotina, valida o vínculo do título criado com a mensalidade, registra o encerramento e retorna o título à rotina sem notificação humana; repetir retorna o mesmo resultado sem criar outro título."
        }
      ]
    },
    {
      "processId": "registrarCobrancaAssistencia",
      "title": "Registrar cobrança da assistência técnica",
      "description": "Cria um título a receber quando chega a entrega de uma ordem de serviço da assistência técnica.",
      "trigger": {
        "kind": "event",
        "event": "assistenciaTecnica.ordemServicoEntregue"
      },
      "tasks": [
        {
          "taskId": "criarTituloDaOrdem",
          "kind": "mechanical",
          "entityRef": "TituloReceber",
          "effect": "create",
          "next": [],
          "description": "Crie o título com o pagador, o valor, o vencimento e a referência da ordem de serviço de origem.",
          "icon": "receipt"
        }
      ],
      "room": "exclusive",
      "functions": [
        {
          "functionId": "abrirCobrancaAssistencia",
          "description": "Chamado pela assistência técnica, valida a origem e os dados da cobrança, registra a abertura e pede ao cm a mensagem de origem e a tarefa vinculada à referência da ordem de serviço; retorna o aceite e, na repetição da mesma cobrança, reutiliza a ocorrência sem novo aviso.",
          "receives": "assistenciaTecnica.ordemServicoEntregue"
        },
        {
          "functionId": "concluirCobrancaAssistencia",
          "description": "Chamado pela rotina, valida o vínculo do título criado com a ordem de serviço, registra o encerramento e retorna o título à rotina sem notificação humana; repetir retorna o mesmo resultado sem criar outro título."
        }
      ]
    }
  ],
  "journeyDecisions": [
    {
      "journeyId": "receberTitulo",
      "inProcess": true,
      "processId": "receberNoCaixa"
    },
    {
      "journeyId": "estornarRecebimentoDoDia",
      "inProcess": false
    },
    {
      "journeyId": "acompanharRecebiveis",
      "inProcess": false
    },
    {
      "journeyId": "consultarTitulosVencidos",
      "inProcess": false
    },
    {
      "journeyId": "emitirExtratoPagador",
      "inProcess": false
    },
    {
      "journeyId": "consultarPosicaoNoPortal",
      "inProcess": false
    },
    {
      "journeyId": "pagarTituloNoPortal",
      "inProcess": false
    }
  ]
} as const satisfies Ns5Readonly<Ns5WorkflowsArtifact>;

export type FinanceiroWorkflowsType = typeof financeiroWorkflows;

export default financeiroWorkflows;
