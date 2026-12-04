import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState, workspaceStorageKey } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { exportHandoff } from './exports'
import {
  blockingPurgesForRun,
  executePurge,
  isRunPurgeBlocked,
  markPurgeFailed,
  planWithdrawal,
} from './purge'
import type { Handoff, Item, Parameters, Receipt, Role, Snapshot, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], purges: [], role: 'operator' }
  const observers = new Set<() => void>()

  /** 每次操作都以磁盘上的最新状态为底，避免旧页面把已撤回的实录写回。 */
  function freshState(): State {
    return readState() ?? current
  }

  function notify() {
    for (const refresh of observers) refresh()
  }

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      notify()
    }
    return error
  }

  function syncFromStorage() {
    const latest = readState()
    if (latest && latest !== current) {
      current = latest
      notify()
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key === workspaceStorageKey) syncFromStorage()
    })
    window.addEventListener('focus', syncFromStorage)
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') syncFromStorage()
      })
    }
  }

  function runPurgeJob(jobId: string): string {
    const job = current.purges.find(candidate => candidate.id === jobId)
    if (!job) return '清理任务不存在或已被移除。'
    if (job.status === 'done') return ''
    const now = new Date().toISOString()
    try {
      const next = executePurge(current, jobId, now)
      const error = commit(next)
      if (!error) return ''
      // 持久化失败：在当前页面保留“清理失败”的任务，交接页可直接重试。
      const failed = markPurgeFailed(current, jobId, error, now)
      current = failed
      notify()
      return error
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      const failed = markPurgeFailed(current, jobId, '清理演算异常：' + message, now)
      const error = commit(failed)
      if (error) {
        current = failed
        notify()
      }
      return '清理失败：' + message
    }
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    syncFromStorage,
    role(role: Role) { return commit({ ...freshState(), role }) },
    save(source: Item) {
      const base = freshState()
      if (base.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...base, items: [...base.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...base, items: base.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      const base = freshState()
      if (base.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...base, items: base.items.filter(item => item.id !== id) })
    },
    /** 学员撤回一笔实录：移除记录并登记清理任务，随即擦洗全部演算/交接中的名称、分数与轨迹。 */
    withdraw(id: string) {
      const base = freshState()
      if (base.role !== 'operator') return '当前身份仅可查看原始记录。'
      if (!base.items.some(item => item.id === id)) return '该实录不存在，可能已经撤回。'
      if (base.purges.some(job => job.recordId === id && job.status !== 'done')) {
        return '该实录的撤回清理尚未完成，请在教练交接页查看进度或重试。'
      }
      const now = new Date().toISOString()
      const planned = planWithdrawal(base, id, now)
      const error = commit(planned.state)
      if (error) return error
      return runPurgeJob(planned.job.id)
    },
    retryPurge(jobId: string) {
      return runPurgeJob(jobId)
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      const base = freshState()
      if (base.role === 'reader') return '访客仅可查看已有结论。'
      const items = base.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commit({ ...base, runs: [run, ...base.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      const base = freshState()
      if (base.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const run = base.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      if (base.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const blocked = blockingPurgesForRun(base, runId)
      if (blocked.length) {
        const label = blocked.some(job => job.status === 'failed') ? '清理失败' : '清理未完成'
        return `该演算涉及撤回实录（${label}），清理完成前暂停签发。可在教练交接页重试清理。`
      }
      const stats = run.result.stats ?? { total: run.result.findings.length, passed: run.result.findings.filter(f => f.tone === 'good').length, retry: 0, average: 0, invalid: 0 }
      const receipt: Receipt = {
        at: new Date().toISOString(),
        total: stats.total,
        passed: stats.passed,
        retry: stats.retry,
        headline: run.result.headline,
        summary: run.result.summary,
        average: stats.average.toFixed(1),
      }
      const handoff: Handoff = { runId, at: receipt.at, note: note.trim(), receipt }
      return commit({ ...base, handoffs: [handoff, ...base.handoffs] })
    },
    exportRun(runId: string) {
      const base = freshState()
      const run = base.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      const handoff = base.handoffs.find(row => row.runId === runId)
      if (!handoff) return '请先签发交接凭证后再导出。'
      if (isRunPurgeBlocked(base, runId)) return '涉及撤回实录的清理尚未完成，完成前暂不能导出交接凭证。'
      exportHandoff(run, handoff)
      return ''
    },
  }
}

export const workspace = createWorkspace()
