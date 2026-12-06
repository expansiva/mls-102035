/// <mls fileReference="_102047_/l4/repoHost/ontology/Repository.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const repoHostEntityRepository = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "repoHost",
  "entityId": "Repository",
  "title": "Repositório de conteúdo",
  "description": "Configuração do repositório de conteúdo hospedado no serviço (GitHub): qual repositório e a chave de acesso, informados pelo administrador.",
  "displayField": "repositoryName",
  "relationships": {
    "repositoryChange": {
      "relationshipId": "repositoryChange",
      "to": "RepositoryChange",
      "via": "RepositoryChange.repositoryId",
      "cardinality": "1:N",
      "title": "Avisos de mudança do repositório",
      "description": "Avisos de mudança recebidos do serviço de hospedagem (GitHub) para o repositório configurado.",
      "mode": "fk",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Lê a configuração do repositório quando o id já é conhecido · findOne({ where: { id } }) na tabela repohost_repository · qualquer módulo que já possui o id da configuração",
    "locate.byColumn": "Lista as configurações de repositório filtradas pelo nome, ordenadas e paginadas · findMany({ where, orderBy, limit, offset }) · a tela do administrador ao localizar o repositório",
    "locate.byText": "Encontra configurações cujo nome contém o texto digitado, em qualquer parte · findMany({ ilike }) sobre o nome · a busca do administrador ao escolher o repositório",
    "count": "Conta as configurações que um filtro encontra, ignorando a página · count() com o mesmo WHERE de findMany · um total na lista de repositórios",
    "create": "Grava uma nova configuração de repositório · insert({ record }) · o administrador na primeira configuração do serviço de hospedagem",
    "update": "Altera o repositório e a chave de acesso informados · update({ where, patch }) · o administrador ao informar ou trocar o repositório e a chave de acesso",
    "delete": "Remove fisicamente a configuração do repositório · delete({ where }) · o administrador ao desativar a integração com o serviço de hospedagem",
    "uniqueKey": "Recusa uma segunda configuração com o mesmo nome de repositório · índice UNIQUE sobre repositoryName · o motor, na gravação"
  },
  "rules": [],
  "kind": "entity",
  "class": "supporting",
  "storage": {
    "target": "moduleDatabase",
    "table": "repohost_repository",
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
      "repositoryName": {
        "type": "string",
        "required": true,
        "indexed": true,
        "title": "Nome do repositório",
        "description": "Nome do repositório de conteúdo no serviço de hospedagem (GitHub), no formato proprietário/repositório, que identifica qual repositório o módulo integra. Informado pelo administrador."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Detalhes",
        "description": "Dados da configuração do repositório que não são filtrados nem ordenados: a chave de acesso do serviço de hospedagem.",
        "fields": {
          "accessKey": {
            "type": "string",
            "required": true,
            "secret": true,
            "display": "never",
            "title": "Chave de acesso",
            "description": "Chave de acesso (token) do serviço de hospedagem (GitHub) usada pelo módulo para autenticar a listagem, a leitura e a gravação de arquivos no repositório. O servidor a usa e nunca a devolve; a tela apenas aceita informar uma nova chave."
          }
        }
      }
    }
  },
  "uniqueKeys": [
    [
      "repositoryName"
    ]
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type RepoHostEntityRepositoryType = typeof repoHostEntityRepository;

export default repoHostEntityRepository;
