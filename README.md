# 小知（BiZhi）· 全功能多 Agent 插件（`ZhiNengAiChaJian`）

**把完整的「小知（BiZhi）」AI 伴侣与多平台运营系统打包为一个自包含、零侵入、免 API Key 的多 Agent 插件**：原生适配 **Antigravity（`agy`）**、**Claude Code / Claude Desktop**、**Codex CLI**、**DeepSeek Harness（`dsh`）** 以及任何标准 **MCP（Model Context Protocol）** 宿主 Agent。

- **免 API Key 直接复用宿主 Agent 模型**：默认 `model.backend = "auto"` 按 `MCP Sampling → Agent CLI（agy / claude / codex / dsh）→ 可选 HTTP API` 顺序路由，QQ 聊天、事后反思、日记周记与社交文案全部由当前 Agent 模型驱动，无需单独申请与付费 DeepSeek API。
- **Agent 内对话 + 桌面端右侧可视化面板（无需打开网页控制台）**：通过 **24 个 `bizhi_*` MCP 工具**与 **6 个 `bizhi://*`/`ui://*` 资源**，在对话里即可完成全部 12 组设置；同时在 **Antigravity 桌面端（原生 MCP App 右侧边栏 + 左侧入口）** 和 **DeepSeek Harness 桌面端（已安装插件开关 + 右侧 Shadow DOM 设置抽屉）** 提供直接可视化的控制与设置界面。
- **随 Agent 启停、零干扰设计**：首次调用工具时自动在后台拉起本地 BiZhi 守护进程（或安全挂载已有实例），宿主 Agent 退出时自动优雅关闭守护进程并释放运行锁；仅在用户明确提及 BiZhi/小知/QQ/社交/记忆等需求时触发，绝不干扰 Agent 的日常编码与其它任务。
- **QQ 远程控制宿主 Agent**：主人在 QQ 私聊发送 `/agent <指令>` 或 `让agent <指令>`，即可直接驱动宿主 Agent 执行任务或进入 `agent_inbox` 收件箱，由 Agent 处理后自动回传结果到 QQ。

> 安全说明：本仓库不包含任何 API Key、QQ 号、Cookie、私钥或聊天数据库。运行数据、登录态与个人配置均只保留在本机 `.env`、`config/settings.json` 与 `data/` 中（全部已在 `.gitignore` 中忽略）。

---

## 目录

