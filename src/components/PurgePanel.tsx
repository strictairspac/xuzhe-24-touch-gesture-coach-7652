import { useState } from 'react'
import { meta, rowTime } from '../core/workspace'
import type { PurgeJob, PurgeStatus } from '../core/types'
import { Button, StatusPill } from '../library'

const STATUS_TEXT: Record<PurgeStatus, string> = { pending: '待清理', done: '清理完成', failed: '清理失败' }
const STATUS_TONE = { pending: 'neutral', done: 'good', failed: 'warn' } as const

export default function PurgePanel({ purges, onRetry }: { purges: PurgeJob[]; onRetry: (jobId: string) => string }) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const sorted = [...purges].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const unfinished = purges.filter(job => job.status !== 'done')

  return <section className="panel purge-panel" aria-label="撤回清理进度" data-testid="purge-panel">
    <div className="actions">
      <h2>撤回清理</h2>
      {purges.length === 0
        ? <StatusPill tone="neutral" data-testid="purge-overall">暂无撤回任务</StatusPill>
        : unfinished.length === 0
          ? <StatusPill tone="good" data-testid="purge-overall">全部清理完成</StatusPill>
          : <StatusPill tone="warn" data-testid="purge-overall">{unfinished.length} 项清理未完成·签发与导出已暂停</StatusPill>}
    </div>
    <p className="purge-hint">学员撤回一笔实录后，站内会彻底清除它的名称、分数与轨迹，并把归属不明的旧叠图整张撤下；已签交接保留签发当时的达标笔数和结论。清理完成前，涉及该实录的交接暂停签发与导出，其他实录照常使用。</p>
    {purges.length === 0 && <p className="muted">还没有撤回过实录。撤回操作在「{meta.modules[1]}」页面的记录行或编辑面板中进行。</p>}
    <ul className="purge-list">
      {sorted.map(job => <li key={job.id} className={'purge-job is-' + job.status} data-testid="purge-job" data-status={job.status}>
        <div className="purge-job-head">
          <strong>撤回实录编号 {job.recordId}</strong>
          <StatusPill tone={STATUS_TONE[job.status]}><span data-testid="purge-status">{STATUS_TEXT[job.status]}</span></StatusPill>
        </div>
        <small className="purge-meta">
          {rowTime(job.createdAt)} 发起 · 涉及 {job.runIds.length} 份演算 · 清除 {job.counts.inputs + job.counts.findings + job.counts.marks} 处名称/分数/输入 · 撤下叠图 {job.counts.overlays} 张
          {job.counts.notes > 0 ? ` · 抹除交接备注中的名称 ${job.counts.notes} 处` : ''} · 尝试 {job.attempts} 次
        </small>
        {job.status === 'done' && job.finishedAt && <small className="purge-meta">清理完成于 {rowTime(job.finishedAt)}</small>}
        {job.status === 'failed' && <p className="feedback" role="alert">清理失败：{job.error || '浏览器存储不可用'}。可重试，清理完成前相关交接保持暂停。</p>}
        {errors[job.id] && <p className="feedback" role="alert">{errors[job.id]}</p>}
        {job.status !== 'done' && <div className="actions action-row purge-retry-row">
          <Button className="small-button" data-testid="purge-retry" aria-label={'重试清理任务 ' + job.recordId}
            onClick={() => setErrors(previous => ({ ...previous, [job.id]: onRetry(job.id) }))}>重试清理</Button>
        </div>}
      </li>)}
    </ul>
  </section>
}
