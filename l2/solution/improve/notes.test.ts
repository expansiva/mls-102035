/// <mls fileReference="_102035_/l2/solution/improve/notes.test.ts" enhancement="_blank"/>
import assert from 'node:assert/strict';
import test from 'node:test';
import { readCurrentL4ReleaseId } from '/_102035_/l2/solution/candidate/moduleRevision.js';
import { tobeArtifactFileInfo, type Ns5TobeArtifactPath } from '/_102035_/l2/solution/candidate/tobePaths.js';
import type { Ns5FileInfo } from '/_102035_/l2/solution/fs.js';
import {
  IMPROVE_NOTES_SCHEMA_VERSION,
  improveNotesInfo,
  readImproveNotes,
  replaceImproveNotes,
  type ImproveNote,
  type ImproveNoteDraft,
} from '/_102035_/l2/solution/improve/notes.js';

const project = 102035;
const moduleName = 'sample';

/** A store holding the L4 of one module, so the current release id can be resolved. */
function installStor() {
  const previous = (globalThis as { mls?: unknown }).mls;
  const files: Record<string, unknown> = {};
  const contents = new Map<string, string>();
  const keyOf = (info: Ns5FileInfo) => `${info.project}:${info.level}:${info.folder || ''}:${info.shortName}${info.extension}`;
  const add = (info: Ns5FileInfo, content: string, status = 'unchanged') => {
    const key = keyOf(info);
    contents.set(key, content);
    const file = {
      ...info,
      status,
      versionRef: '1',
      getContent: async () => contents.get(key) || '',
      getValueInfo: async () => ({ content: contents.get(key) || '' }),
    };
    files[key] = file;
    return file;
  };
  (globalThis as { mls?: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: Ns5FileInfo) => add(info, '', 'new'),
      localStor: {
        setContent: async (file: Ns5FileInfo, value: { content: string }) => { contents.set(keyOf(file), value.content); },
      },
    },
  };
  const l4: Array<[Ns5TobeArtifactPath, object]> = [
    ['module.defs.ts', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName }],
    ['journeys/index.defs.ts', { schemaVersion: 'fixture', journeys: [] }],
    ['ontology/index.defs.ts', { schemaVersion: 'fixture', entities: [] }],
    ['rules.defs.ts', { schemaVersion: 'fixture' }],
    ['workflows.defs.ts', { schemaVersion: 'fixture' }],
    ['access.defs.ts', { schemaVersion: 'fixture' }],
    ['integration.defs.ts', { schemaVersion: 'fixture' }],
  ];
  for (const [path, value] of l4) {
    add(tobeArtifactFileInfo(project, moduleName, path, 'asis'), `export const fixture = ${JSON.stringify(value)} as const;\n`);
  }
  return {
    text: (layer: 1 | 2) => contents.get(keyOf(improveNotesInfo(project, moduleName, layer))),
    put: (layer: 1 | 2, content: string) => { add(improveNotesInfo(project, moduleName, layer), content); },
    breakL4: () => { add(tobeArtifactFileInfo(project, moduleName, 'module.defs.ts', 'asis'), '', 'deleted'); },
    restore: () => { (globalThis as { mls?: unknown }).mls = previous; },
  };
}

function draft(subject: string, extra: Partial<ImproveNoteDraft> = {}): ImproveNoteDraft {
  return {
    subject,
    l4Names: ['Item.value'],
    l4Says: 'nothing',
    decided: `decided about ${subject}`,
    ifWrong: 'the person sees a wrong value',
    l4ShouldSay: 'the allowed values',
    importance: 'should',
    ...extra,
  };
}

async function stored(layer: 1 | 2): Promise<ImproveNote[]> {
  return (await readImproveNotes(project, moduleName, layer))?.notes ?? [];
}

test('a missing file reads null and the first write fills what the code adds', async () => {
  const stor = installStor();
  try {
    assert.equal(await readImproveNotes(project, moduleName, 1), null);
    const result = await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA',
      units: [
        { where: 'unitOne', notes: [draft('first', { l4Names: [], importance: 'none' })] },
        { where: 'unitTwo', origin: 'code', notes: [draft('second')] },
      ],
    });
    assert.deepEqual(result, { path: 'l1/sample/improve.defs.ts', added: 2, removed: 0, refused: [] });
    const file = await readImproveNotes(project, moduleName, 1);
    assert.equal(file?.schemaVersion, IMPROVE_NOTES_SCHEMA_VERSION);
    assert.equal(file?.moduleName, moduleName);
    assert.equal(file?.lastId, 2);
    const revision = await readCurrentL4ReleaseId(project, moduleName);
    const [first, second] = file!.notes;
    assert.deepEqual(first, {
      ...draft('first', { l4Names: [], importance: 'none' }),
      id: 'n1', at: first!.at, producer: 'producerA', where: 'unitOne', origin: 'model', l4Revision: revision,
    });
    assert.equal(new Date(first!.at).toISOString(), first!.at);
    assert.equal(second!.id, 'n2');
    assert.equal(second!.origin, 'code');
  } finally {
    stor.restore();
  }
});

