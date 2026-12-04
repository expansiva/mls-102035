/// <mls fileReference="_102047_/l4/compras/rules.defs.ts" enhancement="_blank"/>

import type { Ns5RulesArtifactV2, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasRules = {
  "schemaVersion": "2026-09-16-ns5-rules-v2",
  "moduleName": "compras",
  "rules": {
    "solicitacaoCompleta": "Uma solicitação de compra só pode ser enviada quando contém produto, quantidade, justificativa e data necessária preenchidos.",
    "quantidadePositiva": "A quantidade de uma solicitação de compra deve ser maior que zero.",
    "autorizacaoRequerOpcao": "Uma solicitação de compra só pode ser autorizada quando o gerente escolhe uma opção de fornecedor e preço pesquisada.",
    "rejeicaoRequerMotivo": "Uma solicitação de compra só pode ser rejeitada quando o motivo da rejeição é informado.",
    "precoPositivo": "O preço unitário combinado de um produto de fornecedor deve ser maior que zero.",
    "fornecedorProdutoUnico": "O mesmo fornecedor não pode fornecer o mesmo produto mais de uma vez no cadastro de produtos e preços.",
    "maxTresOpcoesPorSolicitacao": "Uma solicitação de compra pode ter no máximo três opções de fornecedor e preço pesquisadas.",
    "pedidoDeSolicitacaoAutorizada": "Todo pedido de compra deve ser gerado a partir de uma solicitação de compra autorizada.",
    "recebimentoQuantidadeValida": "A quantidade recebida em um recebimento deve ser maior que zero e, somada aos recebimentos anteriores do pedido, não pode ultrapassar a quantidade do pedido de compra.",
    "recebimentoPedidoEmAberto": "Um recebimento só pode ser registrado para um pedido de compra que ainda não foi totalmente recebido."
  }
} as const satisfies Ns5Readonly<Ns5RulesArtifactV2>;

export type ComprasRulesType = typeof comprasRules;

export default comprasRules;
