# EchoChat

> 类微信即时通讯 App —— 基于 **Echox_Quan**（`3b7117c`，2026-12-31）二改；界面设计沿用 Echox 既有风格；交互/功能布局参考开源项目 `zero19124/wechat-clone-v2`（仅参考，不直接拷素材）。
> 本仓库用于承载 EchoChat 产品迭代；Echox 原仓库保持独立。

## 组成（根目录只保留 app / backend / tools）

| 目录 | 说明 |
| --- | --- |
| `app/` | 客户端（React Native / Expo / TypeScript；EchoChat 正在按微信式底栏与页面精简，样式沿用 Echox 设计） |
| `backend/` | 服务端：`server/`（PHP API）、`admin/`（Laravel 管理后台）、`database/`（SQL）、`ws/`（WebSocket 网关）、`index.php`（统一入口） |
| `tools/` | 工具与文档：`docs/`、`scripts/`、`rtc-panel/`、`misc/`、`start-all.bat` |
| `.github/workflows/` | Android 构建与 Release（Demo 接口指向 `http://212.189.107.102` 时可出包） |

## 当前状态（基线）

- 已有：消息中心（微信式消息/联系人双页、公共群置顶、长按菜单、搜索、➕菜单、添加朋友）、单聊、群聊全套（建群/拉人/审批/管理员/禁言/全员禁言/移出/解散/公告独立页/群头像/群二维码/群文件/附件额度后台统一）、公共群、语音/视频通话（LiveKit）、发红包、礼物与礼物商城、二维码名片与扫一扫（相机+相册）、WebSocket 实时（PHP 网关，群/私聊/公共群）、存储空间管理、插件模块。
- 待做（详见 `docs/echochat-plan.md`）：转账、朋友圈、文件传输助手（文件 3 天有效、后台可配）、消息撤回/搜索、群主转让、Filament 开源后台面板（IM 配置中心/流水/通话/朋友圈/统计）等。

## 本地启动

- 客户端：`cd app && npm install && npx expo start`
- API：`php -S 127.0.0.1:8090 -t backend backend/router.php`（或按 `scripts/start-all.ps1`）
- 后台：`backend/admin`（Laravel）
- 数据库：MySQL（本地 `127.0.0.1:3307/echox`，见 `backend/database/`）

## 约定

- 所有开发产物只放 D 盘；凭据不进仓库。
- UI 以 Echox 现有设计 token 为基线（`app/src/shared/theme/*`），客户新页面稿到来后以其为准。
- 所有新功能需求与验收标准同步更新到 `docs/echochat-plan.md`。
