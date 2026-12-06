/// <mls fileReference="_102035_/l2/agentNewReleasePrompt/helpers/newObjectShapes.ts" enhancement="_blank" />

import { nrpJsonValueBlock } from '/_102035_/l2/agentNewReleasePrompt/helpers/jsonBlock.js';
import type { NrpArtifactKind, NrpNewId, NrpNewIdKind } from '/_102035_/l2/agentNewReleasePrompt/steps/triage20/triage20.js';

/**
 * The form of an object the change creates (l4_p4_295). The model invented the form of a new outbound row (l4_p4_288) and of a new
 * process (l4_p4_293) because the prompt showed none. Each type is one sentence with the fields the gates and `types.ts` ask for,
 * then one fixed example. The examples are items of L4 modules in `mls-102047`; `fixtures/newObjectShapes/shapes.json` holds a
 * copy of each source item and the test compares them. Where the source text is not English, only its `title` and `description`
 * are translated. Not covered, because the triage has no new id kind for them: grant, actor, plugin, wake, function,
 * journeyDecision, capability.
 */
export type NrpNewObjectType =
  | 'process' | 'trigger' | 'task' | 'outbound' | 'inbound' | 'connection' | 'externalSystem' | 'field' | 'rule' | 'step' | 'indexRow';

export interface NrpNewObjectShape {
  sentence: string;
  /** The L4 file of the other module that the examples come from; the prompt names the file, not the module. */
  file: string;
  examples: readonly { note?: string; value: unknown }[];
  /** Over the size limit this type keeps only its sentence. */
  cuttable?: true;
}

/** A block over this many characters shows the sentence alone for the types marked `cuttable`. */
export const NRP_NEW_OBJECT_LIMIT = 2500;

