/// <mls fileReference="_102047_/l4/conteudo/ontology/ContentFile.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const conteudoEntityContentFile = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "conteudo",
  "entityId": "ContentFile",
  "title": "Arquivo de conteúdo",
  "description": "Arquivo markdown do repositório de conteúdo — um post de blog, uma página de documentação ou uma página do site. O texto de verdade está no repositório; o módulo lê e grava via integração.",
  "displayField": "title",
  "relationships": {
    "publicationFile": {
      "relationshipId": "publicationFile",
      "to": "PublicationHistory",
      "via": "PublicationHistory.contentFileId",
      "cardinality": "1:N",
      "title": "Histórico de publicação",
      "description": "Registros do histórico de publicação que referem-se a este arquivo de conteúdo.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {},
  "rules": [
    "conteudoVerdadeRepositorio",
    "gravacaoViaIntegracao",
    "atualizacaoMudancaExterna",
    "novoConteudoExigePastaTituloTexto"
  ],
  "kind": "external",
  "connectionId": "github",
  "record": {
    "fields": {
      "path": {
        "type": "string",
        "required": true,
        "title": "Caminho",
        "description": "Caminho do arquivo dentro do repositório (pasta + nome, ex.: blog/2024/nova-funcionalidade.md). É a referência exata que o GitHub entrega e que o módulo guarda para apontar para o arquivo, mantida exatamente como o sistema externo a fornece."
      },
      "title": {
        "type": "string",
        "required": true,
        "title": "Título",
        "description": "Título do conteúdo, exibido na lista e na abertura do arquivo; o GitHub o entrega extraído do cabeçalho do markdown."
      },
      "content": {
        "type": "text",
        "title": "Texto (markdown)",
        "description": "Conteúdo do arquivo em markdown, lido do repositório quando o arquivo é aberto. O texto de verdade fica no repositório; o módulo não guarda cópia."
      },
      "sha": {
        "type": "string",
        "title": "Versão (sha)",
        "description": "Identificador da versão atual do arquivo no GitHub, necessário para gravar alterações sem sobrescrever mudanças feitas por fora."
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ConteudoEntityContentFileType = typeof conteudoEntityContentFile;

export default conteudoEntityContentFile;