test('a file that is unreadable, of another module or of another version is an error and is kept', async () => {
  const stor = installStor();
  try {
    const good = { schemaVersion: IMPROVE_NOTES_SCHEMA_VERSION, moduleName, lastId: 0, notes: [] };
    const cases: Array<[string, RegExp]> = [
      ['', /unreadable/],
      ['{ not json', /unreadable/],
      ['null', /schemaVersion/],
      [JSON.stringify({ ...good, schemaVersion: 'other' }), /schemaVersion/],
      [JSON.stringify({ ...good, moduleName: 'another' }), /moduleName/],
      [JSON.stringify({ ...good, notes: undefined }), /partial/],
    ];
    for (const [content, expected] of cases) {
      stor.put(1, content);
      await assert.rejects(readImproveNotes(project, moduleName, 1), expected);
      await assert.rejects(replaceImproveNotes(project, moduleName, 1, {
        producer: 'producerA', units: [{ where: 'unitOne', notes: [draft('first')] }],
      }), expected);
      assert.equal(stor.text(1), content);
    }
  } finally {
    stor.restore();
  }
});

test('replacing a unit leaves every other note as it was, another producer of the same where included', async () => {
  const stor = installStor();
  try {
    await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA',
      units: [{ where: 'unitOne', notes: [draft('old')] }, { where: 'unitTwo', notes: [draft('untouched')] }],
    });
    await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerB', units: [{ where: 'unitOne', notes: [draft('other producer')] }],
    });
    const kept = (await stored(1)).filter(note => note.subject !== 'old');
    const result = await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where: 'unitOne', notes: [draft('new')] }],
    });
    assert.equal(result.added, 1);
    assert.equal(result.removed, 1);
    const after = await stored(1);
    assert.deepEqual(after.map(note => note.subject), ['untouched', 'other producer', 'new']);
    for (const note of kept) {
      assert.ok(stor.text(1)!.includes(JSON.stringify(note, null, 2).replace(/^/gm, '    ')));
    }
  } finally {
    stor.restore();
  }
});

test('an empty list removes and a number is never given again', async () => {
  const stor = installStor();
  try {
    await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where: 'unitOne', notes: [draft('first'), draft('second')] }],
    });
    const removal = await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where: 'unitOne', notes: [] }],
    });
    assert.equal(removal.removed, 2);
    assert.equal(removal.added, 0);
    assert.deepEqual(await stored(1), []);
    await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where: 'unitOne', notes: [draft('third')] }],
    });
    assert.deepEqual((await stored(1)).map(note => note.id), ['n3']);
  } finally {
    stor.restore();
  }
});

test('two writes at the same time are both kept', async () => {
  const stor = installStor();
  try {
    await Promise.all(['unitOne', 'unitTwo'].map(where => replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where, notes: [draft(where)] }],
    })));
    const notes = await stored(1);
    assert.deepEqual(notes.map(note => note.where).sort(), ['unitOne', 'unitTwo']);
    assert.deepEqual(notes.map(note => note.id).sort(), ['n1', 'n2']);
  } finally {
    stor.restore();
  }
});

test('a note without subject, decided or a known importance is refused and the good ones enter', async () => {
  const stor = installStor();
  try {
    const noSubject = draft('', { decided: 'something' });
    const noDecided = draft('blank decision', { decided: '  ' });
    const badImportance = draft('odd', { importance: 'urgent' as ImproveNoteDraft['importance'] });
    const absent = null as unknown as ImproveNoteDraft;
    const result = await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA',
      units: [
        { where: 'unitOne', notes: [noSubject, draft('good'), noDecided, absent] },
        { where: 'unitTwo', notes: [badImportance, draft('also good')] },
      ],
    });
    assert.equal(result.added, 2);
    assert.deepEqual(result.refused, [
      { where: 'unitOne', note: noSubject, reason: 'missing subject' },
      { where: 'unitOne', note: noDecided, reason: 'missing decided' },
      { where: 'unitOne', note: absent, reason: 'missing subject' },
      { where: 'unitTwo', note: badImportance, reason: 'unknown importance' },
    ]);
    assert.deepEqual((await stored(1)).map(note => [note.id, note.subject]), [['n1', 'good'], ['n2', 'also good']]);
  } finally {
    stor.restore();
  }
});

