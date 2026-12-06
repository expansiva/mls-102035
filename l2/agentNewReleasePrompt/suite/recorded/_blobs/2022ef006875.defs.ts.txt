/// <mls fileReference="_102047_/l4/repoHost/journeys/reviewRepositoryChange.defs.ts" enhancement="_blank"/>

import type { Ns5JourneyArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const reviewRepositoryChangeJourney = {
  "schemaVersion": "2026-09-10-ns5-journey-v1",
  "journeyId": "reviewRepositoryChange",
  "business": {
    "actorRef": "administrador",
    "title": "Revisar mudança do repositório",
    "goal": "Receber e revisar o aviso do serviço quando o repositório muda.",
    "entry": {
      "mode": "fromNotification"
    },
    "steps": [
      {
        "stepId": "reviewChangeNotification",
        "kind": "inspect",
        "entity": "RepositoryChange",
        "title": "Revisar aviso de mudança",
        "description": "Revisa o aviso recebido do serviço de hospedagem sobre a mudança no repositório."
      }
    ],
    "outcome": {
      "statement": "Aviso de mudança do repositório revisado.",
      "evidence": [
        "Aviso de mudança exibido",
        "Mudança do repositório identificada"
      ]
    }
  }
} as const satisfies Ns5Readonly<Ns5JourneyArtifact>;

export type ReviewRepositoryChangeJourneyType = typeof reviewRepositoryChangeJourney;

export default reviewRepositoryChangeJourney;
