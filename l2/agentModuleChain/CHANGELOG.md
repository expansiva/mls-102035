# agentModuleChain

## 2026-12-24 (l4_p4_451 s2)

- New agent without a model: runs one agent after another until the module has nothing left, with `view.ts` over the
  table `next.ts`, and `nodejsRunChain.ts` for the command line and its smoke.
- `releaseArchive.ts` exports `hasProductTs` and `commandRequest.ts` exports `automaticMustIds`; neither answers
  differently. No prompt, schema or gate changed.
- A file that says a command failed stops only the run that already ran it; a new run sends it once more.
