/// <mls fileReference="_102047_/l4/comandaRestaurante/journeys/openTabAndAddItems.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const openTabAndAddItemsJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "openTabAndAddItems",
  "business": {
    "actorRef": "garcom",
    "title": "Abrir comanda e lançar itens",
    "goal": "Abrir uma comanda para uma mesa e registrar os itens consumidos.",
    "entry": {
      "mode": "coldStart"
    },
    "steps": [
      {
        "stepId": "locateTable",
        "kind": "locate",
        "entity": "Table",
        "title": "Localizar mesa",
        "description": "Encontrar a mesa do cliente para abrir a comanda."
      },
      {
        "stepId": "openTab",
        "kind": "act",
        "entity": "Tab",
        "effect": "create",
        "title": "Abrir comanda",
        "description": "Criar a comanda vinculada à mesa para registrar o consumo."
      },
      {
        "stepId": "locateMenuItem",
        "kind": "locate",
        "entity": "MenuItem",
        "title": "Localizar item do cardápio",
        "description": "Encontrar no cardápio o item consumido, com seu preço."
      },
      {
        "stepId": "addTabItem",
        "kind": "act",
        "entity": "TabItem",
        "effect": "create",
        "title": "Lançar item",
        "description": "Adicionar o item à comanda com quantidade e observação."
      }
    ],
    "outcome": {
      "statement": "A comanda está aberta na mesa e os itens consumidos foram registrados.",
      "evidence": [
        "Comanda aberta para a mesa",
        "Itens lançados com quantidade e observação"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type OpenTabAndAddItemsJourneyType = typeof openTabAndAddItemsJourney;

export default openTabAndAddItemsJourney;
