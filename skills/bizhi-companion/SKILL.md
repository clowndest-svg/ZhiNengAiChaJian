---
name: bizhi-companion
description: 在 Agent 内直接操作和配置小知（BiZhi）全部功能：聊天、三层潮汐记忆、自我档案、情绪与感官、QQ 双向台账与 QQ 远程控 Agent、QQ空间/小红书/X/抖音运营、语音 TTS/RVC/ASR、联网搜索、桌面/源码工具与异机哨兵，无需打开网页控制台。
---

# 小知（BiZhi）全功能 Agent 插件操作指南

本插件通过本地 MCP 服务 `bizhi-companion`（[src/mcp-server.js](../../src/mcp-server.js)）托管 BiZhi 守护进程（随 Agent 启动、随 Agent 退出自动关闭；若已有实例运行则安全挂载）。默认 `model.backend = "auto"` 优先使用宿主 Agent 模型（MCP Sampling / Agent CLI），无需额外配置 DeepSeek API Key 即可驱动 QQ 聊天、事后反思、日记周记与多平台文案。

## 何时使用（防打扰铁律）

- **仅当用户明确提到**小知、BiZhi、AI 女友/伴侣、记忆/日记/周记/交接信、QQ 机器人/SnowLuma/NapCat、QQ 空间、小红书、X（推特）、抖音运营、TTS/RVC 变声、异机哨兵、或要通过 QQ 收件箱远程控 Agent 时，才调用 `bizhi_*` 工具。
- **日常编码、仓库开发、系统排错等无关任务严禁主动调用 `bizhi_*` 工具**。

## 1. 在 Agent 内完成全部设置（无需打开网页）

使用 `bizhi_settings_get` 查看任意分区配置，使用 `bizhi_settings_update` 修改配置（自动带 `If-Match` 版本校验）：

- `companion`：角色名 `name`、用户称呼 `userName`、昵称 `nickname`、简介 `intro`
- `model`：
  - `backend`：`auto`（默认：MCP Sampling → Agent CLI → API） / `mcp-sampling` / `agent-cli` / `api`
  - `agentCli`：`auto` / `agy` / `claude` / `codex` / `dsh` / `custom`
  - `agentCliCommand`：自定义 CLI 命令（当 `agentCli="custom"` 时使用）
  - `agentCliTimeoutSeconds`（15–300）、`name`、`apiBase`、`apiKey`、`temperature`、`chatMaxTokens`、`reflectEvery`
- `memory`：`compactTokens`、`handoverTokens`、`maxContextTokens`、`maxPromptTokens`、`shortTurns`、`retrieveCount`
- `search`：`enabled`、`provider`（`deepseek` / `scrape`）、`dailyMax`、`readPages`、`fetchDailyMax`
- `proactive`：`enabled`、`idleMinutesMin`/`Max`、`quietStart`/`End`、`maxPerDay`、`dreamEnabled`、`dreamHour`
- `qq`：`enabled`、`botAccount`、`whitelist`（主人 QQ 列表）、`groupWhitelist`、`groupAtOnly`、`allowAllPrivate`、`sendStickers`、`selfFollowUp`、`desktopNotify`、`agentBridgeMode`（`off`/`command`/`inbox`/`auto`）、`agentBridgePrefix`（默认 `/agent`）
- `presence`：`neuroEnabled`、`neuroStrength`、`forgettingCurve`、`sensesEnabled`、`cameraEnabled`、`micEnabled`、`speakReplies`
- `tts`：`enabled`、`voice`、`rate`、`pitch`、`maxPerDay`、`callEnabled`、`rvc`（`enabled`/`model`/`transpose`/`f0`/`indexRate`）
- `social`：QQ 空间 / 小红书 / X / 抖音全部开关、活跃窗口与限额
- `ownerTools`：`enabled`、`desktop`、`sourceWrite`、`maxSteps`
- `cost`：`lowBalanceCny`、`stopBalanceCny`、`maxDailyCostCny`
- `persona` / `momLetter` / `sentinel`：通过 `bizhi_settings_update` 的 `persona`、`momLetter`、`sentinel` 参数直接更新。

## 2. 核心功能工具速查

| 场景 | 工具 | 说明 |
|---|---|---|
| 全局诊断与模型路由 | `bizhi_status` / `bizhi_service_control` | 状态总览、健康检查、重启、维护模式、事件/思考/日志、模型测试 |
| 对话与历史 | `bizhi_chat` / `bizhi_messages` | 与小知对话（支持本地图片路径）、读历史消息/会话 |
| 记忆与人格 | `bizhi_memory` / `bizhi_self_notes` / `bizhi_intentions` | 查/增/改/删三层记忆、读日记周记交接信、看她自己改写的自我档案、管理惦记 |
| 主动动作 | `bizhi_companion_action` | 触发主动问候、写日记、写周记、睡前做梦、压缩记忆、交接信 |
| 陪伴与语音 | `bizhi_presence` / `bizhi_voice` | 查看神经递质/大脑计数/感官/遗忘曲线、朗读、RVC 选音色与试听 |
| QQ 与远程控 Agent | `bizhi_qq_manage` / `bizhi_qq_agent_inbox` | 绑主人、核对投递台账、发消息给主人或白名单群、处理主人从 QQ 发来的 `/agent` 指令 |
| 社交平台运营 | `bizhi_social_posts` / `bizhi_qzone` / `bizhi_xhs` / `bizhi_x` / `bizhi_douyin` | 动态草稿/资讯选题/视频合成、空间/小红书/X/抖音登录读取与受控互动 |
| 搜索/任务/桌面/哨兵 | `bizhi_search` / `bizhi_owner_tasks` / `bizhi_desktop` / `bizhi_sentinel` | 联网搜与读页、主人任务追踪取消、Windows 桌面操作、异机哨兵备份 |

## 3. 外部发布与高风险操作规范

- 涉及公开平台真发（`bizhi_xhs` `note_publish` / `dm_send`、`bizhi_x` `publish`、`bizhi_douyin` `reply_send`、`bizhi_social_posts` `publish_qzone`）或桌面操控（`bizhi_desktop`）时，**必须先向用户展示草稿或确认目标，经用户明确同意后再执行**。
- 涉及发送结果未知（`unknown` / `DELIVERY_UNKNOWN`）时，用 `bizhi_qq_manage(action="journal")` 或对应平台查询状态先核对，**禁止盲目重发**。
