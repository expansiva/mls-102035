/// <mls fileReference="_102047_/l4/inscricaoEvento/ontology/index.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyIndexV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const inscricaoEventoOntologyIndex = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "inscricaoEvento",
  "businessDomain": "Publicação de eventos e gestão de inscrições públicas, vagas e lista de espera.",
  "platformOntology": "/_102034_/l4/ontology/mdm.defs.ts",
  "moduleNamespace": {
    "key": "inscricaoEvento",
    "description": "Branch details.inscricaoEvento of the master records this module has a role on; only this module writes it."
  },
  "entities": [
    {
      "entityId": "Evento",
      "kind": "entity",
      "class": "core"
    },
    {
      "entityId": "Inscricao",
      "kind": "entity",
      "class": "event"
    },
    {
      "entityId": "Participant",
      "kind": "role",
      "subtype": "Person"
    },
    {
      "entityId": "RegistrationEmail",
      "kind": "role",
      "subtype": "ContactChannel"
    }
  ],
  "relationships": [
    {
      "relationshipId": "registrationEvent",
      "from": "Inscricao",
      "to": "Evento",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Cada inscrição pertence a um único evento, que delimita a fila de espera, a contagem de vagas e a exportação.",
      "field": "Inscricao.eventId"
    },
    {
      "relationshipId": "registrationParticipant",
      "from": "Inscricao",
      "to": "Participant",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Cada inscrição identifica a pessoa que a enviou.",
      "field": "Inscricao.participantId"
    },
    {
      "relationshipId": "registrationContactEmail",
      "from": "Inscricao",
      "to": "RegistrationEmail",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Cada inscrição referencia o e-mail usado no envio, que forma com o evento a chave de unicidade.",
      "field": "Inscricao.contactEmailId"
    },
    {
      "relationshipId": "participantContactEmail",
      "from": "Participant",
      "to": "RegistrationEmail",
      "type": "oneToMany",
      "required": true,
      "mode": "mdmRelationship",
      "description": "O e-mail usado na inscrição é vinculado à pessoa como canal de contato da plataforma.",
      "catalogType": "HasContact"
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyIndexV3>;

export type InscricaoEventoOntologyIndexType = typeof inscricaoEventoOntologyIndex;

export default inscricaoEventoOntologyIndex;
