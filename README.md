# EchoChat

> 类微信即时通讯 App —— 基于 **Echox_Quan**（`3b7117c`，2026-12-31）二改；界面设计沿用 Echox 既有风格；交互/功能布局参考开源项目 `zero19124/wechat-clone-v2`（仅参考，不直接拷素材）。
> 本仓库用于承载 EchoChat 产品迭代；Echox 原仓库保持独立。

## 组成（根目录只保留 app / backend / tools）

| 目录 | 说明 |
| --- | --- |
| `app/` | 客户端（React Native / Expo / TypeScript；微信式底栏「消息 / 联系人 / 发现 / 我」，仅保留 IM 相关页面，样式沿用 Echox 设计） |
| `backend/` | 服务端：`server/`（PHP API）、`admin/`（Laravel 12 + Filament 3 开源管理后台）、`database/`（SQL）、`ws/`（WebSocket 网关）、`index.php`（统一入口） |
| `tools/` | 工具与文档：`docs/`、`scripts/`、`rtc-panel/`、`misc/`、`start-all.bat` |
| `.github/workflows/` | Android 构建与 Release（Demo 接口指向 `http://212.189.107.102` 时可出包） |

## 当前状态

- 客户端：已删除社区/论坛/源码商城/Agent/插件/SSH 等非 IM 页面，底栏改为微信式 **消息 / 联系人 / 发现 / 我**；保留单聊、群聊全套（建群/拉人/审批/管理员/禁言/全员禁言/移出/公告独立页/群头像/群二维码/群附件）、公共聊天室、语音/视频通话（LiveKit）、红包、礼物、二维码名片与扫一扫（相机+相册）、WebSocket 实时、存储空间与自动清理。
- 后台：已切换 Filament 3 开源面板（`/admin`，登录用管理员账号用户名+密码）：数据概览、用户管理（编辑/封禁）、群聊管理（成员禁言/解禁/设管理员/移出、消息删除、附件查看、全员禁言/封禁）、IM 配置中心（群附件额度、最大人数、红包上限/过期、文件助手保留天数、注册开关、全站公告）、私信记录、公共聊天室、红包记录、礼物记录、通话记录。
- 部署：API `http://212.189.107.102/api`，后台 `http://212.189.107.102/admin`，WS `ws://212.189.107.102/ws`，Web 快速 UI 验证 `http://212.189.107.102/web.html`（`tools/scripts/build-web.ps1` 生成单文件 `backend/web.html`）。
- Demo 账号：`demo` / `xiaoyu`，密码 `Demo@123456`；后台管理员 `admin` / `EchoChat@2026`（凭据不入仓库）。
- 待做（详见 `tools/docs/echochat-plan.md`）：转账、朋友圈、文件传输助手（文件 3 天有效、后台可配）、消息撤回/搜索、群主转让等。

## 本地启动

- 客户端：`cd app && npm install && npx expo start`
- API：`php -S 127.0.0.1:8090 -t backend backend/router.php`（或按 `scripts/start-all.ps1`）
- 后台：`backend/admin`（Laravel）
- 数据库：MySQL（本地 `127.0.0.1:3307/echox`，见 `backend/database/`）

## 约定

- 所有开发产物只放 D 盘；凭据不进仓库。
- UI 以 Echox 现有设计 token 为基线（`app/src/shared/theme/*`），客户新页面稿到来后以其为准。
- 所有新功能需求与验收标准同步更新到 `docs/echochat-plan.md`。
