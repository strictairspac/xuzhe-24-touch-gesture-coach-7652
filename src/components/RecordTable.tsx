import { useState } from 'react'
import type { Field, Item } from '../core/types'
import { Button } from '../library'

type Props = {
  items: Item[]
  fields: Field[]
  editable: boolean
  onEdit: (item: Item) => void
  onWithdraw: (id: string) => string
  onWithdrawn?: () => void
}

function WithdrawButton({ id, onWithdraw, onWithdrawn }: { id: string; onWithdraw: Props['onWithdraw']; onWithdrawn?: () => void }) {
  const [error, setError] = useState('')
  return <span className="withdraw-cell">
    <Button className="small-button withdraw-button" data-testid="withdraw-row" aria-label={'撤回实录 ' + id}
      onClick={() => {
        const message = onWithdraw(id)
        if (message) setError(message)
        else { setError(''); onWithdrawn?.() }
      }}>撤回</Button>
    {error && <p className="feedback row-withdraw-error" role="alert">{error}</p>}
  </span>
}

export default function RecordTable({ items, fields, editable, onEdit, onWithdraw, onWithdrawn }: Props) {
  if (!items.length) return <div className="empty">没有符合条件的记录。请调整搜索或分组。</div>
  return <div className="table-scroll"><table aria-label="业务记录">
    <thead><tr><th scope="col">记录名称</th><th scope="col">分组</th>
      {fields.map(field => <th scope="col" key={field.key}>{field.label} {field.unit && <small>{field.unit}</small>}</th>)}
      <th scope="col">备注</th>{editable && <th scope="col">操作</th>}
    </tr></thead>
    <tbody>{items.map(item => <tr key={item.id} data-testid="record-row" data-record-id={item.id}><th scope="row">{item.name}</th><td>{item.group}</td>
      {fields.map(field => <td key={field.key}>{item.values[field.key]}</td>)}<td>{item.note || '—'}</td>
      {editable && <td className="row-actions">
        <Button className="small-button" onClick={() => onEdit(item)} aria-label={'编辑 ' + item.name}>编辑</Button>
        <WithdrawButton id={item.id} onWithdraw={onWithdraw} onWithdrawn={onWithdrawn} />
      </td>}
    </tr>)}</tbody>
  </table></div>
}
