/// <mls fileReference="_102047_/l4/conteudo/ontology/index.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyIndexV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoOntologyIndex = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "conteudo",
  "businessDomain": "Conteúdo institucional — blog, documentação e site — mantido como arquivos markdown no repositório de conteúdo, sem cópia no módulo.",
  "platformOntology": "/_102034_/l4/ontology/mdm.defs.ts",
  "moduleNamespace": {
    "key": "conteudo",
    "description": "Branch details.conteudo of the master records this module has a role on; only this module writes it."
  },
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
      "subtype": "Person"
    }
  ],
  "relationships": [
    {
      "relationshipId": "publicationAuthor",
      "from": "PublicationHistory",
      "to": "Editor",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Cada registro do histórico identifica a pessoa (editor) que publicou o conteúdo.",
      "field": "PublicationHistory.editorId"
    },
    {
      "relationshipId": "publicationFile",
      "from": "PublicationHistory",
      "to": "ContentFile",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Cada registro do histórico refere-se ao arquivo de conteúdo publicado.",
      "field": "PublicationHistory.contentFileId"
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyIndexV3>;

export type ConteudoOntologyIndexType = typeof conteudoOntologyIndex;

export default conteudoOntologyIndex;
