/// <mls fileReference="_102047_/l4/repoHost/ontology/File.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const repoHostEntityFile = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "repoHost",
  "entityId": "File",
  "title": "Arquivo",
  "description": "Arquivo do repositório com o seu conteúdo, lido do serviço de hospedagem (GitHub) e gravado (novo ou alterado) com uma mensagem de registro.",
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
        "description": "Caminho do arquivo dentro do repositório, exatamente como o serviço de hospedagem (GitHub) o entrega; é a referência que este módulo guarda para apontar para o arquivo."
      },
      "name": {
        "type": "string",
        "title": "Nome",
        "description": "Nome do arquivo, o último segmento do caminho no repositório."
      },
      "content": {
        "type": "text",
        "display": "onRequest",
        "title": "Conteúdo",
        "description": "Conteúdo do arquivo, já decodificado; é o que se exibe ao ler o arquivo e o que se envia ao gravar um arquivo novo ou alterado."
      },
      "message": {
        "type": "string",
        "title": "Mensagem de registro",
        "description": "Mensagem de registro (commit message) enviada ao serviço ao gravar um arquivo novo ou alterado."
      },
      "sha": {
        "type": "string",
        "title": "Identificador do conteúdo",
        "description": "Identificador do conteúdo no serviço (SHA do blob); necessário para gravar uma alteração em um arquivo já existente."
      },
      "size": {
        "type": "integer",
        "title": "Tamanho",
        "description": "Tamanho do arquivo em bytes, como o serviço informa."
      },
      "encoding": {
        "type": "string",
        "title": "Codificação",
        "description": "Codificação em que o serviço entrega o conteúdo do arquivo (base64)."
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type RepoHostEntityFileType = typeof repoHostEntityFile;

export default repoHostEntityFile;
