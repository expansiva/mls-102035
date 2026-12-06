/// <mls fileReference="_102047_/l4/organization/registry.defs.ts" enhancement="_blank"/>

import type { Ns4SolutionRegistryArtifact } from '/_102035_/l2/solution/helpers/ns4Types.js';

export const solutionRegistry = {
  "schemaVersion": "ns4-solution-registry-v1",
  "level1SchemaVersion": "2026-09-15-mdm-ontology-v2",
  "modules": [
    {
      "moduleName": "agendaClinica",
      "actors": [
        {
          "actorId": "recepcionista",
          "kind": "internal"
        },
        {
          "actorId": "profissional",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "agendaClinica.Paciente",
          "namespace": "agendaClinica"
        },
        {
          "subtype": "Person",
          "roleTag": "agendaClinica.Profissional",
          "namespace": "agendaClinica"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Paciente",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Profissional",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Consulta",
          "kind": "entity",
          "class": "event"
        }
      ],
      "events": [
        {
          "eventId": "confirmarConsulta",
          "on": "Consulta.confirmarConsulta"
        },
        {
          "eventId": "registrarFalta",
          "on": "Consulta.registrarFalta"
        },
        {
          "eventId": "registrarAtendimento",
          "on": "Consulta.registrarAtendimento"
        }
      ],
      "updatedAt": "2026-10-07T07:16:47.918Z"
    },
    {
      "moduleName": "tarefas",
      "actors": [
        {
          "actorId": "membroEquipe",
          "kind": "internal"
        },
        {
          "actorId": "gestor",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "tarefas.Participante",
          "namespace": "tarefas"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Participante",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Lista",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "Tarefa",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "ChecklistItem",
          "kind": "entity",
          "class": "supporting"
        }
      ],
      "events": [
        {
          "eventId": "tarefaCriada",
          "on": "Tarefa.create"
        },
        {
          "eventId": "tarefaConcluida",
          "on": "Tarefa.aceitar"
        },
        {
          "eventId": "tarefaDevolvida",
          "on": "Tarefa.devolver"
        },
        {
          "eventId": "tarefaCancelada",
          "on": "Tarefa.cancelar"
        }
      ],
      "updatedAt": "2026-12-02T19:40:36.460Z"
    },
    {
      "moduleName": "agents",
      "actors": [
        {
          "actorId": "companyAdmin",
          "kind": "internal"
        },
        {
          "actorId": "organizationMember",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "agents.OrganizationUser",
          "namespace": "agents"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Agent",
          "kind": "external"
        },
        {
          "entityId": "AgentDraft",
          "kind": "external"
        },
        {
          "entityId": "AgentBehavior",
          "kind": "external"
        },
        {
          "entityId": "PersonalConduct",
          "kind": "external"
        },
        {
          "entityId": "AgentSimulation",
          "kind": "external"
        },
        {
          "entityId": "Tool",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "AgentTool",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "PersonToolRestriction",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "ExecutionSummary",
          "kind": "entity",
          "class": "event"
        },
        {
          "entityId": "OrganizationUser",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        }
      ],
      "events": [],
      "updatedAt": "2026-11-18T01:14:40.523Z"
    },
    {
      "moduleName": "telegram",
      "actors": [
        {
          "actorId": "companyAdmin",
          "kind": "internal"
        }
      ],
      "roles": [],
      "generalFields": [],
      "entities": [
        {
          "entityId": "TelegramBot",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "TelegramConversation",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "MessageAudit",
          "kind": "entity",
          "class": "event"
        },
        {
          "entityId": "CmAgent",
          "kind": "external"
        }
      ],
      "events": [],
      "updatedAt": "2026-11-25T21:53:03.697Z"
    },
    {
      "moduleName": "slack",
      "actors": [
        {
          "actorId": "companyAdmin",
          "kind": "internal"
        }
      ],
      "roles": [],
      "generalFields": [],
      "entities": [
        {
          "entityId": "SlackBot",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "SlackConversation",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "MessageAuditRecord",
          "kind": "entity",
          "class": "event"
        },
        {
          "entityId": "Agent",
          "kind": "external"
        }
      ],
      "events": [],
      "updatedAt": "2026-12-02T14:32:51.195Z"
    },
    {
      "moduleName": "compras",
      "actors": [
        {
          "actorId": "comprador",
          "kind": "internal"
        },
        {
          "actorId": "gerenteCompras",
          "kind": "internal"
        },
        {
          "actorId": "almoxarife",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Company",
          "roleTag": "compras.Fornecedor",
          "namespace": "compras"
        },
        {
          "subtype": "Product",
          "roleTag": "compras.Produto",
          "namespace": "compras"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Fornecedor",
          "kind": "role",
          "mdmSubtype": "Company",
          "class": "mdm"
        },
        {
          "entityId": "Produto",
          "kind": "role",
          "mdmSubtype": "Product",
          "class": "mdm"
        },
        {
          "entityId": "ProdutoFornecedor",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "SolicitacaoCompra",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "OpcaoFornecedor",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "PedidoCompra",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "Recebimento",
          "kind": "entity",
          "class": "event"
        },
        {
          "entityId": "PainelCompras",
          "kind": "entity",
          "class": "core"
        }
      ],
      "events": [
        {
          "eventId": "entradaEstoqueRegistrada",
          "on": "Recebimento.create"
        }
      ],
      "updatedAt": "2026-12-03T23:44:08.750Z"
    },
    {
      "moduleName": "hiringPipeline",
      "actors": [
        {
          "actorId": "recruiter",
          "kind": "internal"
        },
        {
          "actorId": "hiringManager",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "hiringPipeline.Candidate",
          "namespace": "hiringPipeline"
        },
        {
          "subtype": "Person",
          "roleTag": "hiringPipeline.HiringManager",
          "namespace": "hiringPipeline"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Candidate",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "HiringManager",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "JobPosition",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "Application",
          "kind": "entity",
          "class": "core"
        }
      ],
      "events": [
        {
          "eventId": "candidateHired",
          "on": "Application.hire"
        },
        {
          "eventId": "jobPositionClosed",
          "on": "JobPosition.closeWhenFilled"
        }
      ],
      "updatedAt": "2026-12-03T23:58:22.310Z"
    },
    {
      "moduleName": "ordenServicio",
      "actors": [
        {
          "actorId": "recepcionista",
          "kind": "internal"
        },
        {
          "actorId": "tecnico",
          "kind": "internal"
        },
        {
          "actorId": "cliente",
          "kind": "external"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "ordenServicio.Cliente",
          "namespace": "ordenServicio"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Cliente",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "OrdenServicio",
          "kind": "entity",
          "class": "core"
        }
      ],
      "events": [
        {
          "eventId": "ordenPresupuestada",
          "on": "OrdenServicio.presupuestar"
        },
        {
          "eventId": "ordenAprobada",
          "on": "OrdenServicio.aprobar"
        },
        {
          "eventId": "ordenRechazada",
          "on": "OrdenServicio.rechazar"
        },
        {
          "eventId": "ordenLista",
          "on": "OrdenServicio.marcarLista"
        },
        {
          "eventId": "ordenEntregada",
          "on": "OrdenServicio.entregar"
        }
      ],
      "updatedAt": "2026-12-04T00:08:11.356Z"
    },
    {
      "moduleName": "mensalidadesAcademia",
      "actors": [
        {
          "actorId": "recepcao",
          "kind": "internal"
        },
        {
          "actorId": "gerencia",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "mensalidadesAcademia.Student",
          "namespace": "mensalidadesAcademia"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Student",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Plan",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "Enrollment",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "MonthlyFee",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "Payment",
          "kind": "entity",
          "class": "event"
        }
      ],
      "events": [
        {
          "eventId": "matriculaRealizada",
          "on": "Enrollment.create"
        },
        {
          "eventId": "matriculaCancelada",
          "on": "Enrollment.cancel"
        },
        {
          "eventId": "mensalidadeGerada",
          "on": "MonthlyFee.create"
        },
        {
          "eventId": "pagamentoRegistrado",
          "on": "Payment.create"
        }
      ],
      "updatedAt": "2026-12-04T00:21:11.137Z"
    },
    {
      "moduleName": "reembolsoDespesas",
      "actors": [
        {
          "actorId": "colaborador",
          "kind": "internal"
        },
        {
          "actorId": "gestorEquipe",
          "kind": "internal"
        },
        {
          "actorId": "financeiro",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "reembolsoDespesas.Colaborador",
          "namespace": "reembolsoDespesas"
        },
        {
          "subtype": "Person",
          "roleTag": "reembolsoDespesas.Gestor",
          "namespace": "reembolsoDespesas"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Despesa",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "Colaborador",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Gestor",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        }
      ],
      "events": [
        {
          "eventId": "despesaAprovada",
          "on": "Despesa.aprovar"
        },
        {
          "eventId": "pagamentoRegistrado",
          "on": "Despesa.registrarPagamento"
        }
      ],
      "updatedAt": "2026-12-04T00:39:40.520Z"
    },
    {
      "moduleName": "repoHost",
      "actors": [
        {
          "actorId": "administrador",
          "kind": "internal"
        }
      ],
      "roles": [],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Repository",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "RepositoryItem",
          "kind": "external"
        },
        {
          "entityId": "File",
          "kind": "external"
        },
        {
          "entityId": "RepositoryChange",
          "kind": "entity",
          "class": "event"
        }
      ],
      "events": [],
      "updatedAt": "2026-12-04T00:57:57.833Z"
    },
    {
      "moduleName": "conteudo",
      "actors": [
        {
          "actorId": "editor",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "conteudo.Editor",
          "namespace": "conteudo"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "ContentFolder",
          "kind": "external"
        },
        {
          "entityId": "ContentFile",
          "kind": "external"
        },
        {
          "entityId": "PublicationHistory",
          "kind": "entity",
          "class": "event"
        },
        {
          "entityId": "Editor",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        }
      ],
      "events": [],
      "updatedAt": "2026-12-04T01:17:43.548Z"
    },
    {
      "moduleName": "financeiro",
      "actors": [
        {
          "actorId": "caixa",
          "kind": "internal"
        },
        {
          "actorId": "gerenteFinanceiro",
          "kind": "internal"
        },
        {
          "actorId": "pagador",
          "kind": "external"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "financeiro.Pagador",
          "namespace": "financeiro"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Pagador",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Titulo",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "Recebimento",
          "kind": "entity",
          "class": "event"
        },
        {
          "entityId": "PainelRecebiveis",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "Extrato",
          "kind": "entity",
          "class": "supporting"
        }
      ],
      "events": [],
      "updatedAt": "2026-12-04T01:34:52.103Z"
    },
    {
      "moduleName": "manutencaoFrota",
      "actors": [
        {
          "actorId": "motorista",
          "kind": "internal"
        },
        {
          "actorId": "gestor",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "manutencaoFrota.Motorista",
          "namespace": "manutencaoFrota"
        },
        {
          "subtype": "AssetVehicle",
          "roleTag": "manutencaoFrota.Veiculo",
          "namespace": "manutencaoFrota"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Motorista",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Veiculo",
          "kind": "role",
          "mdmSubtype": "AssetVehicle",
          "class": "mdm"
        },
        {
          "entityId": "Abastecimento",
          "kind": "entity",
          "class": "event"
        },
        {
          "entityId": "PlanoManutencao",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "OrdemManutencao",
          "kind": "entity",
          "class": "core"
        }
      ],
      "events": [
        {
          "eventId": "abastecimentoRegistrado",
          "on": "Abastecimento.create"
        },
        {
          "eventId": "ordemManutencaoAberta",
          "on": "OrdemManutencao.create"
        },
        {
          "eventId": "saidaOrdemRegistrada",
          "on": "OrdemManutencao.registrarSaida"
        }
      ],
      "updatedAt": "2026-12-04T01:56:16.202Z"
    },
    {
      "moduleName": "inscricaoEvento",
      "actors": [
        {
          "actorId": "organizador",
          "kind": "internal"
        },
        {
          "actorId": "publico",
          "kind": "external"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "inscricaoEvento.Registrant",
          "namespace": "inscricaoEvento"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Registrant",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Event",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "Registration",
          "kind": "entity",
          "class": "event"
        }
      ],
      "events": [
        {
          "eventId": "eventoPublicado",
          "on": "Event.publish"
        },
        {
          "eventId": "inscricaoRealizada",
          "on": "Registration.create"
        },
        {
          "eventId": "inscricaoCancelada",
          "on": "Registration.cancel"
        },
        {
          "eventId": "inscricaoPromovida",
          "on": "Registration.promote"
        }
      ],
      "updatedAt": "2026-12-04T02:29:32.729Z"
    },
    {
      "moduleName": "comandaRestaurante",
      "actors": [
        {
          "actorId": "garcom",
          "kind": "internal"
        },
        {
          "actorId": "caixa",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Product",
          "roleTag": "comandaRestaurante.MenuItem",
          "namespace": "comandaRestaurante"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Table",
          "kind": "entity",
          "class": "supporting"
        },
        {
          "entityId": "MenuItem",
          "kind": "role",
          "mdmSubtype": "Product",
          "class": "mdm"
        },
        {
          "entityId": "Tab",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "TabItem",
          "kind": "entity",
          "class": "event"
        },
        {
          "entityId": "Payment",
          "kind": "entity",
          "class": "event"
        }
      ],
      "events": [
        {
          "eventId": "comandaFechada",
          "on": "Tab.closeTab"
        },
        {
          "eventId": "itemCancelado",
          "on": "TabItem.cancelItem"
        }
      ],
      "updatedAt": "2026-12-04T02:45:08.490Z"
    },
    {
      "moduleName": "locacaoEquipamentos",
      "actors": [
        {
          "actorId": "atendente",
          "kind": "internal"
        },
        {
          "actorId": "gerente",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Person",
          "roleTag": "locacaoEquipamentos.Cliente",
          "namespace": "locacaoEquipamentos"
        },
        {
          "subtype": "AssetEquipment",
          "roleTag": "locacaoEquipamentos.Equipamento",
          "namespace": "locacaoEquipamentos"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Cliente",
          "kind": "role",
          "mdmSubtype": "Person",
          "class": "mdm"
        },
        {
          "entityId": "Equipamento",
          "kind": "role",
          "mdmSubtype": "AssetEquipment",
          "class": "mdm"
        },
        {
          "entityId": "ContratoLocacao",
          "kind": "entity",
          "class": "core"
        },
        {
          "entityId": "ContratoItem",
          "kind": "entity",
          "class": "supporting"
        }
      ],
      "events": [
        {
          "eventId": "contratoLocacaoCriado",
          "on": "ContratoLocacao.create"
        },
        {
          "eventId": "contratoLocacaoDevolvido",
          "on": "ContratoLocacao.devolver"
        }
      ],
      "updatedAt": "2026-12-04T03:01:52.938Z"
    },
    {
      "moduleName": "controleEstoque",
      "actors": [
        {
          "actorId": "estoquista",
          "kind": "internal"
        }
      ],
      "roles": [
        {
          "subtype": "Product",
          "roleTag": "controleEstoque.Product",
          "namespace": "controleEstoque"
        }
      ],
      "generalFields": [],
      "entities": [
        {
          "entityId": "Product",
          "kind": "role",
          "mdmSubtype": "Product",
          "class": "mdm"
        },
        {
          "entityId": "StockMovement",
          "kind": "entity",
          "class": "event"
        }
      ],
      "events": [],
      "updatedAt": "2026-12-04T03:21:52.285Z"
    }
  ]
} as const satisfies Ns4SolutionRegistryArtifact;

export type SolutionRegistryType = typeof solutionRegistry;

export default solutionRegistry;
