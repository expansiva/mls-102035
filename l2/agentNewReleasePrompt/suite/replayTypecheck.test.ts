/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/suite/replayTypecheck.test.ts" enhancement="_blank" />

// Test support (no tests here): one TypeScript program over the `.defs.ts` of every replayed candidate.
// The method is the one of `solution/helpers/ns4TypedArtifacts.test.ts`: virtual files in a compiler host, the paths of
// `tsconfig.base.json`, `types: []`, strict. The candidate files of all the rounds go in ONE program, so the cost of
// parsing `solution/types.ts` is paid once; the diagnostics are then split by file.

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export interface TypecheckFile {
  /** Unique name of the virtual file (`<round>/<kind>/<path>`); it lives under `mls-102047/l4/` like the real L4. */
  key: string;
  text: string;
}

export interface TypecheckDiagnostic {
  code: number;
  line: number;
  text: string;
}

const BASE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../');

function virtualPath(key: string): string {
  return resolve(BASE_ROOT, 'mls-102047/l4/_replay', key);
}

/** Diagnostics of each file, by key. A file with no diagnostic has an empty list. */
export function typecheckDefs(files: readonly TypecheckFile[]): Map<string, TypecheckDiagnostic[]> {
  const options: ts.CompilerOptions = {
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    baseUrl: BASE_ROOT,
    paths: { '/_102035_/*': ['./mls-102035/*'], '/_102034_/*': ['./mls-102034/*'] },
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    types: [],
  };
  const sources = new Map(files.map(file => [virtualPath(file.key), file.text]));
  const host = ts.createCompilerHost(options);
  const originalGetSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) => {
    const text = sources.get(fileName);
    return text === undefined
      ? originalGetSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile)
      : ts.createSourceFile(fileName, text, languageVersion, true, ts.ScriptKind.TS);
  };
  const program = ts.createProgram({
    rootNames: [...sources.keys(), resolve(BASE_ROOT, 'types/mls.d.ts')],
    options,
    host,
  });
  const byKey = new Map<string, TypecheckDiagnostic[]>(files.map(file => [file.key, []]));
  const keyOf = new Map(files.map(file => [virtualPath(file.key), file.key]));
  for (const diagnostic of ts.getPreEmitDiagnostics(program)) {
    const key = diagnostic.file ? keyOf.get(diagnostic.file.fileName) : undefined;
    if (!key || !diagnostic.file) continue;
    const at = diagnostic.start === undefined ? 0 : diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line + 1;
    byKey.get(key)?.push({ code: diagnostic.code, line: at, text: ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ').slice(0, 200) });
  }
  return byKey;
}
