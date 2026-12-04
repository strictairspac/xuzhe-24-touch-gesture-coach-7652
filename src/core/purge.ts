import type { Finding, Mark, PurgeCounts, PurgeJob, Result, Snapshot, State } from './types'

export const emptyCounts = (): PurgeCounts => ({ inputs: 0, findings: 0, marks: 0, overlays: 0, notes: 0 })

export function newPurgeJob(recordId: string, runIds: string[], now: string): PurgeJob {
  return {
    id: crypto.randomUUID(),
    recordId,
    createdAt: now,
    updatedAt: now,
    status: 'pending',
    attempts: 0,
    runIds: [...runIds],
    counts: emptyCounts(),
  }
}

/** 一份演算快照是否引用了某笔实录（输入清单、发现行、分数标记或叠图路径）。 */
export function runReferencesRecord(run: Snapshot, recordId: string): boolean {
  if (run.inputs.some(input => input.endsWith(' · ' + recordId))) return true
  if (run.result.findings.some(finding => finding.id === recordId)) return true
  if (run.result.plot.marks.some(mark => mark.ownerId === recordId)) return true
  if (run.result.plot.layout?.paths?.some(path => path.ownerId === recordId)) return true
  return false
}

export function affectedRunIds(state: State, recordId: string): string[] {
  return state.runs.filter(run => runReferencesRecord(run, recordId)).map(run => run.id)
}

function recomputeResult(result: Result, findings: Finding[], marks: Mark[]): Result {
  const total = findings.length
  const passed = findings.filter(finding => finding.tone === 'good').length
  const retry = total - passed
  const average = marks.length ? marks.reduce((sum, mark) => sum + mark.value, 0) / marks.length : 0
  const invalid = total - marks.length
  const stats = { total, passed, retry, average: Number(average.toFixed(1)), invalid }
  const headline = total === 0 ? '还没有手势实录' : retry ? `${retry} 笔需要重练` : '本组手势均达标'
  return {
    ...result,
    headline,
    stats,
    metrics: [
      { label: '课卡通过', value: `${passed} / ${total}`, detail: '分值和行程同时达线' },
      { label: '实录均分', value: marks.length ? stats.average.toFixed(1) : '—', detail: '仅纳入触点格式有效的轨迹' },
      { label: '待重录', value: `${invalid} 笔`, detail: '触点或课卡待修正' },
    ],
    findings,
    plot: { ...result.plot, marks },
    notice: '该演算中一笔已撤回实录的名称、分数与轨迹已彻底清除；归属不明的旧叠图已整张撤下。签发交接时的达标笔数与结论保留在交接凭证中。',
  }
}

/**
 * 清除单份演算快照中某笔实录的全部痕迹：
 * 名称（输入清单 / 发现标题 / 分数标记标签 / 叠图标题）、分数（发现分值 / 标记值）、
 * 轨迹（叠图路径）。归属无法确认的旧叠图整张撤下；可确认属于其他实录的叠图保留。
 */
export function scrubRun(run: Snapshot, recordId: string): { run: Snapshot; counts: PurgeCounts } {
  const counts = emptyCounts()
  const legacyName = run.result.findings.find(finding => finding.id === recordId)?.title

  const inputs = run.inputs.filter(input => {
    const hit = input.endsWith(' · ' + recordId)
    if (hit) counts.inputs += 1
    return !hit
  })

  const findings = run.result.findings.filter(finding => {
    if (finding.id === recordId) {
      counts.findings += 1
      return false
    }
    return true
  })

  const marks = run.result.plot.marks.filter(mark => {
    const hit = mark.ownerId === recordId || (!mark.ownerId && Boolean(legacyName) && mark.label === legacyName)
    if (hit) counts.marks += 1
    return !hit
  })

  let plot = run.result.plot
  const layout = plot.layout
  if (layout?.paths?.length) {
    const containsTargetPath = layout.paths.some(path => path.ownerId === recordId)
    // 旧数据的实录轨迹路径没有 ownerId（neutral 虚线是公共课卡参考，不属于学员轨迹）。
    const hasUnattributedTrace = layout.paths.some(path => !path.ownerId && path.tone !== 'neutral')
    if (containsTargetPath || hasUnattributedTrace) {
      // 归属不明（或确认包含被撤回轨迹）的旧叠图：整张撤下。
      counts.overlays += 1
      plot = { ...plot, layout: undefined, title: '课卡与实录轨迹' }
    }
  } else if (layout) {
    counts.overlays += 1
    plot = { ...plot, layout: undefined, title: '课卡与实录轨迹' }
  }

  const result = recomputeResult({ ...run.result, plot }, findings, marks)
  return { run: { ...run, inputs, result }, counts }
}

