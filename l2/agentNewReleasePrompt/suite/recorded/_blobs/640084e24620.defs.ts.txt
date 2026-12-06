/// <mls fileReference="_102047_/l4/repoHost/ontology/RepositoryItem.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const repoHostEntityRepositoryItem = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "repoHost",
  "entityId": "RepositoryItem",
  "title": "Item do repositório",
  "description": "Pasta ou arquivo do repositório de conteúdo, listado por caminho (path) e lido do serviço de hospedagem (GitHub) usando a configuração do repositório.",
  "displayField": "path",
  "relationships": {},
  "capabilities": {},
  "rules": [],
  "kind": "external",
  "connectionId": "github",
  "record": {
    "fields": {
      "path": {
        "type": "string",
        "required": true,
        "title": "Caminho",
        "description": "Caminho completo do item dentro do repositório, exatamente como o GitHub entrega; é a referência que este módulo guarda para localizar a pasta ou o arquivo."
      },
      "name": {
        "type": "string",
        "required": true,
        "title": "Nome",
        "description": "Nome da pasta ou do arquivo, sem o caminho."
      },
      "type": {
        "type": "enum",
        "required": true,
        "values": [
          {
            "value": "file",
            "title": "Arquivo"
          },
          {
            "value": "dir",
            "title": "Pasta"
          },
          {
            "value": "symlink",
            "title": "Link simbólico"
          },
          {
            "value": "submodule",
            "title": "Submódulo"
          }
        ],
        "title": "Tipo",
        "description": "Tipo do item no GitHub: pasta ou arquivo, além de link simbólico e submódulo."
      },
      "sha": {
        "type": "string",
        "title": "SHA",
        "description": "Identificador SHA do arquivo no GitHub, entregue para arquivos e usado em gravações e alterações."
      },
      "size": {
        "type": "integer",
        "title": "Tamanho",
        "description": "Tamanho do arquivo em bytes, entregue pelo GitHub para arquivos."
      },
      "encoding": {
        "type": "string",
        "title": "Codificação",
        "description": "Codificação do conteúdo entregue pelo GitHub (base64 para arquivos)."
      },
      "content": {
        "type": "text",
        "display": "onRequest",
        "title": "Conteúdo",
        "description": "Conteúdo do arquivo em base64, entregue pelo GitHub apenas quando o arquivo é lido com o conteúdo solicitado."
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type RepoHostEntityRepositoryItemType = typeof repoHostEntityRepositoryItem;

export default repoHostEntityRepositoryItem;
