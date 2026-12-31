# Changelog

- 2026-12-31: the review20 schema no longer sends `maxItems`. The code still refuses more than 32 operations.
- 2026-09-21: contrato v1 e staging puro em memória, sem execução compartilhada.
- 2026-09-21: política por operação distingue primeira alteração da base e refinamento deliberado de edição candidata; core permanece sem step/intento.
- 2026-09-21: paths filhos alinhados ao gateway: journey/workspace lowerCamel e entidade de ontologia PascalCase.
- 2026-09-21: step privado ligado ao motor com uma chamada estruturada, revalidação de revisão/solicitação, estado privado limitado e esclarecimento sem retentativa; nenhum stor ou downstream habilitado.
