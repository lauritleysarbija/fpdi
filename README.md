# FPDI Content Baseline

零依赖的仓库基线与目录治理方案。历史 Markdown 文档已原样迁移至 `docs/content/`，并附带校验脚本与单元测试，确保内容不被意外修改。

## 目录与职责

| 路径 | 职责 | 允许的文件类型 |
| --- | --- | --- |
| `docs/content/` | 归档的原始 Markdown 内容，逐字节保留，不编辑 | `.md` |
| `src/` | 零依赖 ESM 实现与类型声明 | `.mjs`, `.d.ts` |
| `tests/` | 基于 `node --test` 的单元与布局测试 | `.mjs` |
| `config/` | 机器可读的归属规则与基线清单 (`ownership.json`) | `.json` |
| `scripts/` | 可通过 npm scripts 执行的维护/校验入口 | `.mjs` |

规则由 `config/ownership.json` 统一声明；根目录仅保留 `README.md`、`CHANGELOG.md` 与 `package.json` 等必要文件。归档内容仅作为历史资料保存，不代表对其中信息的推荐或背书。

## 使用方式

需要 Node.js >= 22（无第三方依赖）：

```bash
npm test            # 运行 tests/*.test.mjs 单元测试
npm run check:layout # 校验目录归属、必需文件与基线内容 SHA-256
```

也可直接执行 `node scripts/check-layout.mjs`。校验失败时返回非零退出码并输出原因，例如缺失目录、非法扩展名或基线内容校验和不匹配。

## 基线校验

`config/ownership.json` 的 `baseline` 字段记录迁移前原始文件的路径、字节数与 SHA-256 校验和。若需更新归档内容，必须同步更新该清单并说明变更原因。

## 变更记录

参见 [CHANGELOG.md](CHANGELOG.md)。
