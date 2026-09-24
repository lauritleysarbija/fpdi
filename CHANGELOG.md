# Changelog

所有显著变更均记录于此，格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本规范。

## [Unreleased]

## [0.1.0] - 2026-10-23

### Added
- 新增 `config/ownership.json`，声明 `docs/content`、`src`、`tests`、`config`、`scripts` 的目录归属与允许扩展名，并记录基线文件的字节数与 SHA-256。
- 新增 `src/layout.mjs` 与 `src/layout.d.ts`：提供路径越界防护、清单加载校验、内容文档枚举、基线完整性校验与布局检查。
- 新增 `scripts/check-layout.mjs` 与 `package.json` 的 `check:layout`、`test` 脚本。
- 新增 `tests/layout.test.mjs`，覆盖真实基线校验、路径逃逸、异常清单、非法扩展名与内容篡改检测。
- 新增 `README.md` 使用说明与 `CHANGELOG.md` 变更日志。

### Changed
- 将根目录历史文件 `2026今日精选：《金彩汇-用户注册-顺丰家居.md` 无内容改动地迁移至 `docs/content/2026今日精选：《金彩汇-用户注册-顺丰家居.md`（19,931 字节，SHA-256 `637cbb9432c80fb12863c8025c997ec3481b764a499daa692f4fc5778432f890`）。
