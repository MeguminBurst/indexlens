import { columns, recipes, ddl, reproduce, type Field } from './presets.ts'
import type { Report } from './experiment.ts'
import { $, esc as e, save } from './ui.ts'
declare const WORKER: string
const sql = $<HTMLTextAreaElement>('sql'),
  count = $<HTMLSelectElement>('count')
const uri = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }))
let keys: Field[] = [],
  active = 0,
  job: Worker | undefined,
  timer = 0,
  last: Report | undefined
const disable = (id: string, v: boolean) => $(id).toggleAttribute('disabled', v)
function cancel(s = '已停止，可修改实验后重新运行') {
  job?.terminate()
  job = undefined
  clearTimeout(timer)
  $('status').textContent = s
  disable('run', false)
  disable('stop', true)
}
function invalidate() {
  if (job) cancel()
  last = undefined
  disable('json', true)
  disable('sqlout', true)
  $('screen').innerHTML = '<p class="placeholder">设置已更新，运行后查看新结果。</p>'
  $('status').textContent = '等待运行'
}
function draw() {
  $('recipes').innerHTML = recipes
    .map((r, i) => `<button aria-pressed="${i === active}">${r.title}</button>`)
    .join('')
  $('recipes')
    .querySelectorAll('button')
    .forEach((b, i) => (b.onclick = () => preset(i)))
  $('columns').innerHTML = columns
    .map(
      (k) =>
        `<button aria-pressed="${keys.includes(k)}">${keys.includes(k) ? keys.indexOf(k) + 1 + '　' : '＋ '}${k}</button>`,
    )
    .join('')
  $('columns')
    .querySelectorAll('button')
    .forEach(
      (b, i) =>
        (b.onclick = () => {
          const k = columns[i]
          keys = keys.includes(k) ? keys.filter((x) => x !== k) : [...keys, k]
          active = -1
          invalidate()
          draw()
          $('columns').querySelectorAll('button')[i].focus()
        }),
    )
  $('ddl').textContent = keys.length ? ddl(keys) : '按顺序点选索引列'
}
function preset(i: number) {
  const r = recipes[i]
  active = i
  keys = [...r.keys]
  count.value = String(r.count)
  sql.value = r.sql
  draw()
  run()
}
const ms = (v: number) => v.toFixed(3) + ' ms'
const kib = (n: number) => (n / 1024).toFixed(0) + ' KiB'
function show(report: Report) {
  const { before: a, after: b, buildMs, equal, first, second } = report
  const speed = a.median / b.median,
    peak = Math.max(a.median, b.median, 0.000001)
  const display = isFinite(speed) && speed > 0 ? speed.toFixed(2) + '×' : '低于精度'
  const advice = b.plan.some((x) => x.includes('SEARCH'))
    ? '候选方案用到了索引查找。结合占用空间与实际读写比例决定是否保留。'
    : b.plan.some((x) => x.includes('USING'))
      ? '候选方案扫描了索引。检查排序、过滤条件和所选列的顺序。'
      : '仍在扫描。试试把设备过滤条件改成 device = 42，或调整索引列顺序。'
  const row = (o: typeof a, i: number) =>
    `<div class="meter"><span>${i ? '有索引' : '无索引'}</span><div><i style="width:${Math.max(1, (o.median / peak) * 100)}%"></i></div><code>${ms(o.median)}</code></div>`
  const plan = (o: typeof a, i: number) =>
    `<article><small>${i ? 'CANDIDATE' : 'BASELINE'} / ${kib(o.bytes)}</small>${o.plan.map((s) => '<code>' + e(s) + '</code>').join('')}</article>`
  const table = (o: typeof first) =>
    `<div class="table"><table><thead><tr>${o.names.map((x) => '<th>' + e(x) + '</th>').join('')}</tr></thead><tbody>${o.rows
      .slice(0, 12)
      .map(
        (row) =>
          '<tr>' + row.map((x) => '<td>' + e(x === null ? 'NULL' : x) + '</td>').join('') + '</tr>',
      )
      .join('')}</tbody></table></div>`
  $('screen').innerHTML =
    `<div class="metrics"><div><span>耗时比 · 基线 / 候选</span><b>${display}</b></div><div><span>新增空间</span><b>${kib(b.bytes - a.bytes)}</b></div><div><span>建索引耗时</span><b>${buildMs.toFixed(1)} ms</b></div></div>
 ${row(a, 0)}${row(b, 1)}
 <div class="plans">${plan(a, 0)}${plan(b, 1)}</div>
 <p class="advice">${advice}</p><div class="line"><h2>结果预览</h2><div class="push"></div><span class="${equal ? 'ok' : 'warn'}">${equal ? '✓　两组结果逐行一致' : '两组内容或顺序不同'}</span></div>
 <p class="caption">${first.rows.length} 行，最多预览前 12 行。${equal ? '' : '下方依次列出基线与候选结果。'}</p>${table(first)}${!equal ? table(second) : ''}`
}
function run() {
  invalidate()
  if (!keys.length) {
    $('status').textContent = '请至少选择一列'
    return
  }
  $('status').textContent = '正在生成数据并执行 9 轮对照…'
  $('screen').innerHTML = '<p class="placeholder">正在准备两份相同的 SQLite 数据库…</p>'
  disable('run', true)
  disable('stop', false)
  const w = (job = new Worker(uri))
  const fail = (s: string) => {
    if (job === w) {
      cancel(s)
      $('screen').innerHTML = '<p class="placeholder">本轮没有有效结果，请检查输入。</p>'
    }
  }
  timer = window.setTimeout(() => fail('超过 15 秒，已终止计算。请减小查询规模。'), 15000)
  w.onerror = (ev) => fail('运行失败 · ' + ev.message)
  w.onmessage = (ev) => {
    if (w !== job) return
    if (ev.data.error) {
      fail(ev.data.error)
      return
    }
    const report: Report = ev.data.report
    last = report
    cancel('已完成　·　2 份数据副本　·　9 轮交替测量')
    $('engine').textContent = 'SQLite ' + report.version + ' / WASM'
    disable('json', false)
    disable('sqlout', false)
    show(report)
  }
  w.postMessage({ count: Number(count.value), sql: sql.value, keys })
}
sql.oninput = count.onchange = () => {
  active = -1
  invalidate()
  draw()
}
$('empty').onclick = () => {
  keys = []
  active = -1
  invalidate()
  draw()
}
$('run').onclick = run
$('stop').onclick = () => {
  invalidate()
  $('status').textContent = '实验已停止'
}
$('json').onclick = () => {
  if (last) save('indexlens.json', JSON.stringify(last, null, 2), 'application/json')
}
$('sqlout').onclick = () => {
  if (last) save('indexlens.sql', reproduce(last.input))
}
document.onkeydown = (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
    ev.preventDefault()
    run()
  }
}
preset(0)