export const NRP_NEW_OBJECT_SHAPES: Readonly<Record<NrpNewObjectType, NrpNewObjectShape>> = {
  process: {
    sentence: 'A new process is an object with processId, title, description, trigger (one object) and tasks (at least one task, each with its own taskId); room and functions are optional.',
    file: 'workflows.defs.ts',
    // Source: mls-102047/l4/agents/workflows.defs.ts:125-151
    examples: [{
      value: {
        processId: 'executionRecording',
        title: 'Record an agent execution',
        description: 'When the cm sends the summary of a finished execution, the module records it once for the activity of the agent.',
        trigger: { kind: 'event', event: 'cm.record' },
        tasks: [{
          taskId: 'recordExecution',
          kind: 'mechanical',
          entityRef: 'ExecutionSummary',
          effect: 'create',
          next: [],
          description: 'Store the execution summary with when, how long, cost, actions and results, whether a person took over and the link to the conversation.',
          icon: 'history',
        }],
        room: 'exclusive',
        functions: [{
          functionId: 'recordExecutionSummary',
          description: 'Called by the cm arrival cm.record; validates the agent and the execution identity, writes the summary and returns it; the same execution sent again is not recorded twice and returns the existing summary.',
        }],
      },
    }],
  },
  trigger: {
    sentence: 'A trigger is { kind: "event", event }, { kind: "manual", actorRef } or { kind: "scheduled", schedule }. For an event trigger, event is <Entity>.<transitionId> of a transition the ontology declares, or an arrival the module receives, written <source>.<name> as in the process example.',
    file: 'workflows.defs.ts',
    // Source: mls-102047/l4/compras/workflows.defs.ts:85-88
    examples: [{ value: { kind: 'event', event: 'SolicitacaoCompra.autorizar' } }],
  },
  task: {
    sentence: 'A new task is an object with taskId, kind, next and description. next is the list of the taskIds that follow it; the last task has next [] (never leave next out). A mechanical or llm task also has entityRef and effect (create, update or transition) and, for transition, transitionRef (a transition of entityRef whose by is system, time or []); a human task has actorRef and journeyRef; an alert task has actorRef; a wait task has nothing more.',
    file: 'workflows.defs.ts',
    // Source: mls-102047/l4/telegram/workflows.defs.ts:84-93
    examples: [{
      value: {
        taskId: 'pauseBotByCm',
        kind: 'mechanical',
        entityRef: 'TelegramBot',
        effect: 'transition',
        transitionRef: 'pauseByCm',
        next: [],
        description: 'When the request names a bot, pause it and keep that the cm paused it, when and the reason.',
        icon: 'pause-circle',
      },
    }],
  },
  outbound: {
    sentence: 'A new outbound row is an object with id, kind "event", to ("any", or the sibling module that receives it), event (the event name; use the id), on (<Entity>.create or <Entity>.<transitionId>, of an entity and a transition that exist), description and entityRefs (a list of entities; [] when none).',
    file: 'integration.defs.ts',
    // Source: mls-102047/l4/tarefas/integration.defs.ts:44-54
    examples: [{
      value: {
        id: 'tarefaCancelada',
        kind: 'event',
        to: 'any',
        event: 'tarefaCancelada',
        on: 'Tarefa.cancelar',
        description: 'Published when the creator or the manager cancels a task.',
        entityRefs: ['Tarefa'],
      },
    }],
  },
  inbound: {
    sentence: 'A new inbound row is an object with id, kind "event", from ("organization" or a sibling module), event, description and entityRefs (a list; [] when the row writes through entityEffects, as below). A row that writes an entity also carries entityEffects. Never leave entityRefs out.',
    file: 'integration.defs.ts',
    // Source: mls-102047/l4/compras/integration.defs.ts:25-40 (title and description translated from the Portuguese source)
    examples: [{
      value: {
        id: 'produtoAtualizado',
        kind: 'event',
        from: 'organization',
        event: 'mdmUpdated',
        description: "When the organization's catalog updates a product, the module updates the Produto record.",
        entityRefs: [],
        entityEffects: [{ entityId: 'Produto', effects: ['update'] }],
      },
    }],
  },
  connection: {
    sentence: 'A new call connection is an object with connectionId, operationId, direction "call", usedBy (at least one journeyId.stepId or processId.taskId that exists), description and, when it touches an entity, entityRefs together with effect (read, list, create, update or remove). connectionId and operationId name an operation of a platform connection or of an external system declared in integration.',
    file: 'integration.defs.ts',
    // Source: mls-102047/l4/repoHost/integration.defs.ts:28-40 (title and description translated from the Portuguese source)
    examples: [{
      value: {
        connectionId: 'github',
        operationId: 'readFile',
        direction: 'call',
        usedBy: ['readFile.readFileContent'],
        description: 'Reads the content of the selected file of the repository.',
        entityRefs: ['File'],
        effect: 'read',
      },
    }],
  },
  externalSystem: {
    sentence: 'A new external system is an object with id (lowerCamel; not the id of a platform connection or of a system a sibling module declares), title, description, settings (a list of { id, title, description, secret }; [] when none) and operations (a list of { operationId, direction "call" or "serve", description }; [] when none). Never leave settings or operations out. The operations the module uses are also named by connections rows.',
    file: 'integration.defs.ts',
    cuttable: true,
    // Source: mls-102047/l4/repoHost/integration.defs.ts:73-113 (title and description translated from the Portuguese source)
    examples: [{
      value: {
        id: 'github',
        title: 'GitHub',
        description: "Service that hosts the company's content repository. The module lists the folders and files, reads a file, writes a new or changed file with a log message and receives the notice when the repository changes.",
        settings: [
          { id: 'repository', title: 'Repository', description: 'Which GitHub repository the company uses for its content.', secret: false },
          { id: 'accessKey', title: 'Access key', description: 'Key that gives access to the repository hosting service.', secret: true },
        ],
        operations: [
          { operationId: 'listRepositoryItems', direction: 'call', description: 'Lists the folders and files of the configured repository.' },
          { operationId: 'readFile', direction: 'call', description: 'Reads the content of a file of the repository.' },
          { operationId: 'writeFile', direction: 'call', description: 'Writes a new or changed file in the repository with the log message.' },
          { operationId: 'repositoryChanged', direction: 'serve', description: 'GitHub notifies the module when the repository changes.' },
        ],
      },
    }],
  },
  field: {
    sentence: 'A new field of an entity is an object with type, title and description (required: true when it is required). A field that is a column of the entity table sits directly under record.fields and also has indexed: true; any other field sits under record.fields.details.fields.',
    file: 'ontology file',
    // Sources: mls-102047/l4/tarefas/ontology/Tarefa.defs.ts:226 and mls-102047/l4/agents/ontology/Tool.defs.ts:115
    examples: [
      { note: 'the entry of record.fields.details.fields', value: { descricao: { type: 'text', title: 'Description', description: 'Free description of what is to be done.' } } },
      { note: 'the entry of record.fields, a column', value: { subject: { type: 'string', required: true, indexed: true, title: 'Subject', description: 'Subject inside the module: the second level of the tree.' } } },
    ],
  },
  rule: {
    sentence: 'A new rule is an entry of the rules map: a lowerCamel ruleId and one sentence of business text that is not empty. Add it with an add operation at /rules/<ruleId>, with the text as the value. A rule that an entity or a transition cites must be in this map.',
    file: 'rules.defs.ts',
    // Source: mls-102047/l4/agents/rules.defs.ts:47
    examples: [{ note: 'the entry of rules', value: { activityNewestFirst: "An agent's activity is listed newest first." } }],
  },
  step: {
    sentence: 'A new step of a journey is an object with stepId, kind (locate, inspect, act, decide, handoff or explain), entity (an entity of the module), title and description. explain: the step only explains something to the person; it reads and writes nothing. Its entity is what the explanation is about, and its description is the intention (what the person needs to understand at that point), not the final text. Use it only when the request asks for an explanation or a guidance step. An act step also has effect (create, update or transition) and, for transition, transitionRef.',
    file: 'journey file',
    // Source: mls-102047/l4/hiringPipeline/journeys/rejectApplication.defs.ts:30-38
    examples: [{
      value: {
        stepId: 'rejectWithReason',
        kind: 'act',
        entity: 'Application',
        effect: 'transition',
        transitionRef: 'reject',
        title: 'Reject with reason',
        description: 'Reject the application and record the reason.',
      },
    }],
  },
  indexRow: {
    sentence: 'A new journey is also listed in the journeys of the index, with a row of journeyId, actorRef and title.',
    file: 'journey index',
    // Source: mls-102047/l4/agents/journeys/index.defs.ts:9-13
    examples: [{ value: { journeyId: 'createVirtualEmployee', actorRef: 'companyAdmin', title: 'Create a virtual employee' } }],
  },
};

