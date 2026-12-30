# Changelog

- 2026-12-30 (l4_p4_503 s5): def corrigido com valor igual ao da base sai com o texto da base. Os outros corrigidos ganham `// createdAt` de `sealed.manifest.createdAt`. Def que não mudou sai byte a byte.
- 2026-12-30 (l4_p4_503 s1): `assertSafeWrapper` aceita `// createdAt: <ISO>` só no lugar do cabeçalho.
  A mesma frase noutro lugar, ou outro comentário, continua recusada. Nada passa a gravar a data.
- 2026-09-29 (p4_20): `assertSafeWrapper` aceita o wrapper novo do emissor NS5
  (`import type { T, Ns5Readonly }` e `as const satisfies Ns5Readonly<T>`); a forma antiga continua aceita.
- 2026-09-21: materialização byte-preserving, `CandidateSnapshot` exato, marca autoritativa
  `candidateMarkResult` e resultado privado com permit consumível.
- 2026-09-21: publicação condicional integrada no mesmo step por `publishWithPermit`; snapshot fica
  somente em memória e o resultado persistido contém apenas referências e resumo limitado.
- 2026-09-21: retry end-to-end consulta primeiro `replaySubmitted`; IDs são determinísticos e a marca
  transporta o snapshot de saída completo para impedir resultado completed incoerente.
- 2026-09-21: contador de correção passou a integrar a identidade de publicação; antes de marcar,
  `finalize50` recompõe toda a cadeia e reexecuta a validação determinística, recusando estado privado
  adulterado.
