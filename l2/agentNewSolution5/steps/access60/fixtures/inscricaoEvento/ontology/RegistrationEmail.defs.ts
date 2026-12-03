/// <mls fileReference="_102047_/l4/inscricaoEvento/ontology/RegistrationEmail.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const inscricaoEventoEntityRegistrationEmail = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "inscricaoEvento",
  "entityId": "RegistrationEmail",
  "title": "E-mail de inscrição",
  "description": "Canal de contato do tipo e-mail informado na inscrição, não usado como login. A referência canônica do endereço normalizado permite impedir uma segunda inscrição no mesmo evento.",
  "displayField": "details.contactChannel.value",
  "relationships": {
    "registrationContactEmail": {
      "relationshipId": "registrationContactEmail",
      "to": "Inscricao",
      "via": "Inscricao.contactEmailId",
      "cardinality": "1:N",
      "title": "Inscrições com este e-mail",
      "description": "Cada inscrição referencia o e-mail informado no envio; essa referência forma, com o evento, a chave de unicidade.",
      "mode": "fk",
      "direction": "to",
      "required": "Ao registrar uma inscrição, a referência ao e-mail é obrigatória."
    },
    "participantContactEmail": {
      "relationshipId": "participantContactEmail",
      "to": "Participant",
      "via": "HasContact",
      "cardinality": "N:1",
      "title": "Participante vinculado ao e-mail",
      "description": "O e-mail de inscrição é vinculado ao participante como canal de contato da plataforma pela relação HasContact.",
      "direction": "to",
      "required": "Ao registrar o e-mail usado na inscrição, o vínculo com o participante é obrigatório."
    }
  },
  "capabilities": {
    "read.byId": "Lê o endereço de contato pela referência canônica da inscrição para que o organizador consulte a lista de inscritos ou a exporte em CSV.",
    "register.createOrAttach": "Cria o canal de e-mail apenas quando não há correspondência pelo tipo e pelo endereço normalizado e, em ambos os casos, vincula o papel ao registro mestre durante a inscrição pública.",
    "link.contact": "Vincula o canal canônico ao participante pela relação HasContact quando o público envia a inscrição.",
    "inscricaoEvento.resolveRegistrationEmail": "Normaliza o endereço recebido e resolve a referência canônica do canal do tipo Email para que o serviço de inscrição pública aplique a unicidade por evento e e-mail."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-identity-never-in-namespace",
    "rule-contact-value-unique-per-type",
    "normalizeRegistrationEmail",
    "oneRegistrationPerEventEmail"
  ],
  "kind": "role",
  "subtype": "ContactChannel",
  "roleTag": "inscricaoEvento.RegistrationEmail",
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
        "description": "Camadas do registro mestre lidas pelo papel de e-mail de inscrição.",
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
                    "value": "ContactChannel",
                    "title": "Canal de contato",
                    "description": "Registro mestre de um canal de contato."
                  }
                ],
                "description": "Identifica o registro mestre como canal de contato.",
                "title": "Subtipo"
              },
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Rótulo do canal no cadastro mestre; o nome do participante pertence ao cadastro da pessoa.",
                "title": "Nome do canal"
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
                "description": "Situação do canal no cadastro mestre, distinta da situação da inscrição."
              }
            },
            "description": "Identificação do canal no cadastro mestre."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "O papel não utiliza campos adicionais desta camada."
          },
          "contactChannel": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "contactType": {
                "type": "enum",
                "required": true,
                "values": [
                  {
                    "value": "Email",
                    "title": "E-mail",
                    "description": "Endereço informado para contato na inscrição, não para acesso."
                  }
                ],
                "title": "Tipo de contato",
                "description": "Restringe o papel a canais do tipo e-mail."
              },
              "value": {
                "type": "string",
                "required": true,
                "description": "Endereço de contato normalizado, armazenado sem máscara no cadastro mestre e usado para resolver a referência canônica da inscrição; não é um login.",
                "title": "Endereço de e-mail"
              },
              "isVerified": {
                "type": "boolean",
                "required": true,
                "title": "Canal verificado",
                "description": "Indica se o cadastro mestre registra o canal como verificado; o simples envio da inscrição não verifica o endereço."
              }
            },
            "description": "Dados do e-mail de contato informados na inscrição."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Camada da organização, sem campos declarados por este papel."
          },
          "inscricaoEvento": {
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

export type InscricaoEventoEntityRegistrationEmailType = typeof inscricaoEventoEntityRegistrationEmail;

export default inscricaoEventoEntityRegistrationEmail;
