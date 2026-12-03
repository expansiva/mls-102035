/// <mls fileReference="_102047_/l4/inscricaoEvento/ontology/Inscricao.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const inscricaoEventoEntityInscricao = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "inscricaoEvento",
  "entityId": "Inscricao",
  "title": "Inscrição",
  "description": "Inscrição de uma pessoa em um evento publicado, única por evento e e-mail normalizado, mesmo após cancelamento. É confirmada se houver vaga; caso contrário, entra na fila por ordem de chegada. O cancelamento de uma inscrição confirmada promove a primeira inscrição em espera, se houver. A consulta e a exportação em CSV usam os registros do próprio evento.",
  "displayField": "id",
  "relationships": {
    "event": {
      "relationshipId": "registrationEvent",
      "to": "Evento",
      "via": "Inscricao.eventId",
      "cardinality": "N:1",
      "title": "Evento da inscrição",
      "description": "Cada inscrição pertence a um único evento, que delimita a fila de espera, a contagem de vagas e a exportação.",
      "mode": "fk",
      "required": true
    },
    "participant": {
      "relationshipId": "registrationParticipant",
      "to": "Participant",
      "via": "Inscricao.participantId",
      "cardinality": "N:1",
      "title": "Participante da inscrição",
      "description": "Cada inscrição identifica a pessoa que a enviou.",
      "mode": "fk",
      "required": true
    },
    "contactEmail": {
      "relationshipId": "registrationContactEmail",
      "to": "RegistrationEmail",
      "via": "Inscricao.contactEmailId",
      "cardinality": "N:1",
      "title": "E-mail da inscrição",
      "description": "Cada inscrição referencia o e-mail usado no envio, que forma com o evento a chave de unicidade.",
      "mode": "fk",
      "required": true
    }
  },
  "capabilities": {
    "create": "Registra a inscrição enviada pelo público com nome e e-mail em um evento publicado, gravando-a como confirmada se houver vaga ou em lista de espera se não houver.",
    "uniqueKey": "Impede um segundo registro para o mesmo evento e a mesma referência canônica de e-mail, mesmo após cancelamento, e informa ao público que o e-mail já foi inscrito.",
    "read.byId": "Consulta a inscrição pelo identificador para que o público veja o resultado do próprio envio ou acesse a própria inscrição, com validação de titularidade pelo servidor.",
    "locate.byColumn": "Localiza a própria inscrição do público no contexto do evento por referências indexadas e usa evento, situação e ordem de chegada para o processo selecionar a primeira da fila.",
    "listByForeignKey": "Lista de forma paginada as inscrições do evento selecionado pela referência do evento, para consulta do organizador autorizado.",
    "count": "Conta todas as inscrições confirmadas do evento, sem aplicar a paginação, para apresentar ao organizador o total de vagas ocupadas e apoiar a decisão de confirmação do módulo.",
    "read.mdmRecord": "Lê o nome no cadastro do participante e o e-mail no canal de contato vinculado, em lote para a consulta e a exportação do organizador autorizado.",
    "transition": "Atualiza a situação após validar a titularidade para o cancelamento pelo público ou a posição na fila e a vaga liberada para a promoção pelo processo.",
    "transaction": "Serializa por evento os envios e as alterações nas vagas em transações do módulo, de modo que o cancelamento de uma inscrição confirmada e a eventual promoção sejam gravados juntos.",
    "inscricaoEvento.exportRegistrationsCsv": "Gera para o organizador autorizado um CSV de toda a lista consultada do evento, com o mesmo escopo e os mesmos filtros da consulta, sem se limitar à página exibida."
  },
  "rules": [
    "publishedEventOnly",
    "uniqueEmailPerEvent",
    "assignRegistrationStatus",
    "recordArrivalOrder",
    "cancelOwnRegistration",
    "promoteFirstWaitlisted",
    "serializeEventSeatChanges",
    "scopeRegistrationAccess",
    "exportCurrentRegistrationList",
    "requireRegistrationContact"
  ],
  "kind": "entity",
  "class": "event",
  "storage": {
    "target": "moduleDatabase",
    "table": "inscricaoevento_inscricao",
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
      "eventId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Evento"
        ],
        "title": "Evento",
        "description": "Evento ao qual a inscrição pertence e que delimita as vagas, a fila de espera, a consulta e a exportação."
      },
      "participantId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Participant"
        ],
        "title": "Participante",
        "description": "Pessoa que enviou a inscrição; o nome é lido do cadastro do participante."
      },
      "contactEmailId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "RegistrationEmail"
        ],
        "title": "E-mail de inscrição",
        "description": "Referência canônica ao e-mail normalizado usado no envio; junto com o evento, impede outra inscrição, mesmo após o cancelamento."
      },
      "status": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "confirmed",
            "title": "Confirmada",
            "description": "A inscrição ocupa uma vaga."
          },
          {
            "value": "waitlisted",
            "title": "Em lista de espera",
            "description": "A inscrição aguarda uma vaga na ordem de chegada."
          },
          {
            "value": "cancelled",
            "title": "Cancelada",
            "description": "A inscrição não ocupa vaga nem participa da fila, mas continua impedindo outro envio com o mesmo e-mail para o evento."
          }
        ],
        "title": "Situação",
        "description": "Situação gravada pelo módulo no envio, no cancelamento ou na promoção."
      },
      "receivedAt": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "title": "Recebida em",
        "description": "Marca de recebimento atribuída pelo servidor no envio, em ordem estritamente crescente por evento para preservar a ordem de chegada mesmo em envios simultâneos; não muda após o cadastro."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Detalhes",
        "description": "Sem dados adicionais; o nome e o e-mail são lidos dos cadastros vinculados."
      }
    }
  },
  "uniqueKeys": [
    [
      "eventId",
      "contactEmailId"
    ]
  ],
  "lifecycleStates": [
    {
      "state": "confirmed",
      "reachedBy": "command"
    },
    {
      "state": "waitlisted",
      "reachedBy": "command"
    },
    {
      "state": "cancelled",
      "reachedBy": "actor"
    }
  ],
  "transitions": [
    {
      "transitionId": "cancelar",
      "from": [
        "confirmed",
        "waitlisted"
      ],
      "to": "cancelled",
      "by": [
        "publico"
      ],
      "description": "Cancela a própria inscrição após validar a titularidade; se ela ocupava uma vaga, aciona a promoção da primeira inscrição em espera do mesmo evento, quando houver.",
      "payload": [],
      "ruleRefs": [
        "cancelOwnRegistration",
        "serializeEventSeatChanges",
        "promoteFirstWaitlisted"
      ]
    },
    {
      "transitionId": "promoverDaListaEspera",
      "from": [
        "waitlisted"
      ],
      "to": "confirmed",
      "by": [],
      "description": "Confirma automaticamente a inscrição mais antiga ainda em espera no mesmo evento quando o cancelamento de uma inscrição confirmada libera uma vaga.",
      "payload": [],
      "ruleRefs": [
        "recordArrivalOrder",
        "promoteFirstWaitlisted",
        "serializeEventSeatChanges"
      ]
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type InscricaoEventoEntityInscricaoType = typeof inscricaoEventoEntityInscricao;

export default inscricaoEventoEntityInscricao;
