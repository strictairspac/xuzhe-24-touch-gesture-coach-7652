import { meta } from './workspace'
import type { PurgeJob, State } from './types'

const key = meta.slug + ':workspace:v1'

export const workspaceStorageKey = key

function normalizePurges(value: unknown): PurgeJob[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((job): job is PurgeJob => Boolean(job) && typeof job === 'object' && typeof (job as PurgeJob).id === 'string' && typeof (job as PurgeJob).recordId === 'string')
    .map(job => ({
      id: job.id,
      recordId: job.recordId,
      createdAt: typeof job.createdAt === 'string' ? job.createdAt : new Date(0).toISOString(),
      updatedAt: typeof job.updatedAt === 'string' ? job.updatedAt : job.createdAt,
      status: job.status === 'done' || job.status === 'failed' ? job.status : 'pending',
      attempts: typeof job.attempts === 'number' ? job.attempts : 0,
      runIds: Array.isArray(job.runIds) ? job.runIds.filter((id): id is string => typeof id === 'string') : [],
      counts: {
        inputs: job.counts?.inputs ?? 0,
        findings: job.counts?.findings ?? 0,
        marks: job.counts?.marks ?? 0,
        overlays: job.counts?.overlays ?? 0,
        notes: job.counts?.notes ?? 0,
      },
      ...(typeof job.error === 'string' ? { error: job.error } : {}),
      ...(typeof job.finishedAt === 'string' ? { finishedAt: job.finishedAt } : {}),
    }))
}

export function normalizeState(data: unknown): State | undefined {
  if (!data || typeof data !== 'object') return undefined
  const candidate = data as Partial<State>
  if (!Array.isArray(candidate.items) || !Array.isArray(candidate.runs) || !Array.isArray(candidate.handoffs)) return undefined
  const role = candidate.role
  if (role !== 'operator' && role !== 'reviewer' && role !== 'reader') return undefined
  return {
    items: candidate.items,
    runs: candidate.runs,
    handoffs: candidate.handoffs,
    purges: normalizePurges(candidate.purges),
    role,
    revision: typeof candidate.revision === 'number' ? candidate.revision : 0,
  }
}

export function readState(): State | undefined {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return undefined
    return normalizeState(JSON.parse(raw))
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
