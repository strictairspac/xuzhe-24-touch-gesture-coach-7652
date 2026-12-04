export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string; ownerId?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone; ownerId?: string }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type RunStats = { total: number; passed: number; retry: number; average: number; invalid: number }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot; stats?: RunStats; notice?: string }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Receipt = {
  at: string
  total: number
  passed: number
  retry: number
  headline: string
  summary: string
  average: string
}
export type Handoff = { runId: string; at: string; note: string; receipt?: Receipt }

export type PurgeStatus = 'pending' | 'done' | 'failed'
export type PurgeCounts = { inputs: number; findings: number; marks: number; overlays: number; notes: number }
export type PurgeJob = {
  id: string
  recordId: string
  createdAt: string
  updatedAt: string
  status: PurgeStatus
  attempts: number
  runIds: string[]
  counts: PurgeCounts
  error?: string
  finishedAt?: string
}
export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  purges: PurgeJob[]
  role: Role
  revision?: number
}
