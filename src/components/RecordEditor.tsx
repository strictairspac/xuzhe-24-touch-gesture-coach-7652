import { useEffect, useRef, useState } from 'react'
import { fields } from '../domain/records'
import type { Item } from '../core/types'
import { Button } from '../library'
import TracePad from './TracePad'
import FieldInput from './FieldInput'

type Props = { source: Item; onSave: (item: Item) => string; onWithdraw: (id: string) => string; onClose: () => void }
export default function RecordEditor({ source, onSave, onWithdraw, onClose }: Props) {
  const [item, setItem] = useState(() => ({ ...source, values: { ...source.values } }))
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialog.current?.querySelector('input')?.focus()
    return () => previous?.focus()
  }, [])
  function finish(message: string) {
    if (message) setError(message)
    else onClose()
  }
  function confirmWithdraw() {
    const message = onWithdraw(item.id)
    if (message) setError(message)
    else onClose()
  }
  return <div className="edit-layer" onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
    <section className="edit-sheet" role="dialog" aria-modal="true" aria-labelledby="editor-heading" ref={dialog}>
      <div className="editor-title"><h2 id="editor-heading">{source.id ? '编辑记录' : '新增记录'}</h2><Button onClick={onClose}>关闭</Button></div>
      <form className="form-grid" noValidate onSubmit={event => { event.preventDefault(); finish(onSave(item)) }}>
        <label className="field"><span>记录名称</span><input value={item.name} onChange={event => setItem({ ...item, name: event.target.value })} /></label>
        <label className="field"><span>记录分组</span><input value={item.group} onChange={event => setItem({ ...item, group: event.target.value })} /></label>
        <div className="form-grid compact">{fields.map(field => <FieldInput key={field.key} field={field} value={item.values[field.key] ?? ''}
          onValue={value => setItem({ ...item, values: { ...item.values, [field.key]: value } })} />)}</div>
        <TracePad gesture={String(item.values.gesture)} value={String(item.values.trace ?? '')}
          onRecord={trace => setItem(previous => ({ ...previous, values: { ...previous.values, trace } }))} />
        <label className="field"><span>备注</span><textarea rows={2} value={item.note} onChange={event => setItem({ ...item, note: event.target.value })} /></label>
        {error && <p role="alert" className="feedback">{error}</p>}
        <div className="actions action-row"><Button primary type="submit">保存记录</Button>
          {source.id && <Button className="withdraw-button" data-testid="editor-withdraw" onClick={confirmWithdraw}>撤回实录</Button>}
        </div>
        {source.id && <p className="withdraw-warning" role="note">撤回后将彻底清除这笔实录的名称、分数与轨迹；涉及它的交接在清理完成前暂停签发与导出，已签交接保留当时的达标笔数和结论。清理进度可在「教练交接」页查看，失败可重试。</p>}
      </form>
    </section>
  </div>
}
