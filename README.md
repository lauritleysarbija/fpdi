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

