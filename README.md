# IndexLens

[下载 v0.1.0](https://github.com/MeguminBurst/indexlens/releases/tag/v0.1.0)　·　下载单个 HTML 后可在本地浏览器离线打开。源码与预构建版本包含在 ZIP 文件中。

![IndexLens 运行界面](docs/preview.jpg)

Run paired SQLite query-plan experiments offline with isolated databases and a cancellable worker.

打开后会自动创建 5 万行合成事件并执行一次对照。切换到「表达式陷阱」观察计划，再把 `device + 1 = 43` 改为 `device = 42`，按 Ctrl+Enter 重跑。观察扫描、索引查找、结果顺序和空间开销。

## 实验流程

1. 以固定公式生成 1 万、5 万或 10 万行 events。字段有主键 id、设备号 device、区域 region、事件类型 kind、分钟 minute 和耗时 latency。
2. 导出内存库再加载独立副本。只在副本按选列顺序创建候选索引，随后两个库都进入 query_only。使用 EXPLAIN QUERY PLAN 获取实际计划。
3. 各自预热一次，比较列名、值和返回顺序。每轮测到至少 6 ms 或累计 128 次，记录单次平均值。交替先后顺序测量 9 轮并展示中位数。计时包括 SQL 准备、执行、读取和校验。倍率小于 1 表示候选本轮较慢。
4. JSON 包含原始样本、计划、结果集和输入。SQL 可在一个新的 SQLite 空库重建数据与候选索引。精确耗时受机器、缓存与浏览器状态影响。页数乘页大小衡量库文件大小，不代表运行内存。

## 范围

仅面向固定的合成表和可信的单条 SELECT。拒绝分号分隔和多语句，最多读取 500 行，不支持 BLOB。任务在独立 Worker 中执行，停止按钮或 15 秒超时会终止当前 Worker。仅作本地练习，请勿用作执行不可信任 SQL 的多租户服务。结果一致性只对比预热返回的有序行，不能证明两个查询等价。避免把样本统计作为生产指标。

使用 [sql.js](https://github.com/sql-js/sql.js) 1.17.0。浏览器包内嵌 SQLite WebAssembly，无 CDN 请求。第三方 MIT 许可与作者见 `dist/sqljs-LICENSE.txt` 和 `dist/sqljs-AUTHORS.txt`。

## 开发与测试

双击 `dist/IndexLens.html` 即可离线体验。开发环境使用 Node.js 24.14+ 和本机 Chromium 系浏览器。若安装路径非常规，可指定 `CHROME_PATH`。

```sh
npm ci
npm run verify
npm run format:check
```

`verify` 顺序执行严格类型检查、打包、核心测试和浏览器测试。浏览器测试会将桌面与手机截图写入 `artifacts/`。提交前运行 `npm run fmt`。仓库内附 GitHub Actions 配置。开发依赖只用于构建与测试。

## 许可

MIT · 0.1.0 · MeguminBurst