/** 撤回计划：移除实录并登记待清理任务（第一阶段提交）。 */
export function planWithdrawal(state: State, recordId: string, now: string): { state: State; job: PurgeJob } {
  const runIds = affectedRunIds(state, recordId)
  const job = newPurgeJob(recordId, runIds, now)
  return {
    state: {
      ...state,
      items: state.items.filter(item => item.id !== recordId),
      purges: [job, ...state.purges],
      revision: (state.revision ?? 0) + 1,
    },
    job,
  }
}

/** 执行（或重试）一个清理任务：擦洗全部相关演算并把任务标记为完成。 */
export function executePurge(state: State, jobId: string, now: string): State {
  const job = state.purges.find(candidate => candidate.id === jobId)
  if (!job || job.status === 'done') return state

  const recordName = state.runs
    .flatMap(run => run.result.findings)
    .find(finding => finding.id === job.recordId)?.title

  const touchedRunIds = new Set(job.runIds)
  for (const run of state.runs) {
    if (runReferencesRecord(run, job.recordId)) touchedRunIds.add(run.id)
  }

  const counts = emptyCounts()
  const runs = state.runs.map(run => {
    if (!touchedRunIds.has(run.id)) return run
    const scrubbed = scrubRun(run, job.recordId)
    counts.inputs += scrubbed.counts.inputs
    counts.findings += scrubbed.counts.findings
    counts.marks += scrubbed.counts.marks
    counts.overlays += scrubbed.counts.overlays
    counts.notes += scrubbed.counts.notes
    return scrubbed.run
  })

  // 交接说明是复核员自由文本，可能写入过该实录名称；按撤回要求一并抹除名称。
  let notesRedacted = 0
  const handoffs = state.handoffs.map(handoff => {
    if (!recordName || !handoff.note.includes(recordName)) return handoff
    notesRedacted += 1
    return { ...handoff, note: handoff.note.split(recordName).join('［已撤回实录］') }
  })
  counts.notes += notesRedacted

  const finishedJob: PurgeJob = {
    ...job,
    status: 'done',
    attempts: job.attempts + 1,
    updatedAt: now,
    finishedAt: now,
    counts,
    error: undefined,
  }

  return {
    ...state,
    runs,
    handoffs,
    purges: state.purges.map(candidate => (candidate.id === jobId ? finishedJob : candidate)),
    revision: (state.revision ?? 0) + 1,
  }
}

/** 把任务标记为失败（持久化失败或擦洗异常时使用），保留重试入口。 */
export function markPurgeFailed(state: State, jobId: string, error: string, now: string): State {
  return {
    ...state,
    purges: state.purges.map(job => job.id === jobId
      ? { ...job, status: 'failed' as const, attempts: job.attempts + 1, updatedAt: now, error }
      : job),
  }
}

/** 某份演算当前是否被未完成的撤回清理阻塞（暂停签发/导出）。 */
export function blockingPurgesForRun(state: State, runId: string): PurgeJob[] {
  const run = state.runs.find(candidate => candidate.id === runId)
  return state.purges.filter(job => job.status !== 'done'
    && (job.runIds.includes(runId) || (run ? runReferencesRecord(run, job.recordId) : false)))
}

export function isRunPurgeBlocked(state: State, runId: string): boolean {
  return blockingPurgesForRun(state, runId).length > 0
}

export function purgeSummary(purges: PurgeJob[]) {
  const pending = purges.filter(job => job.status === 'pending').length
  const failed = purges.filter(job => job.status === 'failed').length
  const done = purges.filter(job => job.status === 'done').length
  return { total: purges.length, done, pending, failed, unfinished: pending + failed }
}
