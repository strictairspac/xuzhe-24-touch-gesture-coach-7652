import { useState } from 'react'
import { Link } from 'react-router-dom'
import { meta, rowTime } from '../core/workspace'
import { blockingPurgesForRun } from '../core/purge'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'
import PurgePanel from '../components/PurgePanel'
import ResultPanel from '../components/ResultPanel'
import SectionHead from '../components/SectionHead'

export default function Handoff() {
  const workspaceState = useWorkspace()
  const { runs, role, handoffs, purges } = workspaceState
  const [selected, setSelected] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const run = runs.find(row => row.id === selected) ?? runs[0]
  const signed = handoffs.find(handoff => handoff.runId === run?.id)
  const blocked = run ? blockingPurgesForRun(workspaceState, run.id) : []
  const runPurges = run ? purges.filter(job => job.runIds.includes(run.id)) : []
  const cleanupDone = runPurges.length > 0 && runPurges.every(job => job.status === 'done')

  function handleSign() {
    if (!run) return
    const message = workspace.sign(run.id, note)
    setError(message)
    if (!message) setNote('')
  }

  function handleExport() {
    if (!run) return
    setError(workspace.exportRun(run.id))
  }

  return <main>
    <SectionHead title={meta.modules[3]} hint="检查输入快照和演算结论，签发并导出交接凭证；撤回清理的进度也在这里查看。" />
    <PurgePanel purges={purges} onRetry={jobId => workspace.retryPurge(jobId)} />
    {run ? <div className="work-grid handoff-grid">
      <div className="result-stack">
        <section className="panel"><h2>演算历史</h2><div className="run-list">{runs.map(row => {
          const rowPurges = purges.filter(job => job.runIds.includes(row.id))
          const rowBlocked = rowPurges.some(job => job.status !== 'done')
          return <button key={row.id} className="run-choice" aria-pressed={run.id === row.id} onClick={() => { setSelected(row.id); setNote(''); setError('') }}>
            <strong>{row.scenario}</strong><small>{rowTime(row.at)} · {row.inputs.length} 条输入</small>
            {rowPurges.length > 0 && <small className={'run-purge-tag ' + (rowBlocked ? 'is-blocked' : 'is-done')} data-testid="run-purge-flag">
              撤回清理·{rowBlocked ? '未完成' : '已完成'}
            </small>}
          </button>
        })}</div></section>
        <section className="panel">
          <div className="actions">
            <h2>交接凭证</h2>
            <StatusPill tone={signed ? 'good' : 'neutral'}>{signed ? '已签发' : '待签发'}</StatusPill>
            {runPurges.length > 0 && (cleanupDone
              ? <StatusPill tone="good" data-testid="handoff-cleanup-status">撤回清理已完成</StatusPill>
              : <StatusPill tone="warn" data-testid="handoff-cleanup-status">撤回清理未完成</StatusPill>)}
          </div>
          {signed?.receipt && <div className="receipt-card" data-testid="handoff-receipt">
            <p className="receipt-count">签发当时达标 <strong>{signed.receipt.passed}</strong> / {signed.receipt.total} 笔</p>
            <p className="receipt-conclusion">结论：{signed.receipt.headline}</p>
            <small>{signed.receipt.summary} · 均分 {signed.receipt.average}</small>
          </div>}
          {signed ? <p className="signed-note">{signed.note}<br /><small>{rowTime(signed.at)}</small></p> :
            <label className="field"><span>交接说明</span><textarea rows={3} disabled={role !== 'reviewer'} value={note} onChange={event => setNote(event.target.value)} /></label>}
          <div className="actions action-row">
            {!signed && <Button primary data-testid="sign-button" disabled={role !== 'reviewer' || blocked.length > 0} onClick={handleSign}>{meta.handoff}</Button>}
            <Button data-testid="export-button" onClick={handleExport} disabled={!signed || role === 'reader' || blocked.length > 0}>导出凭证</Button>
          </div>
          {blocked.length > 0 && <p className="feedback" role="status" data-testid="purge-block-notice">涉及撤回实录的清理尚未完成（{blocked.some(job => job.status === 'failed') ? '存在失败任务，可在上方重试' : '等待清理完成'}），完成前暂停签发和导出。</p>}
          {error && <p className="feedback" role="alert">{error}</p>}
          {!signed && role !== 'reviewer' && <p>请切换到复核员签发。</p>}
        </section>
      </div>
      <ResultPanel result={run.result} />
    </div> : <section className="empty">暂无结果。<Link className="app-link" to="/workbench">前往{meta.modules[2]}</Link></section>}
  </main>
}
