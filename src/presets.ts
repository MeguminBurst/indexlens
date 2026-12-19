export const columns = ['device', 'region', 'kind', 'minute', 'latency', 'id'] as const
export type Field = (typeof columns)[number]
export type Input = { sql: string; keys: Field[]; count: number }
export const recipes: (Input & { title: string })[] = [
  {
    title: '设备事件流',
    count: 50000,
    keys: ['device', 'minute'],
    sql: `SELECT id, minute, kind, latency
FROM events
WHERE device = 42
ORDER BY minute DESC, id DESC
LIMIT 12`,
  },
  {
    title: '分区聚合',
    count: 50000,
    keys: ['region', 'kind', 'latency'],
    sql: `SELECT kind, count(*) AS total,
       round(avg(latency), 1) AS avg_ms
FROM events
WHERE region = 'east'
GROUP BY kind
ORDER BY kind`,
  },
  {
    title: '范围过滤',
    count: 50000,
    keys: ['kind', 'minute'],
    sql: `SELECT count(*) AS slow_requests
FROM events
WHERE kind = 'fetch'
  AND minute BETWEEN 900 AND 1300
  AND latency > 240`,
  },
  {
    title: '表达式陷阱',
    count: 50000,
    keys: ['device'],
    sql: `SELECT id, device, latency
FROM events
WHERE device + 1 = 43
ORDER BY latency DESC, id
LIMIT 12`,
  },
]
export function setup(count: number) {
  return `CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  device INTEGER NOT NULL, region TEXT NOT NULL,
  kind TEXT NOT NULL, minute INTEGER NOT NULL, latency INTEGER NOT NULL
);
WITH RECURSIVE seq(i) AS (
  VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i < ${count}
)
INSERT INTO events
SELECT i, (i * 37) % 997,
  CASE ((i / 7) % 4) WHEN 0 THEN 'east' WHEN 1 THEN 'west' WHEN 2 THEN 'north' ELSE 'south' END,
  CASE ((i / 13) % 3) WHEN 0 THEN 'fetch' WHEN 1 THEN 'paint' ELSE 'load' END,
  i / 3, (i * 911 + i / 19) % 460 + 15
FROM seq;`
}
export function ddl(keys: Field[]) {
  return 'CREATE INDEX idx_candidate ON events (' + keys.join(', ') + ');'
}
export function reproduce(q: Input) {
  return (
    [
      setup(q.count),
      'EXPLAIN QUERY PLAN ' + q.sql + ';',
      q.sql + ';',
      ddl(q.keys),
      'EXPLAIN QUERY PLAN ' + q.sql + ';',
      q.sql + ';',
    ].join('\n\n') + '\n'
  )
}
