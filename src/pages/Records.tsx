import { useState } from 'react'
import { meta } from '../core/workspace'
import { groupNames, matchingRecords } from '../core/records'
import { emptyRecord } from '../core/validation'
import type { Item } from '../core/types'
import { fields } from '../domain/records'
import { Button } from '../library'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead'
import RecordTable from '../components/RecordTable'
import RecordEditor from '../components/RecordEditor'

export default function Records() {
  const { items, role } = useWorkspace()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const [edited, setEdited] = useState<Item>()
  const [notice, setNotice] = useState('')
  const editable = role === 'operator'
  const visible = matchingRecords(items, query, group)

  function handleWithdraw(id: string) {
    const message = workspace.withdraw(id)
    if (message) {
      setNotice('')
      return message
    }
    setNotice('实录已撤回：名称、分数与轨迹已彻底清除，可在「' + meta.modules[3] + '」页查看清理是否完成。')
    return ''
  }

  return <main>
    <SectionHead title={meta.modules[1]} hint="筛选本批资料。演算可直接引用这里的记录；撤回后会清除该笔的名称、分数与轨迹。">
      {editable && <Button primary onClick={() => setEdited(emptyRecord(fields))}>新增记录</Button>}
    </SectionHead>
    {notice && <p className="notice-ok" role="status" data-testid="withdraw-notice">{notice}</p>}
    <section className="panel">
      <div className="filters">
        <label className="field"><span>搜索记录</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="名称、分组、备注或字段值" /></label>
        <label className="field"><span>分组</span><select value={group} onChange={event => setGroup(event.target.value)}><option value="">全部分组</option>
          {groupNames(items).map(name => <option key={name}>{name}</option>)}</select></label>
        <small>{visible.length} / {items.length} 条</small>
      </div>
      <RecordTable items={visible} fields={fields} editable={editable} onEdit={setEdited}
        onWithdraw={handleWithdraw} onWithdrawn={() => setNotice('实录已撤回：名称、分数与轨迹已彻底清除，可在「' + meta.modules[3] + '」页查看清理是否完成。')} />
    </section>
    {edited && editable && <RecordEditor source={edited} onSave={workspace.save} onWithdraw={handleWithdraw} onClose={() => setEdited(undefined)} />}
  </main>
}
