// Messages fermés entre contextes de l'extension (B-6.4) : P4-T008.
// Un type inconnu ou un champ mal formé est ignoré ; le contrôle `sender.id === chrome.runtime.id` reste au service de fond.

// piggy: types provisoires en attendant le type partagé (P4-T001) ; voie de montée : import type depuis @aziz/shared.
export type ErrorCode = string;
export type Locator = { by: 'name' | 'label' | 'role_text' | 'css'; value: string };
export type BrowserStep = { id: string; action: 'navigate' | 'click' | 'fill' | 'select' | 'wait' | 'manual' | 'assert' | 'extract';
  target?: Locator[]; url?: string; param?: string; output?: string; submits?: boolean; labelKey?: string };
export type RecordedEvent = { seq: number; ms: number; kind: 'navigate' | 'click' | 'fill' | 'select' | 'manual' | 'mark_assert' | 'mark_extract';
  url: string; topOrigin: string; target?: Locator[]; field?: { label?: string; inputType?: string };
  manualReason?: 'login' | 'otp' | 'captcha' | 'attachment' | 'payment'; submits?: boolean };

type Mark = 'assert' | 'extract';

export type Message =
  | { type: 'session.get' }
  | { type: 'session.setup'; cellHost: string }
  | { type: 'session.login' }
  | { type: 'session.logout' }
  | { type: 'session.choose_tenant'; tenantId: string }
  | { type: 'tasks.refresh' }
  | { type: 'task.open'; taskId: string }
  | { type: 'task.decide'; taskId: string; decision: 'approve' | 'reject' }
  | { type: 'replay.start'; taskId: string }
  | { type: 'replay.confirm_submit' }
  | { type: 'replay.continue' }
  | { type: 'replay.abort' }
  | { type: 'record.start'; tabId: number }
  | { type: 'record.stop' }
  | { type: 'record.discard' }
  | { type: 'record.mark'; mark: Mark }
  | { type: 'player.run'; step: BrowserStep; value?: string | number; origins: string[] }
  | { type: 'recorder.arm'; mark?: Mark }
  | { type: 'recorder.stop' }
  | { type: 'recorder.event'; event: Omit<RecordedEvent, 'seq'> };

export type MessageType = Message['type'];

/** Réponse de `player.run` (les autres réponses sont typées par les tâches qui écrivent leurs gestionnaires). */
export type PlayerOutcome = { outcome: 'ok' | 'error' | 'skipped'; reason?: ErrorCode; extracted?: string; ms: number };

const str = (v: unknown): boolean => typeof v === 'string' && v.length > 0;
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const mark = (v: unknown): boolean => v === 'assert' || v === 'extract';
const none = (): boolean => true;

// piggy: `step` et `event` ne sont contrôlés qu'en surface ; voie de montée : checkStepsFile (P4-T002) côté fond, recordedEventsSchema (P4-T005) côté serveur (R20).
const CHECKS: Record<MessageType, (m: Record<string, unknown>) => boolean> = {
  'session.get': none,
  'session.setup': (m) => str(m.cellHost),
  'session.login': none,
  'session.logout': none,
  'session.choose_tenant': (m) => str(m.tenantId),
  'tasks.refresh': none,
  'task.open': (m) => str(m.taskId),
  'task.decide': (m) => str(m.taskId) && (m.decision === 'approve' || m.decision === 'reject'),
  'replay.start': (m) => str(m.taskId),
  'replay.confirm_submit': none,
  'replay.continue': none,
  'replay.abort': none,
  'record.start': (m) => Number.isInteger(m.tabId),
  'record.stop': none,
  'record.discard': none,
  'record.mark': (m) => mark(m.mark),
  'player.run': (m) => obj(m.step) && str(m.step.id) && str(m.step.action)
    && (m.value === undefined || typeof m.value === 'string' || typeof m.value === 'number')
    && Array.isArray(m.origins) && m.origins.every(str),
  'recorder.arm': (m) => m.mark === undefined || mark(m.mark),
  'recorder.stop': none,
  'recorder.event': (m) => obj(m.event) && str(m.event.kind) && !('seq' in m.event),
};

export const MESSAGE_TYPES = Object.keys(CHECKS) as readonly MessageType[];

export function isMessage(value: unknown): value is Message {
  if (!obj(value) || typeof value.type !== 'string' || !Object.hasOwn(CHECKS, value.type)) return false;
  return CHECKS[value.type as MessageType](value);
}
