/// <mls fileReference="_102047_/l4/conteudo/ontology/ContentFolder.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoEntityContentFolder = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "conteudo",
  "entityId": "ContentFolder",
  "title": "Pasta de conteúdo",
  "description": "Pasta do repositório de conteúdo — blog, docs ou site — que agrupa os arquivos markdown. Vive no repositório; o módulo não guarda cópia.",
  "displayField": "name",
  "relationships": {},
  "capabilities": {},
  "rules": [
    "pastasConteudo"
  ],
  "kind": "external",
  "connectionId": "github",
  "record": {
    "fields": {
      "path": {
        "type": "string",
        "required": true,
        "title": "Caminho",
        "description": "Caminho da pasta no repositório de conteúdo (blog, docs, site), exatamente como o GitHub entrega. É a referência que os arquivos de conteúdo usam para apontar para esta pasta."
      },
      "name": {
        "type": "string",
        "required": true,
        "title": "Nome",
        "description": "Nome da pasta como mostrado no GitHub."
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ConteudoEntityContentFolderType = typeof conteudoEntityContentFolder;

export default conteudoEntityContentFolder;
