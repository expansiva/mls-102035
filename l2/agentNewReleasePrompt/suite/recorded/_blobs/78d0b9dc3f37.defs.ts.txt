/// <mls fileReference="_102047_/l4/conteudo/ontology/PublicationHistory.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoEntityPublicationHistory = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "conteudo",
  "entityId": "PublicationHistory",
  "title": "Histórico de publicação",
  "description": "Registro de cada publicação de conteúdo: quem (editor) publicou, qual arquivo e quando. Criado ao publicar uma edição ou um novo conteúdo.",
  "displayField": "publishedAt",
  "relationships": {
    "publicationAuthor": {
      "relationshipId": "publicationAuthor",
      "to": "Editor",
      "via": "PublicationHistory.editorId",
      "cardinality": "N:1",
      "title": "Autor da publicação",
      "description": "Cada registro do histórico identifica a pessoa (editor) que publicou o conteúdo.",
      "mode": "fk",
      "required": true
    },
    "publicationFile": {
      "relationshipId": "publicationFile",
      "to": "ContentFile",
      "via": "PublicationHistory.contentFileId",
      "cardinality": "N:1",
      "title": "Arquivo publicado",
      "description": "Cada registro do histórico refere-se ao arquivo de conteúdo publicado.",
      "mode": "fk",
      "required": true
    }
  },
  "capabilities": {
    "create": "Escreve um novo registro de histórico quando uma edição ou um novo conteúdo é publicado; usado pelos processos publicarEdicao e publicarNovoConteudo.",
    "locate.byColumn": "Lista o histórico de publicações filtrado por editor ou por arquivo, ordenado pela data de publicação e paginado; usado na tela de consulta do histórico.",
    "read.byId": "Lê um registro do histórico quando o id já é conhecido; usado para inspecionar autor e data de uma publicação.",
    "listByForeignKey": "Lista as publicações que apontam para um editor ou para um arquivo; usado para mostrar o que cada pessoa publicou e quando.",
    "read.mdmRecord": "Lê o registro do editor (pessoa) apontado por editorId para exibir o nome de quem publicou.",
    "count": "Conta os registros do histórico que um filtro alcança, ignorando a página; usado no total de publicações."
  },
  "rules": [
    "historicoPublicacao"
  ],
  "kind": "entity",
  "class": "event",
  "storage": {
    "target": "moduleDatabase",
    "table": "conteudo_publicationhistory",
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
      "editorId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "to": [
          "Editor"
        ],
        "title": "Editor",
        "description": "A pessoa (editor) que publicou o conteúdo. Preenchida pelo sistema com a pessoa da sessão que executou a publicação; nunca é enviada por uma tela."
      },
      "contentFileId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "to": [
          "ContentFile"
        ],
        "title": "Arquivo de conteúdo",
        "description": "O arquivo de conteúdo publicado no repositório. Preenchido pelo sistema com o arquivo que foi salvo (edição) ou criado (novo conteúdo)."
      },
      "publishedAt": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "filledBy": "system",
        "title": "Publicado em",
        "description": "Data e hora em que a publicação foi gravada no repositório. Preenchida pelo sistema no momento da publicação; é o campo de exibição e a ordenação padrão do histórico."
      },
      "details": {
        "type": "object",
        "required": true,
        "filledBy": "system",
        "description": "Documento JSONB com dados adicionais do registro. Vazio neste módulo: o histórico guarda apenas quem publicou, qual arquivo e quando."
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ConteudoEntityPublicationHistoryType = typeof conteudoEntityPublicationHistory;

export default conteudoEntityPublicationHistory;
