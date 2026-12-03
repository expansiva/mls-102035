/// <mls fileReference="_102047_/l4/inscricaoEvento/ontology/Participant.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const inscricaoEventoEntityParticipant = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "inscricaoEvento",
  "entityId": "Participant",
  "title": "Participante",
  "description": "Papel sobre a pessoa cujo nome é informado na inscrição pública, sem exigir conta na organização.",
  "displayField": "details.identification.name",
  "relationships": {
    "registrations": {
      "relationshipId": "registrationParticipant",
      "to": "Inscricao",
      "via": "Inscricao.participantId",
      "cardinality": "1:N",
      "title": "Inscrições do participante",
      "description": "Cada inscrição referencia obrigatoriamente a pessoa que a enviou; uma pessoa pode estar vinculada a várias inscrições.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "registrationEmails": {
      "relationshipId": "participantContactEmail",
      "to": "RegistrationEmail",
      "via": "HasContact",
      "cardinality": "1:N",
      "title": "E-mails de inscrição",
      "description": "Vínculo HasContact do cadastro mestre entre a pessoa e os registros de e-mail usados em suas inscrições.",
      "required": "Ao processar uma inscrição pública, o e-mail informado deve estar vinculado à pessoa."
    }
  },
  "capabilities": {
    "read.byId": "Consulta o nome do participante pelo identificador da pessoa referenciada na inscrição, para a listagem e a exportação em CSV do organizador.",
    "locate.byContact": "Procura uma pessoa já cadastrada pelo canal de e-mail no cadastro mestre, durante o processamento da inscrição pública, sem consultar o índice de login.",
    "register.createOrAttach": "Cria a pessoa quando não existe uma correspondência no cadastro mestre ou vincula o papel inscricaoEvento.Participant à pessoa existente, ao processar a inscrição pública, sem criar conta nem enviar convite.",
    "link.contact": "Vincula o registro RegistrationEmail à pessoa pela relação HasContact, ao processar o e-mail informado pelo público na inscrição."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-identity-never-in-namespace",
    "rule-person-privacy-consent-required-br-eu"
  ],
  "kind": "role",
  "subtype": "Person",
  "roleTag": "inscricaoEvento.Participant",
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
        "description": "Documento da pessoa no cadastro mestre, lido pelo módulo no papel de participante.",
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
                    "title": "Pessoa",
                    "description": "Subtipo ao qual se aplica o papel de participante."
                  }
                ],
                "description": "Subtipo de pessoa física atribuído pela plataforma.",
                "title": "Subtipo"
              },
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Nome informado na inscrição pública, usado para identificar o participante na lista e no CSV do organizador.",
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
                    "title": "Unificado"
                  },
                  {
                    "value": "Blocked",
                    "title": "Bloqueado"
                  }
                ],
                "title": "Situação cadastral",
                "description": "Situação do cadastro mestre da pessoa, independente da confirmação, da espera ou do cancelamento de uma inscrição."
              },
              "countryCode": {
                "type": "string",
                "required": true,
                "indexed": true,
                "pattern": "^[A-Z]{2}$",
                "maxLength": 2,
                "default": "US",
                "description": "Código ISO 3166-1 alfa-2 do cadastro mestre, usado nas regras legais da plataforma, sem ser um campo do formulário público de inscrição.",
                "title": "Código do país"
              },
              "tags": {
                "type": "string",
                "required": true,
                "collection": true,
                "derived": true,
                "description": "Rótulos mantidos pela plataforma, entre eles inscricaoEvento.Participant quando o papel é vinculado à pessoa.",
                "title": "Papéis da pessoa"
              }
            },
            "description": "Identificação da pessoa no cadastro mestre da organização."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "contacts": {
                "type": "object",
                "required": true,
                "collection": true,
                "of": "ContactSummary",
                "derived": true,
                "description": "Resumo mantido pela plataforma dos canais associados à pessoa por HasContact; o e-mail da inscrição é um registro de contato, não um campo do participante.",
                "title": "Resumo dos contatos"
              },
              "relationshipRefs": {
                "type": "object",
                "required": true,
                "derived": true,
                "description": "Referências que a plataforma recalcula ao vincular ou desvincular um canal de contato da pessoa.",
                "title": "Referências de vínculos"
              }
            },
            "description": "Dados compartilhados do cadastro mestre usados para ler os vínculos de contato."
          },
          "person": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "privacyConsent": {
                "type": "object",
                "of": "PrivacyConsent",
                "description": "Consentimento mantido no cadastro mestre e exigido pela plataforma para residentes no Brasil ou na União Europeia.",
                "title": "Consentimento de privacidade"
              }
            },
            "description": "Dados da pessoa física pertinentes às regras de privacidade da plataforma."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Dados compartilhados definidos pela organização; este módulo não declara campos nesta área."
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

export type InscricaoEventoEntityParticipantType = typeof inscricaoEventoEntityParticipant;

export default inscricaoEventoEntityParticipant;
