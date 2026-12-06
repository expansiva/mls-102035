/// <mls fileReference="_102047_/l1/tarefas/layer_2_application/workflows/processoTarefa.ts" enhancement="_blank"/>
import { AppError, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { resolveRepository } from '/_102034_/l1/server/layer_2_application/repositoryRegistry.js';
import { createOccurrenceContext, occurrenceRecordId } from '/_102034_/l1/workflow/index.js';
import type { OccurrenceKey } from '/_102034_/l1/workflow/index.js';
import { workflowEngine, workflowPlans, transitionTo } from '/_102047_/l1/tarefas/layer_1_external/adapters/workflow/engine.js';
import type { TarefaRepository } from '/_102047_/l1/tarefas/layer_2_application/ports/tarefaRepository.js';
import { aceitar } from '/_102047_/l1/tarefas/layer_2_application/usecases/aceitar.js';
import { createItemChecklist } from '/_102047_/l1/tarefas/layer_2_application/usecases/createItemChecklist.js';
import { createTarefa, type CreateTarefaInput } from '/_102047_/l1/tarefas/layer_2_application/usecases/createTarefa.js';
import { devolver } from '/_102047_/l1/tarefas/layer_2_application/usecases/devolver.js';
import { enviarParaRevisao } from '/_102047_/l1/tarefas/layer_2_application/usecases/enviarParaRevisao.js';
import { iniciar } from '/_102047_/l1/tarefas/layer_2_application/usecases/iniciar.js';
import { retomar } from '/_102047_/l1/tarefas/layer_2_application/usecases/retomar.js';
import { updateItemChecklist, type UpdateItemChecklistInput } from '/_102047_/l1/tarefas/layer_2_application/usecases/updateItemChecklist.js';
import type { ItemChecklist } from '/_102047_/l1/tarefas/layer_3_domain/entities/itemChecklist.js';
import type { Tarefa } from '/_102047_/l1/tarefas/layer_3_domain/entities/tarefa.js';

export interface AbrirOcorrenciaTarefaInput extends Omit<CreateTarefaInput, 'prioridade'> {
  prioridade: Tarefa['prioridade'];
  itensChecklist?: Array<{
    ordem: ItemChecklist['ordem'];
    details: Pick<ItemChecklist['details'], 'descricao' | 'concluido'>;
  }>;
}
export interface AbrirOcorrenciaTarefaOutput {
  occurrenceId: string;
  tarefaId: Tarefa['id'];
}
export interface AvancarEtapaTarefaInput {
  tarefaId: Tarefa['id'];
  transicao: string;
  motivoDevolucao?: Tarefa['details']['motivoDevolucao'];
  itemChecklist?: UpdateItemChecklistInput;
}
export interface AvancarEtapaTarefaOutput {
  status: Tarefa['status'];
}
export interface DefinirQuemAgeAgoraInput {
  tarefaId: Tarefa['id'];
}
export interface DefinirQuemAgeAgoraOutput {
  quemAgeAgora?: Tarefa['details']['quemAgeAgora'];
}
export interface TrocarResponsavelOcorrenciaInput {
  tarefaId: Tarefa['id'];
  novoResponsavelId: Tarefa['responsavelId'];
}
export interface TrocarResponsavelOcorrenciaOutput {
  tarefaId: Tarefa['id'];
  responsavelId: Tarefa['responsavelId'];
  status: Tarefa['status'];
}
export interface CancelarOcorrenciaTarefaInput {
  tarefaId: Tarefa['id'];
}
export interface CancelarOcorrenciaTarefaOutput {
  status: Tarefa['status'];
}

function isCreateTarefaWorkflowInput(input: AbrirOcorrenciaTarefaInput): input is AbrirOcorrenciaTarefaInput & CreateTarefaInput {
  if (typeof input.titulo !== 'string' || typeof input.listaId !== 'string' || typeof input.responsavelId !== 'string') return false;
  if (input.prazo !== undefined && typeof input.prazo !== 'string') return false;
  if (input.tarefaPaiId !== undefined && typeof input.tarefaPaiId !== 'string') return false;
  const details = input.details;
  if (details !== undefined) {
    if (details === null || typeof details !== 'object' || Array.isArray(details)) return false;
    if ('descricao' in details && details.descricao !== undefined && typeof details.descricao !== 'string') return false;
    if ('etiquetas' in details && details.etiquetas !== undefined && (!Array.isArray(details.etiquetas) || !details.etiquetas.every((item: unknown) => typeof item === 'string'))) return false;
  }
  return true;
}

/** Creates a task and opens its occurrence, notifying the responsible person; a repeat returns the existing occurrence. */
export async function abrirOcorrenciaTarefa(input: AbrirOcorrenciaTarefaInput, ctx: RequestContext): Promise<AbrirOcorrenciaTarefaOutput> {
  const person = ctx.sessionContext.person;
  if (!person?.mdmId) {
    throw new AppError('WORKFLOW_IDENTITY_INCOMPLETE', 'The session person is required to create a task.', 503);
  }
  const recordId = occurrenceRecordId(ctx, 'processoTarefa');
  const key: OccurrenceKey = {
    project: '102047',
    module: 'tarefas',
    processId: 'processoTarefa',
    entity: 'Tarefa',
    recordId,
  };
  const repository = resolveRepository<TarefaRepository>(ctx, 'TarefaRepository');
  const stored = (await repository.list({ id: recordId })).find(tarefa => tarefa.id === recordId);
  const existing = await workflowEngine.find(ctx, key);
  if (existing) {
    if (!stored) {
      throw new AppError('TAREFA_NOT_FOUND', 'The task for the existing occurrence was not found.', 404);
    }
    return { occurrenceId: existing.taskId, tarefaId: stored.id };
  }
  let tarefa = stored;
  if (!tarefa) {
    if (!isCreateTarefaWorkflowInput(input)) {
      throw new AppError('INVALID_INPUT', 'The task creation input has invalid fields.', 400);
    }
    const created = await createTarefa(input, createOccurrenceContext(ctx, recordId));
    if (created.id !== recordId) {
      throw new AppError('OCCURRENCE_RECORD_ID_MISMATCH', 'The created task does not have the occurrence record id.', 500);
    }
    tarefa = (await repository.list({ id: recordId })).find(record => record.id === recordId);
    if (!tarefa) {
      throw new AppError('TAREFA_NOT_FOUND', 'The created task could not be read.', 404);
    }
    // journey:criarTarefa/adicionarChecklist: the initial items share the route transaction.
    for (const item of input.itensChecklist ?? []) {
      await createItemChecklist({ tarefaId: recordId, ordem: item.ordem, details: item.details }, ctx);
    }
  }
  const opened = await workflowEngine.open(ctx, {
    key,
    plan: workflowPlans.processoTarefa,
    title: tarefa.titulo,
    firstStep: 'executar',
    actorNow: tarefa.responsavelId,
    owner: tarefa.criadorId,
    origin: { kind: 'screen', by: person.mdmId },
    executor: { kind: 'person', mdmId: person.mdmId },
    room: { mode: 'exclusive' },
    message: { content: `Tarefa: ${tarefa.titulo}` },
  });
  return { occurrenceId: opened.occurrence.taskId, tarefaId: tarefa.id };
}

/** Applies an authorized task transition and advances its occurrence, returning the current status without repeating notifications. */
export async function avancarEtapaTarefa(input: AvancarEtapaTarefaInput, ctx: RequestContext): Promise<AvancarEtapaTarefaOutput> {
  const operation = input.transicao;
  if (operation === 'marcarItem') {
    const item = input.itemChecklist;
    if (!item || item.tarefaId !== input.tarefaId) {
      throw new AppError('CHECKLIST_ITEM_REQUIRED', 'A checklist item belonging to the task is required.', 400, { ruleId: 'itemChecklistSoQuemVeTarefa' });
    }
    const repository = resolveRepository<TarefaRepository>(ctx, 'TarefaRepository');
    const task = (await repository.list({ id: input.tarefaId })).find(record => record.id === input.tarefaId);
    if (!task) throw new AppError('TAREFA_NOT_FOUND', 'Task not found.', 404);
    const key: OccurrenceKey = { project: '102047', module: 'tarefas', processId: 'processoTarefa', entity: 'Tarefa', recordId: task.id };
    const occurrence = await workflowEngine.find(ctx, key);
    if (!occurrence) throw new AppError('OCCURRENCE_NOT_FOUND', 'Task occurrence not found.', 404);
    if (occurrence.done || occurrence.step !== 'executar') {
      throw new AppError('TASK_STEP_CONFLICT', 'The checklist action is not available at the current occurrence step.', 409, { ruleId: 'itemChecklistTarefaNaoEncerrada' });
    }
    // journey:executarTarefa/marcarItem does not change the task status or advance the occurrence.
    await updateItemChecklist(item, ctx);
    return { status: task.status };
  }
  if (operation !== 'iniciar' && operation !== 'enviarParaRevisao' && operation !== 'aceitar' && operation !== 'devolver' && operation !== 'retomar') {
    throw new AppError('INVALID_TASK_TRANSITION', 'The task transition is invalid.', 400);
  }
  const person = ctx.sessionContext.person?.mdmId;
  if (!person) throw new AppError('PERSON_REQUIRED', 'A session person is required.', 403);
  const commandId = ctx.requestMeta?.requestId;
  if (!commandId) throw new AppError('REQUEST_ID_REQUIRED', 'A request id is required.', 400);
  const repository = resolveRepository<TarefaRepository>(ctx, 'TarefaRepository');
  const readTask = async (): Promise<Tarefa> => {
    const records = await repository.list({ id: input.tarefaId });
    const task = records.find(record => record.id === input.tarefaId);
    if (!task) throw new AppError('TAREFA_NOT_FOUND', 'Task not found.', 404);
    return task;
  };
  let task = await readTask();
  const key: OccurrenceKey = {
    project: '102047', module: 'tarefas', processId: 'processoTarefa', entity: 'Tarefa', recordId: task.id,
  };
  let occurrence = await workflowEngine.find(ctx, key);
  if (!occurrence) throw new AppError('OCCURRENCE_NOT_FOUND', 'Task occurrence not found.', 404);
  const reviewing = operation === 'aceitar' || operation === 'devolver';
  const actorRule = reviewing ? 'apenasCriadorRevisa' : 'apenasResponsavelExecuta';
  const expectedPerson = reviewing ? task.criadorId : task.responsavelId;
  if (person !== expectedPerson) {
    throw new AppError('TASK_ACTOR_FORBIDDEN', 'The person cannot perform this task transition.', 403, { ruleId: actorRule });
  }
  const destination = transitionTo[operation];
  if (!destination) throw new AppError('TASK_TRANSITION_NOT_CONFIGURED', 'The task transition has no destination.', 409);
  // A completed transition is a repeat, even when its actor is no longer the current owner.
  if (operation === 'aceitar' && task.status === destination && occurrence.done) return { status: task.status };
  if (operation === 'devolver' && task.status === destination && occurrence.step === 'retomar') return { status: task.status };
  if (operation === 'enviarParaRevisao' && task.status === destination && (occurrence.step === 'aguardarRevisao' || occurrence.step === 'revisar')) return { status: task.status };
  if (operation === 'iniciar' && task.status === destination && occurrence.step === 'executar' && occurrence.history.some(entry => entry.from === 'executar' && entry.step === 'executar' && entry.note === 'iniciar')) return { status: task.status };
  if (operation === 'retomar' && occurrence.step === 'retomar' && task.status === destination && task.details.devolvidaEm && task.details.retomadaEm && task.details.retomadaEm >= task.details.devolvidaEm) return { status: task.status };
  if (occurrence.done) throw new AppError('TASK_OCCURRENCE_CLOSED', 'The task occurrence is already closed.', 409);
  if (occurrence.actorNow !== person) {
    throw new AppError('TASK_ACTOR_NOT_CURRENT', 'The person is not the current task actor.', 403, { ruleId: actorRule });
  }
  const executor = { kind: 'person' as const, mdmId: person };
  // The wait has no timed wake. The reviewer enters the human review step.
  if (reviewing && occurrence.step === 'aguardarRevisao' && task.status === 'emRevisao') {
    const entered = await workflowEngine.advance(ctx, key, {
      commandId, expectedRevision: occurrence.revision, from: 'aguardarRevisao', to: 'revisar',
      actorNow: task.criadorId, executor,
    });
    if (entered.outcome === 'conflict') return { status: (await readTask()).status };
    if (entered.outcome === 'paused' || entered.occurrence.step !== 'revisar') {
      throw new AppError('TASK_REVIEW_NOT_ENTERED', 'The review step could not be entered.', 409);
    }
    occurrence = entered.occurrence;
  }
  const step = occurrence.step;
  const validStep = operation === 'iniciar' ? step === 'executar'
    : operation === 'enviarParaRevisao' ? step === 'executar' || step === 'retomar'
    : operation === 'retomar' ? step === 'retomar'
    : step === 'revisar';
  if (!validStep) throw new AppError('TASK_STEP_CONFLICT', 'The transition is not available at the current occurrence step.', 409);
  // Retomar stays in emAndamento; its timestamps, not status alone, distinguish a repeat.
  const alreadyWritten = operation !== 'retomar' && task.status === destination;
  if (!alreadyWritten) {
    const args = { id: task.id, version: task.version };
    switch (operation) {
      case 'iniciar': await iniciar(args, ctx); break;
      case 'enviarParaRevisao': await enviarParaRevisao(args, ctx); break;
      case 'aceitar': await aceitar(args, ctx); break;
      case 'devolver':
        if (!input.motivoDevolucao?.trim()) {
          throw new AppError('RETURN_REASON_REQUIRED', 'A return reason is required.', 400, { ruleId: 'devolucaoExigeMotivo' });
        }
        await devolver({ ...args, details: { motivoDevolucao: input.motivoDevolucao } }, ctx);
        break;
      case 'retomar': await retomar(args, ctx); break;
    }
    task = await readTask();
    if (task.status !== destination) throw new AppError('TASK_TRANSITION_RESULT_INVALID', 'The task transition did not reach its destination.', 409);
  }
  // Retaking does not leave the human step or change who acts now.
  if (operation === 'retomar') return { status: task.status };
  const to = operation === 'iniciar' ? 'executar'
    : operation === 'enviarParaRevisao' ? 'aguardarRevisao'
    : operation === 'devolver' ? 'retomar' : 'end';
  const actorNow = operation === 'aceitar' ? null
    : operation === 'enviarParaRevisao' ? task.criadorId : task.responsavelId;
  const advanced = await workflowEngine.advance(ctx, key, {
    commandId, expectedRevision: occurrence.revision, from: step, to, actorNow, executor,
    note: operation,
    ...(operation === 'aceitar' ? {} : { message: { content: `A tarefa ${task.titulo} está na situação ${task.status}.` } }),
  });
  if (advanced.outcome === 'conflict') return { status: (await readTask()).status };
  if (advanced.outcome === 'paused' || (to === 'end' ? !advanced.occurrence.done : advanced.occurrence.step !== to)) {
    throw new AppError('TASK_ADVANCE_NOT_COMPLETED', 'The task occurrence could not be advanced.', 409);
  }
  return { status: task.status };
}

/** Resolves the person acting for the task's current step without changing the task or occurrence. */
export async function definirQuemAgeAgora(input: DefinirQuemAgeAgoraInput, ctx: RequestContext): Promise<DefinirQuemAgeAgoraOutput> {
  if (typeof input.tarefaId !== 'string' || !input.tarefaId.trim()) {
    throw new AppError('INVALID_TAREFA_ID', 'A task id is required.', 400, { ruleId: 'quemAgeAgoraPorSituacao' });
  }
  const repository = resolveRepository<TarefaRepository>(ctx, 'TarefaRepository');
  const tarefa = (await repository.list({ id: input.tarefaId })).find((item) => item.id === input.tarefaId);
  if (!tarefa) {
    throw new AppError('TAREFA_NOT_FOUND', 'Task not found.', 404, { ruleId: 'quemAgeAgoraPorSituacao' });
  }
  switch (tarefa.status) {
    case 'concluida':
    case 'cancelada':
      return {};
    case 'emRevisao':
      if (!tarefa.criadorId.trim()) {
        throw new AppError('TASK_CREATOR_MISSING', 'The task creator is missing.', 409, { ruleId: 'quemAgeAgoraPorSituacao' });
      }
      return { quemAgeAgora: tarefa.criadorId };
    case 'aFazer':
    case 'emAndamento':
      if (!tarefa.responsavelId.trim()) {
        throw new AppError('TASK_RESPONSIBLE_MISSING', 'The task responsible person is missing.', 409, { ruleId: 'quemAgeAgoraPorSituacao' });
      }
      return { quemAgeAgora: tarefa.responsavelId };
    default:
      throw new AppError('INVALID_TASK_STATUS', 'The task status is invalid.', 409, { ruleId: 'quemAgeAgoraPorSituacao' });
  }
}

/** Reassigns a task when authorized and updates its occurrence; repeating the same assignment sends no new notice. */
export async function trocarResponsavelOcorrencia(input: TrocarResponsavelOcorrenciaInput, ctx: RequestContext): Promise<TrocarResponsavelOcorrenciaOutput> {
  if (typeof input.tarefaId !== 'string' || !input.tarefaId.trim()) {
    throw new AppError('TAREFA_ID_REQUIRED', 'Task id is required.', 400);
  }
  if (typeof input.novoResponsavelId !== 'string' || !input.novoResponsavelId.trim()) {
    throw new AppError('RESPONSAVEL_REQUIRED', 'A new responsible person is required.', 400, { ruleId: 'responsavelAceitaTarefas' });
  }
  const repository = resolveRepository<TarefaRepository>(ctx, 'TarefaRepository');
  const tarefa = (await repository.list({ id: input.tarefaId })).find(item => item.id === input.tarefaId);
  if (!tarefa) {
    throw new AppError('TAREFA_NOT_FOUND', 'Task not found.', 404);
  }
  const personId = ctx.sessionContext.person?.mdmId;
  const scopes = ctx.sessionContext.actorScope ?? ctx.sessionContext.actorSession.scope ?? [];
  if (!personId || (personId !== tarefa.criadorId && !scopes.includes('tarefas:gestor'))) {
    throw new AppError('REASSIGNMENT_FORBIDDEN', 'Only the creator or a manager may reassign the task.', 403, { ruleId: 'reatribuirApenasCriadorOuGestor' });
  }
  if (tarefa.responsavelId === input.novoResponsavelId) {
    return { tarefaId: tarefa.id, responsavelId: tarefa.responsavelId, status: tarefa.status };
  }
  // The provided contracts do not specify how to read a participant from MDM.
  // Do not change the assignment without verifying that the recipient is active and accepts tasks.
  throw new AppError('PARTICIPANTE_LOOKUP_UNAVAILABLE', 'The participant lookup contract is required to validate the new responsible person.', 500, { ruleId: 'responsavelAceitaTarefas' });
}

/** Cancels an authorized task and closes its occurrence; a repeat returns its current status without another notice. */
export async function cancelarOcorrenciaTarefa(input: CancelarOcorrenciaTarefaInput, ctx: RequestContext): Promise<CancelarOcorrenciaTarefaOutput> {
  if (typeof input.tarefaId !== 'string' || !input.tarefaId.trim()) {
    throw new AppError('INVALID_TAREFA_ID', 'Task id is required.', 400, { ruleId: 'cancelarApenasCriadorOuGestor' });
  }
  const repository = resolveRepository<TarefaRepository>(ctx, 'TarefaRepository');
  const tarefa = (await repository.list({ id: input.tarefaId })).find(item => item.id === input.tarefaId);
  if (!tarefa) {
    throw new AppError('TAREFA_NOT_FOUND', 'Task not found.', 404, { ruleId: 'cancelarApenasCriadorOuGestor' });
  }
  const mdmId = ctx.sessionContext.person?.mdmId;
  if (!mdmId || (mdmId !== tarefa.criadorId && !ctx.sessionContext.actorScope?.includes('tarefas:gestor'))) {
    throw new AppError('CANCELAR_FORBIDDEN', 'Only the creator or a manager may cancel the task.', 403, { ruleId: 'cancelarApenasCriadorOuGestor' });
  }
  if (tarefa.status === 'concluida') {
    throw new AppError('TAREFA_ALREADY_COMPLETED', 'A completed task cannot be cancelled.', 409, { ruleId: 'cancelarApenasCriadorOuGestor' });
  }
  const key: OccurrenceKey = {
    project: '102047',
    module: 'tarefas',
    processId: 'processoTarefa',
    entity: 'Tarefa',
    recordId: tarefa.id,
  };
  const occurrence = await workflowEngine.find(ctx, key);
  if (!occurrence) {
    throw new AppError('OCCURRENCE_NOT_FOUND', 'Task occurrence not found.', 404, { ruleId: 'cancelarApenasCriadorOuGestor' });
  }
  if (occurrence.done) {
    if (tarefa.status === 'cancelada') return { status: tarefa.status };
    throw new AppError('OCCURRENCE_ALREADY_ENDED', 'The task occurrence has already ended.', 409, { ruleId: 'cancelarApenasCriadorOuGestor' });
  }
  const commandId = ctx.requestMeta?.requestId;
  if (!commandId) {
    throw new AppError('REQUEST_ID_REQUIRED', 'A request id is required to cancel the task.', 400, { ruleId: 'cancelarApenasCriadorOuGestor' });
  }
  let current = tarefa;
  if (current.status !== 'cancelada') {
    current = await repository.transition({
      ...current,
      status: 'cancelada',
      details: { ...current.details, canceladaEm: ctx.clock.nowIso() },
    }, 'cancelar');
  }
  const result = await workflowEngine.advance(ctx, key, {
    commandId,
    expectedRevision: occurrence.revision,
    from: occurrence.step,
    to: 'end',
    actorNow: null,
    executor: { kind: 'person', mdmId },
    message: { content: 'A tarefa foi cancelada.' },
  });
  if (result.outcome === 'conflict') {
    const latest = (await repository.list({ id: tarefa.id })).find(item => item.id === tarefa.id);
    if (!latest) {
      throw new AppError('TAREFA_NOT_FOUND', 'Task not found after occurrence conflict.', 404, { ruleId: 'cancelarApenasCriadorOuGestor' });
    }
    return { status: latest.status };
  }
  if (result.outcome === 'paused') {
    throw new AppError('WORKFLOW_CM_BUSY', 'The task occurrence could not be closed while it is paused.', 503, { ruleId: 'avisarQuemAgeAgora' });
  }
  return { status: current.status };
}
