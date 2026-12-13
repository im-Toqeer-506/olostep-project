import { EventEmitter } from 'node:events';

export type StreamEventName = 'snapshot' | 'found' | 'classified' | 'checked' | 'done' | 'error';

export type StreamEvent = { event: StreamEventName; payload: unknown };

const emitters = new Map<string, EventEmitter>();
const cleanupTimers = new Map<string, NodeJS.Timeout>();

export function getJobEmitter(jobId: string): EventEmitter {
  let emitter = emitters.get(jobId);
  if (!emitter) {
    emitter = new EventEmitter();
    emitter.setMaxListeners(0);
    emitters.set(jobId, emitter);
  }
  const pending = cleanupTimers.get(jobId);
  if (pending) { clearTimeout(pending); cleanupTimers.delete(jobId); }
  return emitter;
}

export function publish(jobId: string, event: StreamEventName, payload: unknown): void {
  const emitter = emitters.get(jobId);
  if (emitter) emitter.emit('event', { event, payload } satisfies StreamEvent);
}

/** Keeps the emitter alive briefly for late subscribers, then releases it. */
export function retire(jobId: string): void {
  const existing = cleanupTimers.get(jobId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    emitters.delete(jobId);
    cleanupTimers.delete(jobId);
  }, 60_000);
  timer.unref();
  cleanupTimers.set(jobId, timer);
}
