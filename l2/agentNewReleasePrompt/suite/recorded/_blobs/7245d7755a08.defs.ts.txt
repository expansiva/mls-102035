/// <mls fileReference="_102047_/l4/repoHost/ontology/RepositoryChange.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const repoHostEntityRepositoryChange = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "repoHost",
  "entityId": "RepositoryChange",
  "title": "Mudança no repositório",
  "description": "Aviso recebido do serviço de hospedagem (GitHub) quando o repositório muda, guardado para revisão do administrador.",
  "displayField": "message",
  "relationships": {
    "repository": {
      "relationshipId": "repositoryChange",
      "to": "Repository",
      "via": "RepositoryChange.repositoryId",
      "cardinality": "N:1",
      "title": "Repositório que mudou",
      "description": "Aviso de mudança recebido do serviço de hospedagem (GitHub) para o repositório configurado.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Lê um aviso de mudança pelo id; usado pelo administrador ao revisar o aviso recebido do serviço de hospedagem.",
    "locate.byColumn": "Lista os avisos de mudança filtrados por repositório, ordenados pela data em que a mudança ocorreu; usado na lista de mudanças de um repositório.",
    "locate.byText": "Encontra avisos cuja mensagem contém o texto digitado; usado na caixa de busca sobre a lista de mudanças.",
    "count": "Conta os avisos que um filtro seleciona, ignorando a página; usado para o total no cabeçalho da lista.",
    "listByForeignKey": "Lista os avisos que apontam para um repositório; usado na tela do repositório para mostrar as mudanças recebidas.",
    "create": "Grava um novo aviso quando o serviço de hospedagem envia a mudança; usado pelo processo de entrada (inbound) do módulo."
  },
  "rules": [],
  "writer": "inbound",
  "kind": "entity",
  "class": "event",
  "storage": {
    "target": "moduleDatabase",
    "table": "repohost_repositorychange",
    "kind": "relational"
  },
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "derived": true,
        "indexed": true,
        "title": "Id"
      },
      "version": {
        "type": "integer",
        "required": true,
        "derived": true
      },
      "repositoryId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "to": [
          "Repository"
        ],
        "title": "Repositório",
        "description": "Repositório configurado que sofreu a mudança, preenchido pelo aviso do serviço de hospedagem."
      },
      "message": {
        "type": "string",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "title": "Mensagem",
        "description": "Mensagem da mudança enviada pelo serviço de hospedagem (a mensagem do commit); é o que identifica o aviso na lista e o que o administrador revisa."
      },
      "changedAt": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "title": "Quando mudou",
        "description": "Data e hora em que a mudança ocorreu no repositório, informada pelo serviço de hospedagem; ordena a lista de avisos."
      },
      "details": {
        "type": "object",
        "required": true,
        "filledBy": "system",
        "fields": {
          "branch": {
            "type": "string",
            "filledBy": "system",
            "title": "Branch",
            "description": "Branch (ref) em que a mudança ocorreu, informada pelo serviço de hospedagem."
          },
          "author": {
            "type": "string",
            "filledBy": "system",
            "title": "Autor",
            "description": "Quem fez a mudança, informado pelo serviço de hospedagem."
          },
          "commitRef": {
            "type": "string",
            "filledBy": "system",
            "title": "Identificador do commit",
            "description": "Identificador (SHA) do commit no serviço de hospedagem."
          },
          "changedFiles": {
            "type": "object",
            "collection": true,
            "filledBy": "system",
            "title": "Arquivos alterados",
            "description": "Arquivos e pastas alterados pela mudança, informados pelo serviço de hospedagem.",
            "fields": {
              "path": {
                "type": "string",
                "required": true,
                "filledBy": "system",
                "title": "Caminho",
                "description": "Caminho do arquivo ou pasta alterado."
              },
              "action": {
                "type": "enum",
                "required": true,
                "filledBy": "system",
                "values": [
                  {
                    "value": "added",
                    "title": "Adicionado"
                  },
                  {
                    "value": "modified",
                    "title": "Modificado"
                  },
                  {
                    "value": "removed",
                    "title": "Removido"
                  }
                ],
                "title": "Ação",
                "description": "O que aconteceu com o arquivo ou pasta."
              }
            }
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type RepoHostEntityRepositoryChangeType = typeof repoHostEntityRepositoryChange;

export default repoHostEntityRepositoryChange;