1. [技术架构](#1-技术架构)
2. [全部功能与 MCP 工具清单](#2-全部功能与-mcp-工具清单)
3. [全部设置项详解（Agent 内完成）](#3-全部设置项详解agent-内完成)
4. [多 Agent 安装与配置流程](#4-多-agent-安装与配置流程)
5. [使用流程（从零跑通到日常使用）](#5-使用流程从零跑通到日常使用)
6. [核心功能运行流程及原理解析](#6-核心功能运行流程及原理解析)
7. [目录结构与重资产解耦](#7-目录结构与重资产解耦)
8. [测试验证与常用命令](#8-测试验证与常用命令)
9. [排错 FAQ 与能力边界](#9-排错-faq-与能力边界)

---

## 1. 技术架构

### 1.1 整体架构图

```mermaid
flowchart TB
    subgraph Hosts["宿主 Agent 层（4 大桌面端 + CLI 全适配）"]
        AGY["Antigravity 桌面端 (agy)<br/>plugin.json / mcp_config.json"]
        CLAUDE["Claude 桌面端 & Claude Code<br/>claude_desktop_config.json / .claude-plugin"]
        CODEX["Codex 桌面端 & CLI<br/>~/.codex/config.toml + skills/"]
        DSH["DeepSeek Harness 桌面端 (dsh)<br/>~/.dsh/profiles/desktop/cordis.patch.yml"]
    end

    subgraph MCP["MCP 插件胶水层（src/mcp-server.js）"]
        RPC["Stdio JSON-RPC 2.0<br/>（自动识别行分隔 / Content-Length 帧）"]
        TOOLS["23 个 bizhi_* 工具 + 5 个 bizhi://* 资源"]
        LIFE["托管生命周期管理<br/>（按需拉起 / 复用探测 / 随 Agent 退出关闭）"]
        BRIDGE["环回 Sampling 桥接器<br/>（127.0.0.1:0 + Bearer Token）"]
    end

    subgraph Daemon["BiZhi 本地守护进程（src/index.js · 127.0.0.1:7788）"]
        AUTH["安全网关<br/>Loopback Internal Token / Session / CSRF"]
        LLM["统一模型路由（src/llm.js + src/agent-llm.js）<br/>auto: MCP Sampling → Agent CLI → HTTP API"]
        CORE["核心伴侣引擎<br/>chat.js / prompt.js / memory.js / reflect.js<br/>mood.js / neuro.js / senses.js / intentions.js / self.js"]
        QQBRIDGE["QQ-Agent 桥接（src/agent-bridge.js）<br/>/agent 指令解析 + agent_inbox 队列"]
        SCHED["后台调度器（src/scheduler.js）<br/>主动陪伴 / 做梦 / 日记 / 周记 / 平台轮询 / 哨兵"]
    end

    subgraph Channels["外部通道与本地能力"]
        QQ["QQ（OneBot v11 反向 WS）<br/>SnowLuma / NapCat + 收发台账"]
        SOCIAL["社交平台自动化（src/browser/cdp.js）<br/>QQ空间 / 小红书 / X(推特) / 抖音"]
        VOICE["语音与媒体<br/>TTS(Edge/Matcha/Piper/SAPI) + RVC + SenseVoice ASR + FFmpeg"]
        SYS["受控系统能力<br/>联网搜索 / Win32 桌面操控 / 源码白名单读改 / SSH 异机哨兵"]
    end

    subgraph Storage["本地持久化层（data/ + config/）"]
        DB[("SQLite (node:sqlite WAL)<br/>sessions/messages/memories/moods/posts/costs/events/kv")]
        FILES["Markdown 与媒体<br/>persona.md / mom-letter.md / daily / weekly / letters / profile"]
    end

    Hosts <-->|"Stdio MCP"| RPC
    RPC --> TOOLS --> AUTH
    LIFE -.->|"spawn / shutdown"| Daemon
    LLM <-->|"sampling/createMessage"| BRIDGE <-->|"Stdio"| RPC
    AUTH --> CORE
    AUTH --> QQBRIDGE
    CORE --> LLM
    CORE --> Channels
    QQ <--> QQBRIDGE
    SCHED --> CORE
    SCHED --> Channels
    CORE --> DB
    CORE --> FILES
```

### 1.2 核心技术栈与关键设计

- **运行环境**：纯 Node.js（ESM，`>=22.16`），零前端打包构建，使用 Node 内置 `node:sqlite`（WAL 模式 + `VACUUM INTO` 自动热备份）。
- **单向 stdout 隔离**：[src/mcp-server.js](src/mcp-server.js) 将所有非协议日志重定向到 `stderr`，守护进程日志写入 `data/logs/mcp-daemon.out`，确保 MCP `stdout` 通道 100% 纯净，兼容行分隔 JSON 与 LSP `Content-Length` 两种传输帧。
- **内环认证隔离**：MCP 进程每次启动生成随机 `BIZHI_INTERNAL_TOKEN`（通过请求头 `x-bizhi-internal-token` 仅在本机回环接口生效），使得 Agent 无需控制台密码即可操作全部内部 API，同时保留外部/浏览器访问的 `CONSOLE_PASSWORD` 会话与 CSRF 保护。
- **递归防环保护**：当模型路由到 `Agent CLI` 时，子进程强制注入 `BIZHI_AGENT_BRIDGE_DEPTH=1`；[src/agent-llm.js](src/agent-llm.js) 检测到深度 `>=1` 时立即拒绝二次拉起 CLI，防止 Agent 之间产生无限递归调用。
- **重资产路径解耦**：通过 `BIZHI_ASSETS_ROOT`（[src/config.js](src/config.js) 的 `resolveHeavyPath()`），插件仓库自身保持轻量，语音模型（`asr/`、`voice/`）与 QQ 协议端（`snowluma/`、`napcat/`）可放在仓库内，也可直接指向已有 `BiZhi` 安装目录。

---

## 2. 全部功能与 MCP 工具清单

### 2.1 MCP 工具全览（24 个工具）

| 工具名 | 核心能力 | 常见操作示例 |
|---|---|---|
| `bizhi_status` | 全局状态总览 | 查看模型路由、心情、记忆计数、QQ 连接、社交状态、待处理任务、费用与健康告警 |
| `bizhi_service_control` | 守护进程控制与诊断 | `health` / `restart` / `maintenance_on` / `maintenance_off` / `logs` / `thoughts` / `events` / `balance` / `costs` / `model_test` |
| `bizhi_settings_get` | 读取全部或分区设置 | 查看 `all` 或指定 `companion`/`model`/`memory`/`search`/`proactive`/`social`/`qq`/`ui`/`presence`/`ownerTools`/`cost`/`tts`/`sentinel`/`persona`/`momLetter` |
| `bizhi_settings_update` | 在 Agent 内修改所有设置 | 合并更新任意设置（自动 `If-Match` 版本校验）、重写 `persona.md`、`mom-letter.md` 或哨兵配置 |
| `bizhi_chat` | 与小知对话 | 发送文字与可选本地图片路径（自动附带三层记忆、潮汐语境、心情、工具与联网搜索） |
| `bizhi_messages` | 聊天历史与会话 | 分页拉取消息记录或列出历史/当前会话 |
| `bizhi_companion_action` | 手动触发伴侣日程 | `proactive`（主动找你）/ `daily`（日记）/ `weekly`（周记）/ `dream`（睡前做梦）/ `compact`（压缩）/ `handover`（交接信）/ `reset_schedule` / `retry_reflections` |
| `bizhi_memory` | 三层记忆与信件管理 | `overview` / `list` / `search` / `add` / `update` / `delete` / `list_letters` / `read_letter` |
| `bizhi_self_notes` | 自我档案管理 | 查看小知自己在反思中写的「自我档案」、修改历史版本或清空 |
| `bizhi_intentions` | 惦记清单管理 | 列出当前惦记事项或手动标记完成 |
| `bizhi_presence` | 身体状态与拟人系统 | 查看 5 种神经递质、大脑真实计数、感官记忆、遗忘曲线，重置神经递质或清空感官 |
| `bizhi_voice` | 语音合成与 RVC 变声 | 查看 TTS/RVC/ASR 引擎与音色列表、朗读、试听、RVC 预览与切换、QQ 语音回声检查 |
| `bizhi_qq_manage` | QQ 通道全量管理 | `setup` / `health` / `capabilities` / `journal`（台账）/ `resolve_journal` / `bind_owner` / `reset_owner` / `stop` / `send_owner` / `send_group` / 各类测试发消息/语音/表情/截图 |
| `bizhi_qq_agent_inbox` | QQ 远程控制 Agent 收件箱 | `list` 查看主人从 QQ 发来的 `/agent` 指令、`reply` 回复并自动发回 QQ、`dismiss` 忽略 |
| `bizhi_social_posts` | 动态创作与视频合成 | `workspace` / `list` / `generate` / `news`（AI 资讯选题）/ `comments` / `approve` / `mark_posted` / `publish_qzone` / `render_video`（抖音口播 MP4）/ `video_tasks` / `delete` |
| `bizhi_qzone` | QQ 空间运营 | `status` / `verify` / `feed` / `save_cookie` / `clear_cookie` / `import_napcat` / `draft_reply` / `send_reply` / `auto_reply_run` |
| `bizhi_xhs` | 小红书全链路自动化 | 登录验证、刷发现页、自动评论/回复/赞/藏、图文笔记填稿/发布/存草稿、私信读写绑定主人、周报与门面草稿 |
| `bizhi_x` | X（推特）自动化 | 代理检测、登录验证、读时间线/推文/关注图、点赞/转推/回评、起草与 15 分钟核对发推、私信/关注草稿 |
| `bizhi_douyin` | 抖音运营与视频理解 | 绑定账号、读推荐/作品、评论收件箱监听与带实机闸门的回复草稿/发送、自动刷视频（画面帧+SenseVoice 音轨理解） |
| `bizhi_search` | 联网搜索与网页正文读取 | 查看搜索状态配额，或执行带隐私闸门的网页搜索 / URL 正文读取 |
| `bizhi_owner_tasks` | 主人聊天工具任务追踪 | 查看运行中/历史工具任务步骤与回执，或立即取消进行中的任务 |
| `bizhi_desktop` | 受控 Windows 桌面操作 | 截图、列窗口、聚焦、点击、滚轮、键入、快捷键、打开网页/应用（须在设置开启 `ownerTools.desktop`） |
| `bizhi_sentinel` | 异机哨兵备份与心跳 | 查看状态、配置本地/SSH 服务器备份模式、手动触发心跳或数据库/记忆 `tar.gz` 备份 |
| `bizhi_open_panel` | 打开可视化控制面板 | 在 Antigravity 右侧边栏 / 主侧边栏打开「小知 BiZhi」MCP App 可视化设置面板 |

### 2.2 MCP 资源列表（6 个只读/界面资源）

- `ui://bizhi/panel.html` — Antigravity MCP App 右侧边栏 & 主侧边栏可视化控制界面（`text/html;profile=mcp-app`）
- `bizhi://status` — 小知完整实时运行状态 JSON
- `bizhi://settings` — 全部配置（API Key 已脱敏）
- `bizhi://persona` — 当前角色人设 Markdown（`config/persona.md`）
- `bizhi://self-notes` — 小知自己编写的自我档案与历史版本
- `bizhi://memory/overview` — 核心档案、重点记忆、长期周记与信件总览

---

## 3. 全部设置项详解（Agent 内完成）

在插件模式下，**所有原本在网页控制台「设置页」调整的配置，都可以直接用自然语言让 Agent 调用 `bizhi_settings_get` 与 `bizhi_settings_update` 完成**。配置会自动校验范围、保留掩码保护的 API Key，并持久化到本机 `settings.json`。

### 3.1 `model` —— 模型路由与生成参数

| 字段 | 默认值 | 说明 |
|---|---|---|
| `backend` | `"auto"` | 模型后端策略：<br>• `"auto"`（推荐）：优先 `mcp-sampling` → 自动探测本地 `agent-cli` → 兜底 HTTP `api`<br>• `"mcp-sampling"`：强制通过 MCP `sampling/createMessage` 使用宿主 Agent 模型<br>• `"agent-cli"`：强制调用本机 Agent CLI<br>• `"api"`：使用传统 OpenAI 兼容 HTTP API |
| `agentCli` | `"auto"` | 指定 CLI：`auto` / `agy` / `claude` / `codex` / `dsh` / `custom` |
| `agentCliCommand` | `""` | 当 `agentCli="custom"` 时的自定义命令行模板 |
| `agentCliTimeoutSeconds` | `120` | Agent CLI 单次超时（15–300 秒） |
| `name` | `"deepseek-flash"` | HTTP API 模式使用的模型名 |
| `apiBase` / `apiKey` | `""` | 可选的 OpenAI 兼容 `/v1` 地址与密钥（填在 `settings.json`，不进 Git） |
| `temperature` | `0.95` | 聊天基础温度（0.1–1.5，会随心情微调） |
| `chatMaxTokens` / `reflectMaxTokens` | `1800` / `900` | 聊天与反思输出上限 |
| `thinkingMode` / `reasoningEffort` | `"adaptive"` / `"low"` | 思考模式开关与强度（`low` / `high` / `max`） |
| `reflectEvery` / `reflectMinSeconds` / `reflectMaxDailyCny` | `4` / `120` / `0.5` | 每隔几轮私聊做一次事后反思、最小间隔秒数、每日反思预算 |

### 3.2 `companion` 与人设文件 —— 身份与称呼

- `companion.name`（默认 `"小知"`）、`userName`（他希望被叫的名字）、`nickname`（平时亲密昵称，默认 `"笨蛋"`）、`intro`（简介）。
- **人设（`persona`）与交心信（`momLetter`）**：通过 `bizhi_settings_update({ persona: "...", momLetter: "..." })` 直接改写，实时生效。

### 3.3 `qq` —— QQ 通道与远程控制 Agent

| 字段 | 默认值 | 说明 |
|---|---|---|
| `enabled` | `true` | 是否开启 OneBot v11 QQ 通道 |
| `botAccount` | `""` | 机器人小号 QQ（5–12 位数字），保存时自动同步到 `qq-account.txt` |
| `whitelist` / `groupWhitelist` | `[]` | 私聊允许名单 / 群聊允许名单 |
| `allowAllPrivate` / `groupAtOnly` | `false` / `true` | 是否放行陌生私聊 / 群里是否仅被 `@` 时回复 |
| `autoBindWhitelist` | `true` | 白名单首个私聊账号自动绑定为主人 |
| `maxRepliesPerHour` | `120` | 每小时 QQ 回复速率上限 |
| `sendStickers` / `stickerChance` / `learnImages` | `true` / `0.2` / `true` | 表情包发送、触发概率、学习主人发来的表情图 |
| `selfFollowUp` / `selfFollowUpChance` / `selfFollowUpDelaySeconds` | `true` / `0.25` / `25` | 没得到回复时偶尔像真人一样补一句话 |
| `sleepyMode` / `desktopNotify` | `true` / `true` | 深夜困倦降频 / Windows 桌面气泡断线提醒 |
| `agentBridgeMode` | `"command"` | **QQ 远程控 Agent 模式**：<br>• `"command"`：用 Agent LLM 直连执行并立即回传 QQ<br>• `"inbox"`：存入收件箱，由宿主 Agent 通过 `bizhi_qq_agent_inbox` 人工/会话内处理<br>• `"auto"`：先尝试直连执行，无法直连时自动转入收件箱<br>• `"off"`：关闭远程控制 |
| `agentBridgePrefix` | `"/agent"` | QQ 触发指令前缀（除前缀外也支持 `让agent...` / `叫agent...`） |

### 3.4 `memory` —— 三层记忆与上下文窗口

- `shortTurns`（`16`，范围 6–80）：直接送入提示词的近期未压缩轮数。
- `retrieveCount`（`6`）/ `retrieveBudgetTokens`（`1200`）：每次按潮汐与相关性召回的重点记忆条数与预算。
- `compactTokens`（`24000`）/ `handoverTokens`（`48000`）：触发对话增量压缩、触发「给未来写交接信并开启新会话」的 token 阈值。
- `maxPromptTokens`（`3500`）/ `maxInputTokens`（`6000`）/ `maxContextTokens`（`64000`）：系统背景、历史对话与总上下文硬上限。

### 3.5 `proactive`、`presence` 与 `tts` —— 主动陪伴、情绪与语音

- **`proactive`**：`enabled`、`idleMinutesMin`/`Max`（25–120 分钟随机找你）、`quietStart`/`quietEnd`（默认 `00:30`–`08:30` 免打扰）、`maxPerDay`（3）、`maxUnanswered`（连续 2 条未回即停）、`dreamEnabled`/`dreamHour`（每晚 23 点做梦）。
- **`presence`**：`neuroEnabled`（5 维神经递质开关）、`neuroStrength`（0.35）、`forgettingCurve`（拟人遗忘曲线开关）、`sensesEnabled`（五感记忆开关）、`cameraEnabled`/`cameraDailyMax`/`cameraIntervalSeconds`、`micEnabled`、`speakReplies`/`speakDailyMax`。
- **`tts` & `tts.rvc`**：`enabled`、`voice`（默认 `zh-CN-XiaoxiaoNeural`，可选 `local-matcha` / `local-piper` 等 13 种音色）、`rate`、`pitch`、`volume`、`maxPerDay`、`chance`、`callEnabled`/`callDailyMax`/`callMinIntervalSeconds`（QQ 异步语音通话模式）、`rvc`（`enabled`、`model`、`transpose`、`indexRate`、`protect`、`f0`、`timeoutSeconds`）。

### 3.6 `search`、`social`、`ownerTools`、`cost` 与 `sentinel`

- **`search`**：`enabled`、`provider`（`deepseek` 或免费 `scrape`）、`dailyMax`、`readPages`、`fetchDailyMax`、`pageMaxChars`。
- **`social`**：
  - 通用：`enabled`、`activeStart`–`activeEnd`（`09:30`–`22:30`）、`dailyPostMax`。
  - QQ 空间：`qzoneAutoPost`、`qzoneAutoReply`、每小时/每日限额、最大回评文章年龄。
  - 小红书：`xhsEnabled`、`xhsAutoBrowse`、`xhsAutoReply`、`xhsAutoLike`、`xhsAutoCollect`、`xhsAutoPublish`、`xhsDmReply`、`xhsDmAutoOwner`、`xhsSearchKeywords` 及各项日/时上限。
  - X（推特）：`xEnabled`、`xAutoBrowse`、`xReadOnly`、`xAutoReply`/`Like`/`Retweet`、`xOwnerName`/`Handle`、`xDmDraft`、`xFollowDraft`、`xSearchKeywords` 及上限。
  - 抖音：`douyinAutoPost`、`douyinAudioEnabled`（视频音轨转写开关）、`douyinAudioSeconds`（4–30 秒）。
- **`ownerTools`**：`enabled`、`desktop`、`sourceWrite`、`maxSteps`（1–30）。
- **`cost`**：`lowBalanceCny`（5）、`stopBalanceCny`（1.5）、`maxDailyCostCny`（3）——使用宿主 Agent 模型时单次记 `0` 元，仍保留该防刷熔断机制保护 API 与搜索额度。
- **`sentinel`**：通过 `bizhi_sentinel(action="configure", ...)` 或 `bizhi_settings_update({ sentinel: { mode, enabled, host, user, keyFile } })` 设置异机 SSH 备份。

> **在 Agent 中直接改设置的对话示例**：
> - 「帮我把小知对我的称呼改成“学长”，然后把模型后端锁定成 `auto`，QQ 主人白名单设为 `123456789`」
> - 「开启小知的神经递质和拟人遗忘曲线，并把 QQ 远程控制模式改为 `auto`」
> - 「把小红书自动逛帖开启，每天最多评论 3 条，只浏览关键字“AI 工具、效率”」

---

## 4. 多 Agent 安装与配置流程

### 4.1 环境要求

- **Node.js 22.16+**（推荐 Node 24 LTS）
- 克隆并安装依赖：

```bash
git clone https://github.com/clowndest-svg/ZhiNengAiChaJian.git
cd ZhiNengAiChaJian
npm ci
```

### 4.2 一键安装到所有已安装 Agent（推荐）

仓库自带跨平台安装器 [tools/install-agent.mjs](tools/install-agent.mjs)（Windows 可直接运行 [install-agent.bat](install-agent.bat)）：

```bash
# 1) 全新安装，注册到所有支持的 Agent（Antigravity / Claude / Codex / dsh）
node tools/install-agent.mjs --target all

# 2) 如果你之前已经在 D:\RuanJian\BiZhi 跑过小知，一键复用原有记忆库、设置、人设与语音/QQ重资产：
node tools/install-agent.mjs --target all --reuse-data "D:\RuanJian\BiZhi\data"

# 3) 仅安装到指定 Agent，并指定外部重资产目录或端口：
node tools/install-agent.mjs --target codex,claude --assets-root "D:\RuanJian\BiZhi" --port 7788

# 4) 卸载所有 Agent 中的 MCP 配置（仅移除 bizhi-companion，不删除你的本地记忆数据）：
node tools/install-agent.mjs --target all --uninstall
```

### 4.3 四大桌面端 & CLI 各 Agent 单独配置说明

#### ① Antigravity 桌面端（`agy`）—— 支持原生右侧边栏可视化面板
1. **方式 A（完整插件包：含右侧边栏 MCP App 面板 + 技能 `SKILL.md` + 规则 `AGENTS.md` + MCP，推荐全新用户）**：
   ```bash
   agy plugin validate . --strict
   agy plugin install "D:\RuanJian\BiZhi\ChaJian"
   ```
   > 安装后在 Antigravity 右侧边栏点击 **`+` 号** 或左侧栏即可直接打开 **「小知 BiZhi」可视化控制台**（同款 Claude Studio 右侧栏体验），或对 Agent 说「打开小知控制面板」触发 `bizhi_open_panel`。
2. **方式 B（复用已有数据或重资产时挂载 MCP + Skill）**：
   ```bash
   node tools/install-agent.mjs --target antigravity --reuse-data "D:\RuanJian\BiZhi\data"
   ```
   若本机暂未把 `agy` 加入 `PATH`，安装器会自动回退写入 `~/.gemini/config/mcp_config.json` 与 `~/.gemini/config/skills/bizhi-companion/SKILL.md`（不触碰 `config.json`）。安装后重启 Antigravity 桌面端或刷新 MCP 服务即可。

#### ② Claude 桌面端（Claude Desktop）与 Claude Code
- **Claude 桌面端（Claude Desktop）**：
  - Windows 上不同安装渠道的配置文件位置不同：`install-agent.mjs --target claude-desktop` 会自动同时探测并更新以下已存在的配置位置（保留 `deploymentMode`、`preferences` 与已有 `mcpServers`）：
    - `%APPDATA%\Claude\claude_desktop_config.json`（标准桌面安装包）
    - `%LOCALAPPDATA%\Claude\claude_desktop_config.json`
    - `%LOCALAPPDATA%\Claude-3p\claude_desktop_config.json`（3p / Cowork 桌面端）
    - `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude\claude_desktop_config.json`（Microsoft Store / MSIX 版）
  - macOS：`~/Library/Application Support/Claude/claude_desktop_config.json`；Linux：`~/.config/Claude/claude_desktop_config.json`。
  - 修改后**完全退出并重启 Claude 桌面端**，在输入框工具栏中可看到 `bizhi-companion` 的 23 个工具。
- **Claude Code**：仓库包含 [.claude-plugin/plugin.json](.claude-plugin/plugin.json)，可直接加载插件目录，或由 `install-agent.mjs --target claude` 写入 `~/.claude.json`。

#### ③ Codex 桌面端 & Codex CLI
- 运行 `node tools/install-agent.mjs --target codex`（或 `--target codex-desktop`）：
  1. 幂等写入 `~/.codex/config.toml` 的 `[mcp_servers.bizhi_companion]` 与 `[mcp_servers.bizhi_companion.env]` 段，保留你原有的模型、项目与其它 MCP 配置不被覆盖；
  2. 同步安装技能指引到 `~/.codex/skills/bizhi-companion/SKILL.md`，使 Codex 桌面端新开对话即可原生识别全部 23 个 MCP 工具与设置用法。

#### ④ DeepSeek Harness 桌面端（`dsh` Desktop）& Web 端 —— 「已安装插件」可见 + 原生右侧边栏面板
- 仓库内的 [adapters/dsh](adapters/dsh) 已打包为标准 DSH Bundle 插件（`bizhi-companion-dsh`，带 `icon.png`、`cordis.patch.yml` 与 `dsh.client` 客户端模块 [client.js](adapters/dsh/client.js)）。
- 运行：
  ```bash
  # 自动探测本机已有的 desktop / web profile，同时完成：
  # 1) cordis.patch.yml 挂载 24 个 bizhi_* MCP 工具（免 API Key 复用 DSH 模型）
  # 2) profiles/<profile>/package.json 与 node_modules 注册 bizhi-companion-dsh 可视化插件
  node tools/install-agent.mjs --target dsh
  # 或显式指定 desktop profile：
  node tools/install-agent.mjs --target dsh --dsh-profile desktop
  ```
- **彻底退出并重启 DeepSeek Harness 桌面端**后即可在两处看到：
  1. 左侧 **「插件 → 已安装插件」** 中的 **`bizhi-companion-dsh`** 图标与开关；
  2. 右侧栏「开始」面板中新增的 **「小知 BiZhi」** 入口（紧邻「上下文」）及 DSH「设置」内的独立面板，点击即可查看状态、保存全部设置、编辑人设与收发测试对话。手动挂载 MCP 可参考 [adapters/dsh/cordis.patch.example.yml](adapters/dsh/cordis.patch.example.yml)。

---

## 5. 使用流程（从零跑通到日常使用）

1. **安装插件到你的 Agent**：执行 `node tools/install-agent.mjs --target <目标>` 后，重启或新开一个 Agent 会话。
2. **验证就绪**：在 Agent 中说「查看小知状态」，Agent 会调用 `bizhi_status` 自动拉起守护进程并返回模型路由、记忆、QQ 与预算读数（默认免 Key 直接走宿主 Agent 模型）。
3. **在 Agent 中完成初始化设置**：
   - 告诉 Agent 你的称呼、小知人设调整、是否打开神经递质/遗忘曲线/感官记忆；
   - 如需接入 QQ：在 Agent 中设置机器人小号 `qq.botAccount` 与主人白名单 `qq.whitelist`，配置 `.env` 中的 `ONEBOT_TOKEN` 与 `BIZHI_QQ_PROVIDER=snowluma`（或 `napcat`），启动 SnowLuma/NapCat 扫码登录机器人小号即可；
   - 如需运营小红书/X/抖音/QQ 空间：直接让 Agent 调用 `bizhi_xhs(action="login")`、`bizhi_x(action="login")`、`bizhi_douyin(action="connect", login=true)` 或 `bizhi_qzone(action="import_napcat")`。
4. **日常使用**：
   - 在 Agent 内直接与小知对话、管理记忆与日记、起草与审批多平台动态；
   - 在手机 QQ 与小知私聊，或发送 `/agent 帮我看下...` / `让agent...` 从手机远程给电脑上的宿主 Agent 下达任务；
   - 关闭宿主 Agent 时，MCP 进程收到 stdin EOF 后会自动安全关闭托管的 BiZhi 守护进程并清理运行锁。

---

## 6. 核心功能运行流程及原理解析

### 6.1 插件生命周期与宿主模型 Sampling 环回流程

```mermaid
sequenceDiagram
    participant Host as 宿主 Agent (agy/claude/codex/dsh)
    participant MCP as src/mcp-server.js (Stdio)
    participant Bridge as Loopback Sampling Bridge
    participant Daemon as src/index.js (BiZhi Daemon)

    Host->>MCP: initialize (声明 capabilities.sampling)
    MCP-->>Host: 返回 23 tools + 5 resources
    Note over MCP,Daemon: 后台探活 127.0.0.1:PORT/api/health<br/>未运行则启动子进程并注入 BIZHI_INTERNAL_TOKEN

    Host->>MCP: tools/call bizhi_chat({ text })
    MCP->>Daemon: POST /api/chat (x-bizhi-internal-token)
    Daemon->>Bridge: POST /sample (BIZHI_MCP_SAMPLING_TOKEN)
    Bridge->>Host: JSON-RPC sampling/createMessage
    Host-->>Bridge: 生成回复内容 (零外部 API 费用)
    Bridge-->>Daemon: 返回文本内容
    Daemon-->>MCP: 落库 + 调度事后反思，返回结果
    MCP-->>Host: tool result

    Host--xMCP: Agent 退出 (stdin EOF / SIGTERM)
    MCP->>Daemon: POST /api/shutdown → wait → SIGTERM
    Daemon->>Daemon: 停调度器、断 WS、关 SQLite、删 app-runtime.lock
    MCP-->>Host: exit(0)
```

### 6.2 模型路由三级降级机制（[src/llm.js](src/llm.js) + [src/agent-llm.js](src/agent-llm.js)）

当 `model.backend = "auto"`（插件默认）时：
1. **第一优先级：`mcp-sampling`** —— 若 MCP Server 提供了 `BIZHI_MCP_SAMPLING_URL` 且宿主声明支持 `sampling`，直接复用当前会话的宿主模型。若宿主返回 `SAMPLING_UNSUPPORTED`（如部分仅支持工具调用的 CLI 客户端），自动无缝降级到下一级。
2. **第二优先级：`agent-cli`** —— 按设置调用本机检测到的 `agy` / `claude` / `codex` / `dsh` / 自定义 CLI，提示词通过参数或 `stdin` 传入，自动清理 ANSI 控制符并按需抽取 JSON；同时携带 `BIZHI_AGENT_BRIDGE_DEPTH=1` 防止递归死循环。
3. **第三优先级：`api`** —— 若上述通道均不可用且用户配置了 `apiKey`，自动回落到 OpenAI 兼容 HTTP 接口（支持流式 SSE、思考链控制与缓存命中统计）。

### 6.3 QQ 消息收发、投递台账与 QQ 远程控制 Agent

1. **入站幂等与聚合（[src/channels/onebot.js](src/channels/onebot.js) + [src/onebot-receipts.js](src/onebot-receipts.js)）**：
   - 每条 OneBot 消息先按 `(self_id, message_type, group_id, user_id, message_id/time)` 生成 SHA-256 回执键写入 `qq_inbox`；服务崩溃重启后未确认记录标 `review`，出站未确认标 `unknown`，绝不盲目重发。
   - 普通消息进入 2.2 秒防抖聚合窗口，自动解析引用回复上下文、图片与 QQ 视频（抽帧 + SenseVoice 转写音轨）。
2. **QQ 远程控 Agent（[src/agent-bridge.js](src/agent-bridge.js)）**：
   - 仅限**已绑定主人私聊**触发，群聊与访客完全隔离。
   - 匹配 `/agent <指令>` 或 `让agent <指令>` 后：
     - `command` / `auto` 模式：记录到 `agent_inbox` 后立即调用宿主 Agent 模型执行，结果按 QQ 气泡分段发回主人；
     - `inbox` 模式（或无直连后端时回落）：存入持久收件箱等待宿主 Agent 调用 `bizhi_qq_agent_inbox(action="list" / "reply")` 处理并自动回传。

### 6.4 三层记忆、月亮潮汐、事后反思与隐私防线

1. **三层记忆 + 潮汐排序 + 遗忘曲线（[src/memory.js](src/memory.js) + [src/forgetting.js](src/forgetting.js)）**：
   - `core`（核心档案）、`mid`（重点记忆，支持热区与冷仓打捞复活）、`long`（周记与交接信）。
   - 「月亮潮汐」聚合近 3 天私聊原话、日记摘要和未完成惦记，按时间衰减动态抬升相关记忆分值，话题退潮后自动恢复。
2. **持久化事后反思（[src/reflect.js](src/reflect.js) + [src/reflection-work.js](src/reflection-work.js)）**：
   - 仅针对确认送达的主人私聊进入 `reflection_work` 队列。
   - 单事务原子更新：内心独白、心情与神经递质冲量、记忆/核心档案/感官记忆（**强制逐字原话 `evidence` 校验，模型编造即拒收**）、惦记清单、以及小知自己改写的「自我档案」（[src/self.js](src/self.js)）。
3. **单向隐私门禁（[src/privacy.js](src/privacy.js)）**：
   - 群聊/访客走完全隔离的 `buildRestrictedPrompt`，不读取任何私人记忆；
   - 所有对外动态（QQ 空间/小红书/X/抖音）草稿生成后必须通过 `assertPublicContent`（屏蔽亲密词、时间点、手机号/密钥以及最近 60 条私聊的 8 字滑窗碰撞检测）。

---

## 7. 目录结构与重资产解耦

```text
ChaJian/
├── plugin.json                  # Antigravity 插件清单
├── mcp_config.json              # Antigravity MCP 配置
├── .claude-plugin/plugin.json   # Claude Code 插件清单与 MCP 定义
├── adapters/
│   ├── claude/.mcp.json         # Claude 独立 MCP 模板
│   └── dsh/                     # DeepSeek Harness (dsh) 适配器与 cordis.patch.example.yml
├── skills/bizhi-companion/SKILL.md  # Agent 操作技能文档
├── rules/AGENTS.md              # 非侵入式插件边界规则
├── install-agent.bat            # Windows 一键安装入口
├── src/
│   ├── mcp-server.js            # MCP Server + Sampling 桥 + 守护进程托管
│   ├── agent-llm.js             # MCP Sampling / Agent CLI 多端模型桥接
│   ├── agent-bridge.js          # QQ 远程控制 Agent 指令解析与收件箱
│   ├── index.js                 # BiZhi HTTP 服务 / API / 启动自愈入口
│   ├── chat.js / prompt.js / llm.js / memory.js / reflect.js / ...
│   ├── channels/                # onebot.js / qzone.js / xhs*.js / x*.js / douyin.js
│   └── browser/cdp.js           # 自研轻量 Chrome CDP 控制器
├── web/                         # 可选保留的本地 Web 控制台静态资源
├── config/
│   ├── default-settings.json    # 全量默认设置模板
│   ├── persona.md               # 角色人设模板
│   └── mom-letter.md            # 交心信空模板
├── tools/
│   ├── install-agent.mjs        # 多 Agent 一键安装与卸载器
│   ├── check.mjs / test.mjs     # 静态检查与隔离测试运行器
│   └── ...                      # 桌面脚本、TTS/RVC 安装、QQ 版本冻结等工具
└── tests/                       # 全量单元、契约与 MCP 端到端测试
```

- **重资产目录（不提交 Git，可通过 `BIZHI_ASSETS_ROOT` 外部挂载）**：
  - `asr/`（SenseVoice 识别模型 & Piper TTS）
  - `voice/`（Matcha 本地 TTS、Edge Python 环境、RVC 变声环境与音色模型）
  - `snowluma/` 或 `napcat/`（QQ 协议端）

---

## 8. 测试验证与常用命令

所有自动化测试均在独立隔离目录执行，不会读写真实生产 `data/` 与外部服务：

```bash
# 1. 全量语法静态检查
npm run check

# 2. 仅运行插件核心专项测试（Agent LLM + MCP Server + 多 Agent 安装器 + 外部重资产）
npm run test:plugin

# 3. 运行全量单元与契约测试（718 项用例，包含原有全部业务与插件测试）
npm test

# 4. Antigravity 插件结构严格校验
agy plugin validate . --strict

# 5. 直接以 stdio 模式手动启动 MCP Server（供调试器或自定义宿主挂载）
npm run mcp
```

---

## 9. 排错 FAQ 与能力边界

- **安装插件后会影响 Agent 做普通编程任务吗？**
  不会。`skills/bizhi-companion/SKILL.md` 与 `rules/AGENTS.md` 均明确限定仅在提及小知/BiZhi/QQ/社交/记忆等请求时才调用 `bizhi_*` 工具；`mcp-server.js` 只暴露 `bizhi_*` 前缀工具，不修改宿主 Agent 的任何系统提示或其它工具。
- **不填 DeepSeek API Key 真的能用吗？**
  可以。默认 `model.backend = "auto"` 会优先走宿主 Agent 的 `MCP Sampling` 或本机已安装的 Agent CLI（`agy` / `claude` / `codex` / `dsh`）。唯一受影响的是「DeepSeek 官方付费联网搜索接口」，无 Key 时会自动退回内置免费的 Bing/搜狗网页抓取兜底，不影响聊天、记忆与运营。
- **如果已有 `D:\RuanJian\BiZhi` 的数据，怎么迁移？**
  安装时传入 `--reuse-data "D:\RuanJian\BiZhi\data"`，安装器会自动关联原 `data/` 数据库、原 `settings.json` / `persona.md` 以及原目录下的 `asr/`、`voice/`、`snowluma/`/`napcat/` 重资产，旧记忆与登录态无缝继承。且通过 `app-runtime.lock` 保证同一数据目录同一时刻只允许一个进程实例运行。
- **Agent 退出后守护进程会残留吗？**
  由 `mcp-server.js` 自己拉起的守护进程会在 `stdin` 关闭或收到 `SIGINT`/`SIGTERM` 时自动接收 `/api/shutdown` 并优雅退出、释放 `app-runtime.lock`；如果是挂载到外部已提前手动启动的守护进程，则遵循“谁启动谁管理”，不会误杀外部进程。
- **平台自动化风控边界**：QQ、小红书、X、抖音自动化均存在平台风控风险，建议使用专用小号并保持低频；所有公开内容均有自动隐私门禁与人工确认闸门，请勿绕过确认直接批量发送。
