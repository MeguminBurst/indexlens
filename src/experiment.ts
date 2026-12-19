import type { Database, SqlJsStatic } from 'sql.js'
import { setup, columns, ddl, type Input } from './presets.ts'
export function median(values: number[]) {
  const a = values.toSorted((x, y) => x - y),
    half = Math.floor(a.length / 2)
  return a.length % 2 ? a[half] : (a[half - 1] + a[half]) / 2
}
export function normalize(q: Input) {
  const sql = q.sql.trim().replace(/;$/, '').trim()
  if (!/^select\b/i.test(sql) || /[;\0]/.test(sql) || sql.length > 4000)
    throw Error('仅接受单条 SELECT，最多 4000 字符')
  if (![10000, 50000, 100000].includes(q.count)) throw Error('不支持的数据量')
  if (
    !q.keys.length ||
    q.keys.some((k) => !columns.includes(k)) ||
    new Set(q.keys).size !== q.keys.length
  )
    throw Error('请选择不重复的索引列')
  return { sql, count: q.count, keys: q.keys }
}
function query(db: Database, sql: string) {
  const stmt = db.prepare(sql)
  try {
    const names = stmt.getColumnNames(),
      rows = []
    while (stmt.step()) {
      if (rows.length >= 500) throw Error('结果超过 500 行，请增加 LIMIT')
      const row = stmt.get()
      if (row.some((v) => v instanceof Uint8Array || String(v).length > 2000))
        throw Error('不支持 BLOB 或超长文本')
      rows.push(row)
    }
    return { names, rows }
  } finally {
    stmt.free()
  }
}
function details(db: Database, sql: string) {
  const plan = db.exec('EXPLAIN QUERY PLAN ' + sql)[0].values.map((r) => String(r[3]))
  const bytes =
    Number(db.exec('PRAGMA page_size')[0].values[0][0]) *
    Number(db.exec('PRAGMA page_count')[0].values[0][0])
  return { plan, bytes, samples: [] as number[], median: 0 }
}
function measure(db: Database, sql: string) {
  const start = performance.now()
  let elapsed = 0,
    n = 0
  do {
    query(db, sql)
    n++
    elapsed = performance.now() - start
  } while (elapsed < 6 && n < 128)
  return elapsed / n
}
export function run(SQL: SqlJsStatic, input: Input) {
  const q = normalize(input),
    a = new SQL.Database()
  let b: Database | undefined
  try {
    a.run(setup(q.count))
    b = new SQL.Database(a.export())
    const start = performance.now()
    b.run(ddl(q.keys))
    const buildMs = performance.now() - start
    a.run('PRAGMA query_only=ON')
    b.run('PRAGMA query_only=ON')
    const before = details(a, q.sql),
      after = details(b, q.sql)
    const first = query(a, q.sql),
      second = query(b, q.sql)
    const equal = JSON.stringify(first) === JSON.stringify(second)
    for (let i = 0; i < 9; i++) {
      if (i % 2) {
        after.samples.push(measure(b, q.sql))
        before.samples.push(measure(a, q.sql))
      } else {
        before.samples.push(measure(a, q.sql))
        after.samples.push(measure(b, q.sql))
      }
    }
    before.median = median(before.samples)
    after.median = median(after.samples)
    const version = String(a.exec('SELECT sqlite_version()')[0].values[0][0])
    return { input: q, before, after, buildMs, version, equal, first, second }
  } finally {
    a.close()
    b?.close()
  }
}
export type Report = ReturnType<typeof run>