test('an accepted draft with missing or mistyped optional fields is written in the shape of the type', async () => {
  const stor = installStor();
  try {
    const bare = { subject: 'bare', decided: 'kept', importance: 'must' } as unknown as ImproveNoteDraft;
    const mistyped = draft('mistyped', {
      l4Names: 'Item.value', l4Says: 1, ifWrong: null, l4ShouldSay: ['x'],
    } as unknown as Partial<ImproveNoteDraft>);
    const result = await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where: 'unitOne', notes: [bare, mistyped] }],
    });
    assert.equal(result.added, 2);
    assert.deepEqual(result.refused, []);
    for (const note of await stored(1)) {
      assert.deepEqual([note.l4Names, note.l4Says, note.ifWrong, note.l4ShouldSay], [[], '', '', '']);
    }
  } finally {
    stor.restore();
  }
});

test('a call that only removes does not depend on the L4', async () => {
  const stor = installStor();
  try {
    await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where: 'unitOne', notes: [draft('first')] }],
    });
    stor.breakL4();
    const before = stor.text(1);
    await assert.rejects(replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where: 'unitOne', notes: [draft('second')] }],
    }), /L4/);
    assert.equal(stor.text(1), before);
    const removal = await replaceImproveNotes(project, moduleName, 1, {
      producer: 'producerA', units: [{ where: 'unitOne', notes: [draft('')] }],
    });
    assert.deepEqual([removal.added, removal.removed, removal.refused.length], [0, 1, 1]);
    assert.deepEqual(await stored(1), []);
  } finally {
    stor.restore();
  }
});

test('L1 and L2 each write in their own place', async () => {
  const stor = installStor();
  try {
    for (const layer of [1, 2] as const) {
      const result = await replaceImproveNotes(project, moduleName, layer, {
        producer: 'producerA', units: [{ where: 'unitOne', notes: [draft(`layer ${layer}`)] }],
      });
      assert.equal(result.path, `l${layer}/sample/improve.defs.ts`);
    }
    for (const layer of [1, 2] as const) {
      assert.deepEqual((await stored(layer)).map(note => [note.id, note.subject]), [['n1', `layer ${layer}`]]);
    }
  } finally {
    stor.restore();
  }
});

test('the notebook is a defs file with no import, and odd text comes back as it was', async () => {
  const stor = installStor();
  try {
    const odd = 'a ` crase, "aspas", \'simples\', */ fim, ${x} \\ e\nlinha export const y = {';
    for (const layer of [1, 2] as const) {
      await replaceImproveNotes(project, moduleName, layer, {
        producer: 'producerA', units: [{ where: odd, notes: [draft(odd, { l4Names: [odd], l4Says: odd })] }],
      });
      const source = stor.text(layer)!;
      assert.ok(source.startsWith(`/// <mls fileReference="_${project}_/l${layer}/sample/improve.defs.ts" enhancement="_blank"/>\n\nexport const improve = {`));
      assert.ok(source.endsWith('} as const;\n\nexport default improve;\n'));
      assert.doesNotMatch(source, /^import /mu);
      const [note] = await stored(layer);
      assert.deepEqual([note!.where, note!.subject, note!.decided, note!.l4Names, note!.l4Says],
        [odd, odd, `decided about ${odd}`, [odd], odd]);
    }
  } finally {
    stor.restore();
  }
});

test('a bare object is read too, and a cut defs file is unreadable', async () => {
  const stor = installStor();
  try {
    const bare = { schemaVersion: IMPROVE_NOTES_SCHEMA_VERSION, moduleName, lastId: 0, notes: [] };
    stor.put(1, JSON.stringify(bare));
    assert.deepEqual(await readImproveNotes(project, moduleName, 1), bare);
    stor.put(1, 'export const improve = {"schemaVersion": ');
    await assert.rejects(readImproveNotes(project, moduleName, 1), /unreadable: l1\/sample\/improve\.defs\.ts/u);
  } finally {
    stor.restore();
  }
});
