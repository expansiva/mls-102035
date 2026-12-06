/// <mls fileReference="_102047_/l4/comandaRestaurante/journeys/gerenteCadastraEditaMenuItems.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const gerenteCadastraEditaMenuItemsJourney = {
  "business": {
    "goal": "Cadastrar novos itens do cardápio com nome e preço e editar itens existentes.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "kind": "locate",
        "title": "Localizar item do cardápio",
        "entity": "MenuItem",
        "stepId": "locateMenuItem",
        "description": "Encontrar no cardápio o item para cadastrar ou editar."
      },
      {
        "kind": "act",
        "title": "Cadastrar item",
        "effect": "create",
        "entity": "MenuItem",
        "stepId": "createMenuItem",
        "description": "Registrar um novo item no cardápio com nome e preço."
      },
      {
        "kind": "act",
        "title": "Editar item",
        "effect": "update",
        "entity": "MenuItem",
        "stepId": "updateMenuItem",
        "description": "Alterar o nome ou o preço de um item existente."
      }
    ],
    "title": "Cadastrar e editar itens do cardápio",
    "outcome": {
      "evidence": [
        "Item cadastrado com nome e preço",
        "Item editado"
      ],
      "statement": "O cardápio está atualizado com os itens cadastrados e editados."
    },
    "actorRef": "gerente"
  },
  "journeyId": "gerenteCadastraEditaMenuItems",
  "schemaVersion": "2026-09-10-ns5-journey-v1"
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type GerenteCadastraEditaMenuItemsJourneyType = typeof gerenteCadastraEditaMenuItemsJourney;

export default gerenteCadastraEditaMenuItemsJourney;
