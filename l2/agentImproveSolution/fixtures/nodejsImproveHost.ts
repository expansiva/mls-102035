/// <mls fileReference="_102035_/l2/agentImproveSolution/fixtures/nodejsImproveHost.ts" enhancement="_blank" />

// Test host for the agent: an in-memory `mls.stor` holding the L4 fixture of the module, the prompts and the schema.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setModuleRoot } from '/_102035_/l2/solution/fs.js';

export const PROJECT = 102047;
export const MODULE = 'compras';
export const AGENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(AGENT_DIR, 'fixtures/compras');

type Info = { project: number; level: number; folder: string; shortName: string; extension: string };
export type Stored = Info & {
  status: string; versionRef: string; content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
};

export function keyOf(info: Info): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function put(files: Record<string, Stored>, info: Info, content: string): void {
  const file: Stored = {
    ...info, status: 'changed', versionRef: '1', content,
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  files[keyOf(info)] = file;
}

function seedL4(files: Record<string, Stored>, dir: string, rel = ''): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const next = join(dir, entry.name);
    const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) { seedL4(files, next, nextRel); continue; }
    if (!entry.name.endsWith('.defs.ts')) continue;
    put(files, {
      project: PROJECT, level: 4, folder: rel ? `${MODULE}/${rel}` : MODULE,
      shortName: entry.name.slice(0, -'.defs.ts'.length), extension: '.defs.ts',
    }, readFileSync(next, 'utf8'));
  }
}

function seedAgentFile(files: Record<string, Stored>, rel: string): void {
  const slash = rel.lastIndexOf('/');
  const name = rel.slice(slash + 1);
  const dot = name.lastIndexOf('.');
  put(files, {
    project: 102035, level: 2, folder: `agentImproveSolution/${rel.slice(0, slash)}`,
    shortName: name.slice(0, dot), extension: name.slice(dot),
  }, readFileSync(join(AGENT_DIR, rel), 'utf8'));
}

/**
 * Every key the stor was asked to create or to give new content, in order. `addOrUpdateFile` is what the real
 * `createStorFile` calls for a new file, and `localStor.setContent` is the write itself: both are logged, so a
 * test can say exactly which files a step touched.
 */
export const storWrites: string[] = [];

/** Installs the host and returns its files. */
export function installImproveHost(): Record<string, Stored> {
  const files: Record<string, Stored> = {};
  storWrites.length = 0;
  seedL4(files, FIXTURE);
  for (const rel of ['steps/research20/prompt.md', 'steps/moscow30/prompt.md', 'schemas/suggestions.schema.json',
    'steps/notes25/prompt.md', 'schemas/notes.schema.json',
    'steps/practices27/prompt.md', 'schemas/practices.schema.json']) {
    seedAgentFile(files, rel);
  }
  for (const name of readdirSync(join(AGENT_DIR, 'practices'))) {
    if (name.endsWith('.md')) seedAgentFile(files, `practices/${name}`);
  }
  const stor = {
    files,
    getKeyToFile: keyOf,
    addOrUpdateFile: async (info: Info): Promise<Stored> => {
      storWrites.push(`add ${keyOf(info)}`);
      const file: Stored = {
        ...info, status: 'new', versionRef: '0', content: '',
        getValueInfo: async () => ({ content: file.content }),
        getContent: async () => file.content,
      };
      files[keyOf(info)] = file;
      return file;
    },
    localStor: {
      setContent: async (file: Stored, value: { content: string }): Promise<void> => {
        storWrites.push(`set ${keyOf(file)}`);
        file.content = value.content;
        files[keyOf(file)] = file;
      },
      deleteFile: async (file: Stored): Promise<void> => {
        storWrites.push(`delete ${keyOf(file)}`);
        delete files[keyOf(file)];
      },
    },
  };
  (globalThis as unknown as { mls: unknown }).mls = { actualProject: PROJECT, stor };
  setModuleRoot(MODULE, null);
  return files;
}

/** The text of a stored file, by its info. */
export function storedText(files: Record<string, Stored>, info: Info): string {
  const file = files[keyOf(info)];
  if (!file) throw new Error(`No such stored file: ${keyOf(info)}`);
  return file.content;
}

/** A recorded model answer: a JSON file of `fixtures/answers`, written by hand in the shape the engine hands to the after hook. */
export function recordedAnswer(name: string): unknown {
  return JSON.parse(readFileSync(join(AGENT_DIR, 'fixtures/answers', `${name}.json`), 'utf8')) as unknown;
}

/** The request the module was generated from, as the fixture holds it. */
export function fixtureSourcePrompt(): string {
  const source = readFileSync(join(FIXTURE, 'module.defs.ts'), 'utf8');
  const match = /"sourcePrompt":\s*("(?:[^"\\]|\\.)*")/u.exec(source);
  if (!match) throw new Error('The fixture module has no sourcePrompt.');
  return JSON.parse(match[1]) as string;
}
