import test from 'node:test'
import assert from 'node:assert/strict'
import init from 'sql.js'
import { run, median, normalize } from '../src/experiment.ts'
import { recipes, reproduce } from '../src/presets.ts'
const SQL = await init()
for (const [i, r] of recipes.entries())
  test(r.title, () => {
    const t = run(SQL, { ...r, count: 10000 })
    assert.ok(t.equal)
    assert.ok(t.before.plan.some((line) => line.startsWith('SCAN')))
    assert.ok(t.after.plan.some((line) => line.startsWith(i === 3 ? 'SCAN' : 'SEARCH')))
    assert.ok(t.after.bytes > t.before.bytes)
    assert.equal(t.after.samples.length, 9)
    assert.ok(t.before.median > 0)
  })
test('median order', () => assert.equal(median([8, 7, 1, 2]), 4.5))
test('reject changes or compound SQL', () => {
  for (const sql of ['DROP TABLE events', 'SELECT 1; SELECT 2', 'INSERT x', 'SELECT 2\0'])
    assert.throws(() => normalize({ ...recipes[0], sql }))
})
test('reject duplicate or unknown keys', () => {
  assert.throws(() => normalize({ ...recipes[1], keys: ['device', 'device'] }))
  assert.throws(() => normalize({ ...recipes[1], keys: ['x' as never] }))
})
test('result limit', () =>
  assert.throws(() => run(SQL, { ...recipes[0], count: 10000, sql: 'SELECT * FROM events' }), /500/))
test('SQL script recreates plan and return values', () => {
  const db = new SQL.Database()
  try {
    const result = db.exec(reproduce({ ...recipes[0], count: 10000 }))
    assert.equal(result.length, 4)
    assert.deepEqual(result[1], result[3])
    assert.ok(JSON.stringify(result[2]).includes('idx_candidate'))
  } finally {
    db.close()
  }
})
