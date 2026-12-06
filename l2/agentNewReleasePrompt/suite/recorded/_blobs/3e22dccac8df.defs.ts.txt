/// <mls fileReference="_102047_/l4/conteudo/ontology/Editor.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoEntityEditor = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "conteudo",
  "entityId": "Editor",
  "title": "Editor",
  "description": "Pessoa da organização que edita e publica conteúdo. É um usuário escolhido da lista de usuários da plataforma; o módulo não a registra.",
  "displayField": "details.identification.name",
  "relationships": {
    "publications": {
      "relationshipId": "publicationAuthor",
      "to": "PublicationHistory",
      "via": "PublicationHistory.editorId",
      "cardinality": "1:N",
      "title": "Publicações",
      "description": "Cada registro do histórico identifica a pessoa (editor) que publicou o conteúdo.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "locate.users": "Escolhe quem é editor na lista de usuários da plataforma, sem registrar nem pedir nome, documento ou consentimento.",
    "read.byId": "Lê o registro de um editor pelo mdmId para exibir o nome em cada linha do histórico de publicações.",
    "locate.byName": "Encontra um editor digitando parte do nome, quando a lista de usuários não basta.",
    "edit.moduleNamespace": "Marca uma pessoa como editor anexando o papel conteudo.Editor ao registro dela."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-identity-never-in-namespace",
    "rule-person-privacy-consent-required-br-eu"
  ],
  "writer": "crud",
  "kind": "role",
  "subtype": "Person",
  "roleTag": "conteudo.Editor",
  "source": "/_102034_/l4/ontology/mdm.defs.ts",
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "indexed": true,
        "derived": true,
        "description": "mdmId; stable through promotion and merge."
      },
      "version": {
        "type": "integer",
        "required": true,
        "derived": true,
        "writePrecondition": true,
        "description": "Bumped by the engine on every write; optimistic concurrency."
      },
      "details": {
        "type": "object",
        "required": true,
        "description": "The JSONB document, as a map of groups (see groups).",
        "fields": {
          "identification": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "subtype": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "derived": true,
                "values": [
                  {
                    "value": "Person",
                    "title": "Pessoa"
                  }
                ],
                "description": "Sempre Person neste papel; decide o ramo do documento.",
                "title": "Subtipo"
              },
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Nome da pessoa editora, como aparece na plataforma; exibido no histórico de publicações.",
                "title": "Nome"
              },
              "status": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "derived": true,
                "values": [
                  {
                    "value": "Active",
                    "title": "Ativo"
                  },
                  {
                    "value": "Inactive",
                    "title": "Inativo"
                  },
                  {
                    "value": "Merged",
                    "title": "Fundido"
                  },
                  {
                    "value": "Blocked",
                    "title": "Bloqueado"
                  }
                ],
                "title": "Situação",
                "description": "Situação do registro na plataforma; filtra editores ativos e inativos."
              },
              "tags": {
                "type": "string",
                "required": true,
                "collection": true,
                "derived": true,
                "description": "Papéis do módulo, como conteudo.Editor; escritos pela plataforma ao anexar o papel.",
                "title": "Papéis"
              }
            },
            "description": "Campos de identificação da plataforma; o módulo só lê o nome e a situação."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "Camada base da plataforma; nada é usado neste papel."
          },
          "person": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "Camada de pessoa física; nada é usado aqui porque o editor é um usuário da plataforma."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Campos promovidos pela organização; o módulo lê e não declara."
          },
          "conteudo": {
            "type": "object",
            "owner": "module",
            "fields": {},
            "description": "Module namespace; the prompt asked for no data of this module about the record."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ConteudoEntityEditorType = typeof conteudoEntityEditor;

export default conteudoEntityEditor;
