/// <mls fileReference="_102020_/l4/financeiro/ontology/Pagador.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const financeiroEntityPagador = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "financeiro",
  "entityId": "Pagador",
  "title": "Pagador",
  "description": "Pessoa do cadastro mestre vinculada às cobranças recebidas dos módulos de origem. No portal, a pessoa da sessão determina quais títulos e recebimentos podem ser consultados ou pagos.",
  "displayField": "details.identification.name",
  "relationships": {
    "receivables": {
      "relationshipId": "receivablePayer",
      "to": "TituloReceber",
      "via": "TituloReceber.payerId",
      "cardinality": "1:N",
      "title": "Títulos do pagador",
      "description": "Relaciona o pagador aos títulos que o referenciam; cada título pertence a um único pagador, e seus recebimentos seguem o mesmo vínculo para fins de acesso no portal.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Consulta o pagador pelo identificador do cadastro mestre já selecionado ou referenciado no título, para o caixa identificar quem deve pagar e para o gerente financeiro conferir o titular do extrato.",
    "locate.byName": "Localiza pessoas com o papel de pagador por um trecho do nome cadastrado, para o gerente financeiro selecionar de quem vai emitir o extrato.",
    "financeiro.scopePortalToPayer": "Restringe no servidor a consulta de títulos e recebimentos e o pagamento com cartão de títulos em aberto, conferindo o vínculo do título com a pessoa autenticada pela plataforma antes de atender à solicitação do pagador."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-identity-never-in-namespace",
    "rule-person-privacy-consent-required-br-eu",
    "payerPortalOwnRecordsOnly"
  ],
  "writer": "inbound",
  "kind": "role",
  "subtype": "Person",
  "roleTag": "financeiro.Pagador",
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
        "description": "Dados do cadastro mestre apresentados no papel de pagador.",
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
                    "title": "Pessoa física"
                  }
                ],
                "description": "Identifica o registro mestre de pessoa física ao qual se aplica o papel de pagador.",
                "title": "Tipo de cadastro"
              },
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Nome do cadastro mestre usado para localizar o pagador e identificá-lo nos títulos e no extrato.",
                "title": "Nome do pagador"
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
                    "title": "Mesclado"
                  },
                  {
                    "value": "Blocked",
                    "title": "Bloqueado"
                  }
                ],
                "title": "Situação cadastral",
                "description": "Situação da pessoa no cadastro mestre, distinta da situação dos seus títulos."
              },
              "tags": {
                "type": "string",
                "required": true,
                "collection": true,
                "derived": true,
                "description": "Papéis mantidos pela plataforma; a marca financeiro.Pagador identifica a pessoa neste módulo.",
                "title": "Papéis no cadastro mestre"
              }
            },
            "description": "Dados do cadastro mestre usados para identificar e localizar o pagador."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "Dados básicos do cadastro mestre, sem campos selecionados para este papel."
          },
          "person": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "Dados de pessoa física mantidos pela plataforma, sem campos selecionados para este papel."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Dados compartilhados definidos pela organização no cadastro mestre."
          },
          "financeiro": {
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

export type FinanceiroEntityPagadorType = typeof financeiroEntityPagador;

export default financeiroEntityPagador;
