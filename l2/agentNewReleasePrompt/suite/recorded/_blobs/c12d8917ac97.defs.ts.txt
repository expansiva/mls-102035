/// <mls fileReference="_102047_/l4/conteudo/workflows.defs.ts" enhancement="_blank"/>

import type { Ns5WorkflowsArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoWorkflows = {
  "schemaVersion": "2026-09-17-ns5-workflows-v3",
  "moduleName": "conteudo",
  "processes": [
    {
      "processId": "sincronizarRepositorio",
      "title": "Sincronizar repositório de conteúdo",
      "description": "Quando o GitHub avisa que o repositório de conteúdo mudou por fora, atualizar a lista de pastas e arquivos do módulo.",
      "trigger": {
        "kind": "event",
        "event": "github.repositoryChanged"
      },
      "tasks": [
        {
          "taskId": "atualizarListaConteudo",
          "kind": "mechanical",
          "entityRef": "ContentFile",
          "effect": "update",
          "entityEffects": [
            {
              "entityId": "ContentFile",
              "effects": [
                "update"
              ]
            },
            {
              "entityId": "ContentFolder",
              "effects": [
                "update"
              ]
            }
          ],
          "next": [],
          "description": "Atualizar a lista de arquivos markdown e pastas (blog, docs, site) do módulo conforme a mudança vinda do GitHub."
        }
      ],
      "room": "exclusive",
      "functions": [
        {
          "functionId": "abrirSincronizacao",
          "description": "Chamado pelo cm quando o GitHub entrega github.repositoryChanged. Valida o aviso de mudança, abre a ocorrência e pede ao cm a mensagem de origem e a Task que referencia o registro; retorna a ocorrência aberta. Chamadas repetidas do mesmo aviso não abrem nova ocorrência.",
          "receives": "github.repositoryChanged"
        },
        {
          "functionId": "concluirSincronizacao",
          "description": "Chamado pelo cm para avançar a sincronização. Valida que a mudança ainda não foi aplicada, grava a atualização da lista em ContentFile e ContentFolder, registra o progresso, encerra a etapa e notifica o cm; retorna a ocorrência concluída. Repetir não aplica a mesma mudança duas vezes."
        }
      ]
    },
    {
      "processId": "publicarEdicao",
      "title": "Publicar edição de conteúdo",
      "description": "Editar um arquivo markdown, gravar no repositório e registrar a publicação no histórico do módulo.",
      "trigger": {
        "kind": "manual",
        "actorRef": "editor"
      },
      "tasks": [
        {
          "taskId": "editarArquivo",
          "kind": "human",
          "actorRef": "editor",
          "journeyRef": "editarSalvarArquivo",
          "next": [
            "registrarHistoricoEdicao"
          ],
          "description": "O editor localiza, revisa e salva as alterações do arquivo markdown no repositório.",
          "icon": "pencil"
        },
        {
          "taskId": "registrarHistoricoEdicao",
          "kind": "mechanical",
          "entityRef": "PublicationHistory",
          "effect": "create",
          "entityEffects": [
            {
              "entityId": "PublicationHistory",
              "effects": [
                "create"
              ]
            }
          ],
          "next": [],
          "description": "Registrar no histórico a edição publicada, com o autor e a data.",
          "icon": "history"
        }
      ],
      "room": "person",
      "functions": [
        {
          "functionId": "abrirPublicacaoEdicao",
          "description": "Chamado pela tela quando o editor inicia a edição de um arquivo. Abre a ocorrência, pede ao cm a mensagem de origem e a Task que referencia o ContentFile, define o editor como pessoa da etapa e retorna a tarefa do editor. Repetir não abre nova ocorrência."
        },
        {
          "functionId": "avancarPublicacaoEdicao",
          "description": "Chamado pelo cm após o editor concluir a jornada de edição. Valida que o arquivo foi gravado no repositório, cria o registro de PublicationHistory com autor e data, registra o progresso, encerra a etapa e notifica o cm; retorna a ocorrência. Repetir não cria o histórico duas vezes."
        },
        {
          "functionId": "decidirEditorEdicao",
          "description": "Chamado para decidir a pessoa da etapa humana: retorna o editor dono da ocorrência."
        }
      ]
    },
    {
      "processId": "publicarNovoConteudo",
      "title": "Publicar novo conteúdo",
      "description": "Criar um novo arquivo markdown em uma pasta do repositório e registrar a publicação no histórico.",
      "trigger": {
        "kind": "manual",
        "actorRef": "editor"
      },
      "tasks": [
        {
          "taskId": "criarArquivo",
          "kind": "human",
          "actorRef": "editor",
          "journeyRef": "criarConteudo",
          "next": [
            "registrarHistoricoCriacao"
          ],
          "description": "O editor escolhe a pasta, define título e texto e grava o novo arquivo markdown no repositório."
        },
        {
          "taskId": "registrarHistoricoCriacao",
          "kind": "mechanical",
          "entityRef": "PublicationHistory",
          "effect": "create",
          "entityEffects": [
            {
              "entityId": "PublicationHistory",
              "effects": [
                "create"
              ]
            }
          ],
          "next": [],
          "description": "Registrar no histórico o novo conteúdo publicado, com o autor e a data.",
          "icon": "history"
        }
      ],
      "room": "person",
      "functions": [
        {
          "functionId": "abrirPublicacaoConteudo",
          "description": "Chamado pela tela quando o editor inicia a criação de um conteúdo. Abre a ocorrência, pede ao cm a mensagem de origem e a Task que referencia a ContentFolder, define o editor como pessoa da etapa e retorna a tarefa do editor. Repetir não abre nova ocorrência."
        },
        {
          "functionId": "avancarPublicacaoConteudo",
          "description": "Chamado pelo cm após o editor concluir a jornada de criação. Valida que o novo arquivo foi criado no repositório, cria o registro de PublicationHistory com autor e data, registra o progresso, encerra a etapa e notifica o cm; retorna a ocorrência. Repetir não cria o histórico duas vezes."
        },
        {
          "functionId": "decidirEditorCriacao",
          "description": "Chamado para decidir a pessoa da etapa humana: retorna o editor dono da ocorrência."
        }
      ]
    }
  ],
  "journeyDecisions": [
    {
      "journeyId": "explorarConteudo",
      "inProcess": false
    },
    {
      "journeyId": "editarSalvarArquivo",
      "inProcess": true,
      "processId": "publicarEdicao"
    },
    {
      "journeyId": "criarConteudo",
      "inProcess": true,
      "processId": "publicarNovoConteudo"
    },
    {
      "journeyId": "consultarHistorico",
      "inProcess": false
    }
  ]
} as const satisfies Ns5Readonly<Ns5WorkflowsArtifact>;

export type ConteudoWorkflowsType = typeof conteudoWorkflows;

export default conteudoWorkflows;
