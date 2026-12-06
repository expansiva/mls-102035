/// <mls fileReference="_102047_/l4/comandaRestaurante/journeys/index.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyIndexArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comandaRestauranteJourneyIndex = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "moduleName": "comandaRestaurante",
  "journeys": [
    {
      "journeyId": "openTabAndAddItems",
      "actorRef": "garcom",
      "title": "Abrir comanda e lançar itens"
    },
    {
      "journeyId": "cancelTabItem",
      "actorRef": "garcom",
      "title": "Cancelar item da comanda"
    },
    {
      "journeyId": "closeTab",
      "actorRef": "caixa",
      "title": "Fechar comanda"
    },
    {
      "title": "Cadastrar e editar mesas",
      "actorRef": "gerente",
      "journeyId": "gerenteCadastraEditaMesas"
    },
    {
      "title": "Cadastrar e editar itens do cardápio",
      "actorRef": "gerente",
      "journeyId": "gerenteCadastraEditaMenuItems"
    },
    {
      "title": "Ver mesas e abrir comanda",
      "actorRef": "garcom",
      "journeyId": "garcomVerMesasEAbrirComanda"
    }
  ],
  "systemDecisions": []
} as const satisfies Ns5Readonly<Ns5JourneyIndexArtifact>;

export type ComandaRestauranteJourneyIndexType = typeof comandaRestauranteJourneyIndex;

export default comandaRestauranteJourneyIndex;