/** The order the types appear in, whatever the order of the new ids. */
const NEW_OBJECT_ORDER: readonly NrpNewObjectType[] = [
  'process', 'trigger', 'task', 'outbound', 'inbound', 'connection', 'externalSystem', 'field', 'rule', 'step', 'indexRow',
];

/** Types a new id shows by its kind. transition and state have none: `NS5_LIFECYCLE_FORM` already describes them. */
export const NRP_NEW_ID_OBJECT_TYPES: Readonly<Partial<Record<NrpNewIdKind, readonly NrpNewObjectType[]>>> = {
  task: ['process', 'trigger', 'task'],
  event: ['outbound', 'inbound'],
  connection: ['connection', 'externalSystem'],
  field: ['field'],
  rule: ['rule'],
  journey: ['step', 'indexRow'],
};

/** The step and the index row, the same text a new journey id already shows. */
export function nrpJourneyFileShapes(): string {
  return (['step', 'indexRow'] as const).map(type => renderType(type, true)).join('\n\n');
}

function renderType(type: NrpNewObjectType, withExamples: boolean): string {
  const shape = NRP_NEW_OBJECT_SHAPES[type];
  const lines = [shape.sentence];
  if (!withExamples) return lines[0];
  for (const example of shape.examples) {
    const note = example.note ? `; ${example.note}` : '';
    lines.push(`Example from the ${shape.file} of another module (replace its ids and texts${note}):`, nrpJsonValueBlock(example.value));
  }
  return lines.join('\n');
}

/**
 * The form of the objects the change creates in the kind of this call, or '' when the triage listed no new id of this kind.
 * A new id counts when its owner is the kind and its kind has types above. A journey id counts only when no journey file
 * of that id exists yet (`existingJourneyIds`: a listed id whose file exists creates nothing). Access never has a block.
 */
export function nrpNewObjectBlock(
  kind: NrpArtifactKind,
  newIds: readonly NrpNewId[] | undefined,
  existingJourneyIds: readonly string[] = [],
): string {
  if (kind === 'access' || !newIds?.length) return '';
  const wanted = new Set<NrpNewObjectType>();
  for (const item of newIds) {
    if (item.owner !== kind) continue;
    if (item.kind === 'journey' && existingJourneyIds.includes(item.id)) continue;
    for (const type of NRP_NEW_ID_OBJECT_TYPES[item.kind] ?? []) wanted.add(type);
  }
  const types = NEW_OBJECT_ORDER.filter(type => wanted.has(type));
  if (!types.length) return '';
  const render = (cut: boolean) => types
    .map(type => renderType(type, !(cut && NRP_NEW_OBJECT_SHAPES[type].cuttable)))
    .join('\n\n');
  const whole = render(false);
  return whole.length > NRP_NEW_OBJECT_LIMIT ? render(true) : whole;
}
