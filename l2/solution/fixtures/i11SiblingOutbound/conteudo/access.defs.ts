/// <mls fileReference="_102047_/l4/conteudo/access.defs.ts" enhancement="_blank"/>

import type { Ns5AccessArtifact, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoAccess = {
  "schemaVersion": "2026-09-12-ns5-access-v3",
  "moduleName": "conteudo",
  "actors": [
    {
      "actorId": "editor",
      "kind": "internal",
      "origin": "named",
      "title": "Editor",
      "description": "Navega pelas pastas do repositório de conteúdo (blog, docs, site), abre, lê, altera e salva arquivos markdown e cria novos conteúdos escolhendo a pasta, o título e o texto.",
      "personEntity": "Editor"
    }
  ],
  "grants": [
    {
      "grantId": "gerenciarConteudo",
      "actorRef": "editor",
      "title": "Gerenciar conteúdo do repositório",
      "description": "Navegar pelas pastas blog, docs e site, abrir, ler, alterar e salvar arquivos markdown e criar novos conteúdos no repositório.",
      "entityRefs": [
        "ContentFolder",
        "ContentFile"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todo o repositório de conteúdo da organização: pastas e arquivos markdown de blog, docs e site."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O editor lê e grava todos os campos das pastas e dos arquivos de conteúdo, incluindo o texto markdown e o sha da versão."
      }
    },
    {
      "grantId": "consultarHistorico",
      "actorRef": "editor",
      "title": "Consultar histórico de publicações",
      "description": "Ver quem publicou cada conteúdo e quando, listando e inspecionando o histórico de publicações.",
      "entityRefs": [
        "PublicationHistory"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todo o histórico de publicações da organização."
      },
      "disclosure": {
        "mode": "fullRecord",
        "description": "O editor lê todos os campos do registro de publicação: autor, arquivo publicado e data."
      }
    },
    {
      "grantId": "selecionarEditores",
      "actorRef": "editor",
      "title": "Selecionar editores",
      "description": "Escolher a pessoa editora na lista de usuários da plataforma e manter o papel de editor do módulo.",
      "entityRefs": [
        "Editor"
      ],
      "dataScope": {
        "mode": "organization",
        "description": "Todos os usuários da organização que podem ser editores de conteúdo."
      },
      "disclosure": {
        "mode": "fieldsOnly",
        "description": "O módulo lê apenas o nome e a situação da pessoa para exibi-la no histórico e filtrar editores ativos.",
        "allowedFields": [
          "Editor.details.identification.name",
          "Editor.details.identification.status"
        ]
      }
    }
  ]
} as const satisfies Ns5Readonly<Ns5AccessArtifact>;

export type ConteudoAccessType = typeof conteudoAccess;

export default conteudoAccess;
