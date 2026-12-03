/// <mls fileReference="_102047_/l4/inscricaoEvento/ontology/Evento.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const inscricaoEventoEntityEvento = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "inscricaoEvento",
  "entityId": "Evento",
  "title": "Evento",
  "description": "Evento com título, descrição, data, local informado e número de vagas. É cadastrado como rascunho e só recebe inscrições após a publicação. O total de vagas ocupadas é calculado pelas inscrições confirmadas.",
  "displayField": "title",
  "relationships": {
    "registrations": {
      "relationshipId": "registrationEvent",
      "to": "Inscricao",
      "via": "Inscricao.eventId",
      "cardinality": "1:N",
      "title": "Inscrições do evento",
      "description": "As inscrições apontam para o evento e são consultadas por esse vínculo para acompanhar a ocupação, manter a fila de espera e delimitar a exportação em CSV.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "create": "Salva os dados informados pelo organizador em um novo evento com situação de rascunho.",
    "read.byId": "Lê o evento pelo identificador para o organizador e só o retorna ao público quando estiver publicado.",
    "locate.byColumn": "Lista eventos por situação e em ordem de data para o organizador e, na consulta do público, restringe os resultados aos publicados.",
    "locate.byText": "Localiza eventos por parte do título digitado pelo organizador ou pelo público, respeitando a restrição a publicados na busca pública.",
    "transition": "Permite ao organizador publicar um rascunho completo, alterando sua situação para liberar a página pública e as inscrições.",
    "listByForeignKey": "Para o organizador consultar os inscritos, recupera as inscrições pela referência ao evento selecionado.",
    "count": "Apresenta ao organizador o total de vagas ocupadas contando todas as inscrições confirmadas que apontam para o evento, independentemente da paginação.",
    "transaction": "Nas operações de inscrição e cancelamento do público, serializa as decisões de alocação por evento e grava o cancelamento e a eventual promoção na mesma transação.",
    "inscricaoEvento.publicEventPage": "Exibe ao público o título, a descrição, a data e o local do evento consultado pelo identificador, somente se estiver publicado, e oferece acesso à inscrição."
  },
  "rules": [
    "createEventAsDraft",
    "publishCompleteEvent",
    "registrationRequiresPublishedEvent",
    "countConfirmedRegistrations",
    "allocateSeatsByArrival",
    "promoteFirstWaitingRegistration"
  ],
  "kind": "entity",
  "class": "core",
  "storage": {
    "target": "moduleDatabase",
    "table": "inscricaoevento_evento",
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
      "title": {
        "type": "string",
        "required": true,
        "indexed": true,
        "title": "Título",
        "description": "Título exibido na página pública e usado para localizar o evento."
      },
      "eventDate": {
        "type": "date",
        "required": true,
        "indexed": true,
        "title": "Data do evento",
        "description": "Data de realização do evento, exibida na página pública e usada para ordenar a lista de eventos."
      },
      "status": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "draft",
            "title": "Rascunho",
            "description": "Evento salvo pelo organizador, sem página pública e sem aceitar inscrições."
          },
          {
            "value": "published",
            "title": "Publicado",
            "description": "Evento com página pública disponível e apto a receber inscrições."
          }
        ],
        "title": "Situação",
        "description": "Situação que controla a visibilidade pública do evento e o recebimento de inscrições."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Detalhes do evento",
        "description": "Descrição, local informado e número de vagas do evento.",
        "fields": {
          "description": {
            "type": "text",
            "required": true,
            "title": "Descrição",
            "description": "Texto informado pelo organizador para apresentar o evento ao público."
          },
          "venue": {
            "type": "string",
            "required": true,
            "title": "Local",
            "description": "Indicação de onde o evento acontece, conforme informada pelo organizador para exibição na página pública."
          },
          "seatCapacity": {
            "type": "integer",
            "required": true,
            "title": "Número de vagas",
            "description": "Limite de inscrições confirmadas simultaneamente para o evento.",
            "min": 1
          },
          "occupiedSeats": {
            "type": "integer",
            "derived": true,
            "title": "Vagas ocupadas",
            "description": "Ao consultar o evento, conta apenas as inscrições confirmadas vinculadas a ele, sem incluir as inscrições canceladas nem as que ainda estão na lista de espera."
          }
        }
      }
    }
  },
  "lifecycleStates": [
    {
      "state": "draft",
      "reachedBy": "actor"
    },
    {
      "state": "published",
      "reachedBy": "actor"
    }
  ],
  "transitions": [
    {
      "transitionId": "publicar",
      "from": [
        "draft"
      ],
      "to": "published",
      "by": [
        "organizador"
      ],
      "description": "Publica o rascunho com os dados já cadastrados, disponibilizando sua página pública e habilitando o recebimento de inscrições.",
      "payload": [],
      "ruleRefs": [
        "publishCompleteEvent",
        "registrationRequiresPublishedEvent"
      ]
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type InscricaoEventoEntityEventoType = typeof inscricaoEventoEntityEvento;

export default inscricaoEventoEntityEvento;
