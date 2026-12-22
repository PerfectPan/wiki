---
title: Rex
description: Superlogical 推出的跨设备终端与持久会话多路复用平台：客户端-服务端架构、预览通道中的非终端 Block 与插件机制、与 Agent/MCP 的关系、社区生态现状，以及设计者 Mitchell Hashimoto 对产品定位的理解。
type: topic
category: tooling
created: 2026-12-23
updated: 2026-12-23
timestamp: 2026-12-23
tags:
  - terminal
  - multiplexer
  - blocks
  - libghostty
  - agent
source_refs:
  - https://www.superlogical.com/rex
  - https://www.superlogical.com/vision
  - https://www.superlogical.com/rex/changelog
  - https://x.com/mitchellh/status/2135139540893577598
  - https://news.ycombinator.com/item?id=50750082
---

# Rex

## 摘要

**Rex** 是由 Mitchell Hashimoto 联合创立的 **Superlogical** 开发的客户端-服务端架构终端与持久会话多路复用平台。服务端（Rex Server）驻留在本地或远端主机上，托管长期存活的会话、窗口与各类 Block；原生客户端基于 `libghostty` 渲染终端，并通过 Unix Socket、SSH 或内置 Tailscale 同时连接多台主机，使远端机器的操作接近本机体验。[Rex 官网][rex-site]、[What's Rex][rex-docs-what]

Rex 客户端与自托管服务端免费、无需账号且无使用遥测，已于 2026-12-03 向所有人开放稳定版（macOS / iOS 客户端及 Linux / FreeBSD / Windows 服务端）[公开上线公告][rex-ga]。首批**非终端 Block**能力目前通过**预览通道（Preview Channel）**发布测试，对应 2026-12-21 的 **Rex for Mac `1.0.2-preview.1`（Build 2490）** 与 **Rex Server `1.1.0-preview.2`**。[Changelog][rex-changelog]

## 核心架构与数据流

Rex 由 **Rex Server** 与 **Rex Client** 两部分组成，并将工作空间组织为四类具备不可变 ID 与自定义标签（`label`）的对象：[What's Rex][rex-docs-what]、[CLI 文档][rex-docs-cli]

- **Session（会话）**：一组相关工作（如单个项目），脱离客户端独立运行，断连或退出应用不终止进程。
- **Window（窗口）**：会话内的一个标签页，负责管理一组 Block 的拆分与排布。
- **Block（块）**：窗口内的一个独立应用单元。稳定版 1.0 中默认是终端；从预览版 1.1 起开始支持通过 Block SDK 运行时注册的非终端应用块。
- **Client（客户端）**：连接到一个或多个服务端的程序，包括 macOS、iOS/iPadOS、Windows（Alpha 测试中）原生客户端以及 `rex` CLI。

与 `tmux`、`zellij`、`screen` 等传统终端多路复用器将“终端模拟器 + SSH 传输 + 多路复用器”拆分为三层、由服务端持续发送视口屏幕 diff 的做法不同，Rex 将终端渲染（`libghostty`）、多路复用协议与传输层合为一体（仍支持使用系统 SSH 或内置 Tailscale 建链），将完整状态与数据流交由客户端本地处理。客户端因此可以提供原生滚动、原生文本选择、多客户端独立滚动位置、无前缀键的原生快捷键（如 `Cmd/Ctrl-T` 新建标签），以及弱网下优先保障当前聚焦终端的流量调度。[X 架构对比帖][rex-tmux-diff]

```mermaid
flowchart LR
  subgraph Client["Rex Client（Mac / iOS / Windows Alpha / CLI）"]
    UI["原生窗口与布局管理"]
    VT["libghostty 终端渲染与网格绘制"]
    OS["系统原生剪贴板 / 拖放 / 端口转发"]
  end

  subgraph Server["Rex Server（本机或远端 Linux / macOS / FreeBSD / Windows）"]
    Core["Session / Window / Block 编排与 Server API"]
    Term["终端 Block（PTY / Shell / 程序）"]
    NonTerm["非终端 Block（无 PTY，如文件浏览器 / 查看器）"]
    Proto["开放协议：OSC 7501 状态 / OSC 7577 恢复"]
  end

  Agent["Coding Agent 与脚本（rex CLI / Lua / Skill）"]

  Client <-->|"Unix Socket / SSH / Tailscale"| Core
  Core <--> Term
  Core <--> NonTerm
  Term --> Proto
  Proto --> Core
  Agent <-->|"CLI / Server API / Block 方法与事件"| Core
```

在日常多机开发中，这套客户端-服务端架构还支撑几项跨设备基础能力：[Rex 官网][rex-site]、[会话恢复文档][rex-restore]

- **断连与重启恢复**：重启客户端保留全部会话与历史；重启或升级服务端后，支持 **Program Resume Protocol（OSC 7577）** 或命中检测规则的程序（如 Claude Code、Pi 1.6.1+、配置了 Lua 脚本的 Neovim）可自动按原会话恢复，其余窗格退回原工作目录的 shell。
- **统一活动状态**：通过 [[wiki/topics/systems/osc-7501-program-status|OSC 7501（Program Status Protocol）]] 接收程序上报的 `working`、`blocked`、`done`、`error` 状态，在标签页与 Activity 视图中集中提示需要人工介入的构建或 Agent。
- **跨机剪贴板与端口转发**：多台已连接主机共享剪贴板（支持文本与截图），并可将远端开发服务器自动映射至本地 `localhost` 打开。

## 非终端 Block 机制与已演示能力（预览通道）

2026-12-21，Mitchell Hashimoto 发布约 10 分钟演示视频（[X 演示帖][rex-demo]、[YouTube 同源视频][rex-demo-yt]），展示 Rex 预览通道（Mac `1.0.2-preview.1` / Server `1.1.0-preview.2`；服务端 1.1 预览自 `1.1.0-preview.1` 起引入外部 Block 插件与文件浏览器）的首批非终端 Block。**该视频无官方字幕，下文标明「视频音轨核听」的演示细节均据原始视频音轨核听整理，与帖子正文及 [Changelog][rex-changelog] 分开标注。**

以下为本次预览版已实际演示并可验证的能力：

- **等宽字符网格 TUI 外观，但底层无 PTY / shell / 子进程**：视频演示了内置随附但以外部插件形态运行的两个非终端 Block——文件系统浏览器（`com.superlogical.fs.browser`）与通用文件查看器（`com.superlogical.viewer.file`）。两者在运行时通过 Block SDK 注册，Rex Server 与客户端事先没有任何硬编码知识，也不依赖内部私有 API。虽然界面绘制在等宽字符网格上（Rex 称为「终端 UI 范式，terminal UI paradigm」），但底层不经过 [[wiki/topics/systems/terminal|PTY]]、shell 或子进程，因此在查看器中翻阅 15 万行 CSV（`big.csv`）时按住翻页键仍保持流畅。查看器同时支持格式化与语法高亮压缩 JSON、按 EXIF 自动修正手机竖拍图片朝向、免解压浏览 `.zip` / `.tar` / `.tar.gz` 归档（含 zip bomb 防护），并清理文件中的终端转义序列（[X 演示帖][rex-demo]、[Changelog][rex-changelog]、视频音轨核听）。
- **独立窗口排布与可替换文件打开器（`open.handlers`）**：在文件浏览器中按回车或双击文件，会在旁侧分屏打开独立的查看器 Block。它是一等窗口单元，可直接挪动、拆分或拖进标签页，而不像 Neovim 的分屏那样被限制在单个终端窗格内。文件系统 Block 本身不认识查看器 Block，而是向 Rex Server 发起“打开文件”请求，由服务端按 `open.handlers` 配置（例如 `rex.set("open.handlers.text/csv", "com.superlogical.viewer.file")`）路由到已注册的处理 Block，工作方式类似 macOS / Windows 的文件类型关联，用户可自行替换为第三方 Block（[Changelog][rex-changelog]、视频音轨核听）。
- **系统原生拖放与跨机器文件传输**：非终端 Block 直接接入操作系统原生拖放能力（而非生态支持有限的终端拖放协议）。用户可将文件从 Finder 拖入本机或远端的文件浏览器、终端或支持接收文件的插件 Block，也可将某台远端主机文件浏览器中的文件拖出到本机 Finder、或拖到另一台主机的终端与文件浏览器中；跨主机文件传输由客户端中转完成（Mac 版在面板顶部传输列表展示进度并支持取消），拖入终端会在所有文件传输完成后自动填入路径（[Changelog][rex-changelog]、视频音轨核听）。
- **向人与 Agent 暴露结构化方法与事件**：非终端 Block 可向外声明自定义类型化方法与事件，用户可通过 `rex block call` 调用，服务端也支持 `rex api list --json` / `rex api describe` 导出带 JSON Schema 的自描述文档（[X 评论回复][rex-reply-call]、[Server API 文档][rex-docs-api]）。视频中，用户在文件浏览器选中 `cities.csv` 后，向 Claude（Sonnet）提问当前选中的文件信息；Claude 自行发现并调用该 Block 暴露的 `selected file` 方法获取元数据，再经 Rex Server 读取文件内容，无需抓取终端屏幕文本或模拟按键。Mitchell 形容这种能力声明方式类似 [[wiki/topics/ai/mcp|MCP]] server 或 skill，并在评论区确认：即使 Claude 所在终端与文件浏览器位于不同主机，平台也会识别远端位置并触发跨机文件传输（[X 演示帖][rex-demo]、[X 评论回复][rex-reply-remote]、视频音轨核听）。
- **与 Agent 的双向驱动能力**：在非终端 Block 之外，Rex 稳定版已提供 `rex` CLI（`rex run`、`rex wait`、`rex capture`、`rex send`、`rex events`）与内置 Agent Skill（通过 `rex skill setup` 为 Claude Code、Codex、OpenCode、Pi、Antigravity CLI 安装 skill，并按客户端支持情况配置启动 hook 在会话开始时告知所在会话与终端；Rex 本身也会向终端注入 `REX_BLOCK` 环境变量），使 Coding Agent 可以直接创建面板、执行命令、监听事件，并在同一会话内与非终端 Block 共享结构化工作对象（[Agents 文档][rex-docs-agents]、[Rex 官网][rex-site]）。

## 插件与 Block SDK 机制

Rex 稳定版已面向所有用户开放，但**第三方非终端 Block 插件**目前仍处于预览通道阶段（Server `1.1.0-preview.1` 起引入外部进程 Block 插件 `rex.plugin`，`1.1.0-preview.2` 起引入纯 Lua 自定义 Block 接口 `rex.block_type` / `rex.tui`），完整协议文档与多语言官方 SDK 均尚未公开。[Changelog（Server）][rex-changelog-server]、[X 补充说明][rex-lua-block]

### 注册、运行与扩展点

- **注册与进程隔离**：外部 Block 插件在服务端 `init.lua` 中通过 `rex.plugin` 声明，由 Rex Server 拉起为独立外部进程并通过 **JSON over HTTP** 协议通信（部分数据流使用自定义二进制协议），因此不限定实现语言；`1.1.0-preview.2` 新增的纯 Lua 写法（`rex.block_type` 声明类型、`rex.tui` 绘制界面）同样运行在服务端拉起的独立 Lua 虚拟机进程中，复用同一套 Block 协议。修改纯 Lua 自定义 Block 后，可通过 `rex config reload` 重载插件并保留已有 Block 实例（`rex config check` 可检查实际加载的文件）；外部进程插件则可通过 `rex.plugin.restart` 重启。[Changelog（Server）][rex-changelog-server]、[X 补充说明][rex-lua-block]
- **方法与事件扩展点**：Block 向外提供自定义类型化方法与事件。通过 `rex api list` 可列出服务端方法及各 Block 暴露的方法，通过 `rex block call`（或 `rex api call`、Lua `rex.block.call`）调用；持续运行的 Lua 脚本（`rex do`）可用 `rex.on` 订阅服务端事件、特定 Block 事件（如 `<block_type>.<event>`）或通配 `block_event`。[Server API 文档][rex-docs-api]、[Lua Events 文档][rex-docs-lua-events]、[X 评论回复][rex-reply-call]

### 与 MCP 的关系

- **Block 能力不依赖 MCP**：非终端 Block 暴露的方法与事件直接运行在 Rex Server API 与 Block 协议之上（Mitchell Hashimoto 仅在视频演示中将其能力发现类比为 [[wiki/topics/ai/mcp|MCP]] server 或 skill）。[Server API 文档][rex-docs-api]、[X 演示帖][rex-demo]、视频音轨核听
- **官方 Community MCP 定位不同**：Superlogical 提供的 [Community MCP][rex-docs-community-mcp] 仅用于让 Agent 检索 Rex 文档、Changelog 与 Discord 历史讨论（需 Discord OAuth 认证），并不操作 Rex 会话；文档建议将其命名为 `superlogical` 以免与 Rex Skill 及 CLI 冲突。
- **社区 MCP 桥接**：非官方项目 [rex-mcp-bridge][rex-mcp-bridge] 将本机与 `rex hosts` 中的远端 Rex 终端桥接为 MCP 服务（支持通过 Tailscale Funnel 提供 HTTPS + OAuth 接入），使 claude.ai、Claude Desktop 等外部 MCP 客户端可在可见的 Rex 窗口中执行命令与读取终端内容。

### 安全边界

- **Lua 插件无沙箱**：社区插件管理器 [Amber][rex-amber] 在文档中明确提醒，通过 Rex 配置加载的 Lua 插件模块以 Rex Server 自身权限运行，**没有沙箱隔离**。
- **远端网络管控**：管理员可通过 [Device Policy][rex-docs-device-policy] 的 `allow_remote_access`、`allow_tailscale`、`allow_pairing`、`allow_anonymous` 等策略关闭远端网络接入；Server `1.1.0-preview.1` 亦将内置 Tailscale 与设备配对拆出为独立可执行程序 `rex-net-tailscale` 与 `rex-net-pair`，便于 IT 通过禁用单个程序的方式关闭对应能力。[Changelog（Server）][rex-changelog-server]
- **Block 逐项授权模型**：针对第三方 Block 插件的细粒度权限划分或逐项授权机制，目前**未见公开说明**（官方企业采用路线图也注明完整的内置鉴权与授权系统尚在规划中，[Adopt Rex at Work][rex-docs-adopt]）。

### 社区生态现状

- **索引与分发**：社区已出现插件市场索引 [Rex Plugins（rexpluginmarketplace.com）][rex-marketplace]（收录动作、脚本、快捷键映射与工具集成，部分条目提供 `rexpkg install <id>` 安装方式）以及聚合清单 [awesome-rex][rex-awesome]。
- **代表性社区扩展**：如终端文档/白板阅读与审阅工具 [Leaf][rex-leaf]（在窗格中阅读 PDF/Markdown/Office/网页、查看 diff/PR/Agent 计划并打开白板等）与 [rex-homemade][rex-homemade]（Lua 插件，在 Rex 命令面板中列出、唤醒、休眠或新建 Homemade 虚拟机/沙箱并打开 SSH 标签页）。
- **原生非终端 Block 成品**：上述社区扩展目前主要以 Lua Action、快捷键脚本或外部 TUI/CLI 集成形态存在；受限于 Block 协议文档与多语言 SDK 尚未公开，目前尚未见到公开发布的社区原生非终端 Block 成品。

## 路线图与尚未发布的能力

以下能力在官方公告、帖文或视频中被明确列为后续计划，**尚未在 2026-12-21 的预览演示中交付**：

- **多 UI 范式与原生图形界面**：同一 Block 未来可同时声明终端 UI 与非字符网格的完整原生图形界面（GUI），由客户端或用户随时切换显示形态；作者在视频中提到文件浏览器等内置 Block 计划同时支持两种范式（[X 演示帖][rex-demo]、视频音轨核听）。
- **更多原生交互与多媒体能力**：自定义右键菜单（即使在 TUI 范式下也调用系统原生菜单）、Block 创建多窗口、音视频流，以及 Web 浏览器等更多非终端 Block（[X 演示帖][rex-demo]、视频音轨核听）。
- **图形化入口与公开 SDK 文档**：目前预览版仍需通过 CLI 或 API 创建非终端 Block，官方计划补齐客户端 GUI 启动入口、完整图形外观打磨，以及公开协议文档和多语言 Block SDK（[Changelog][rex-changelog]、[X 补充说明][rex-lua-block]、视频音轨核听）。
- **跨平台客户端覆盖**：Windows 原生客户端处于 Alpha 邀请测试阶段（预计 2027 年初公开发布），Linux 原生客户端与 Android 客户端仍在开发中（[公开上线公告][rex-ga]、[HN 上线 FAQ][rex-hn-faq]）。

## 设计者 Mitchell Hashimoto 对产品的理解

本节记录 Mitchell Hashimoto 及 Superlogical 在官网愿景、个人文章、X 帖文及评论区、Hacker News 与 Mastodon 中阐述的产品定位与判断。**以下内容属于设计者本人的架构观与长期愿景，不等同于当前预览版已验证的既定事实。**

1. **目标是“面向所有工作的多路复用器（The multiplexer for all work）”，终端只是第一站**
   - Superlogical 愿景页认为，现代软件研发与运维同时跨越本地机器、远端主机、沙箱、CI 后台任务、生产系统以及并行工作的 Agent，但现有工具把交互式操作、自动化任务和生产运维割裂在不同系统里。团队提出三步路线：① 做出极好的多路复用器；② 让其中的一切可组合（composable）；③ 让它在生产环境中安全可运维。选择从终端多路复用器切入，是因为终端今天依然连接着开发者、Agent、工具和基础设施，最容易承载已有生态。[Superlogical 愿景页][rex-vision]、[Mitchell 博客《Superlogical》][mitchell-superlogical]
   - Mitchell 在 Hacker News 多次强调：**Rex Server 代码库内部没有任何关于 terminal、PTY 或 VT 字节流的概念**——终端只是跑在平台上的第一个内置应用（Block）。他将 Rex Server 形容为某种泛化的“窗口服务器（window server）”，并预计不到 12 个月就会出现“截图中一个终端都没有”的 Rex 用法。[HN 上线 FAQ][rex-hn-faq]、[HN 评论][rex-hn-noterm]
2. **消除“本地”与“云端”的显式边界**
   - 他在 2026-11-16 的演示帖中表示：“只要任何界面里出现一个‘本地（local）’还是‘云端（cloud）’的选择器，这个产品就已经失败了。”Rex 围绕这一原则构建低延迟多路复用协议、跨机剪贴板、拖放与端口转发，试图让所有已连接主机都表现为 `localhost`。[Mastodon 演示帖][rex-mastodon-local]
3. **与 `tmux` 类比的终点：微小速度差累积成“位置”分化**
   - 在架构上，他认为传统多路复用器（`tmux`/`zellij`/`screen`）的终端与多路复用分层是“架构死胡同”，两层应当合二为一。[X 架构对比帖][rex-tmux-diff]、[Mastodon 回复][rex-mastodon-zellij]
   - 在 2026-12-21 的 [X 演示帖][rex-demo]中，他写道：2026 年人们还在拿 Rex 与终端模拟器或 `tmux` 比较，但只要时间足够长，演进速度与方向（`velocity`）上的微小差异就会累积出巨大的“位置（`position`）”差距——“分化已经开始，先是渐进，随后突变（Gradually, then suddenly）”。
4. **对标桌面操作系统与 Plan 9 / NeWS**
   - 在上述 X 帖评论区，有读者评价 Rex 正在变成“面向 Agent 的分布式操作系统（RexOS）”，Mitchell 回复称：“人们开始看懂了。我第一次为 Superlogical 做路演被问到‘你的竞争对手是谁’时，我回答的是 **Windows、macOS 和 Linux 发行版**。这一直都是我们的计划。”[X 评论回复][rex-reply-os]
   - 当另一位读者评论“大家都在拿它和 `tmux` 比，你其实在从零重建 Plan 9 和 NeWS”时，他回复：“没错，但愿顺利（Correct, with any luck）。”[X 评论回复][rex-reply-plan9]
5. **与 Ghostty 的边界及商业化取向**
   - Ghostty 已于 2025 年捐赠给非营利组织；Superlogical 与其他用户一样以 MIT 许可使用 `libghostty` 并回馈上游，但 Rex 是需要专职团队构建的独立产品，两者交集仅止于终端渲染核心。[Mitchell 博客《Superlogical》][mitchell-superlogical]、[Mastodon 回复][rex-mastodon-ghostty]
   - 他明确承诺 Rex 客户端与自托管服务端永久免费、无需账号且无遥测，商业化不靠售卖客户端或服务端；公开提及的两个潜在方向是面向企业大规模机群的统一访问控制与审计（类传统 PAM），以及按需提供的远端托管主机（例如从 macOS 直接打开一个 Windows 面板跑测试）。[HN 上线 FAQ][rex-hn-faq]

## 使用条件与工程限制

- **非终端 Block 处于早期预览阶段**：需切到 Preview 通道（如 Mac `1.0.2-preview.1` / Server `1.1.0-preview.2`）；官方提示接口与行为尚不稳定、缺少正式文档和 GUI 打磨，且目前需通过 CLI 或 API 创建（[Changelog][rex-changelog]、视频音轨核听）。
- **跨平台客户端尚未完整覆盖**：Windows 客户端仍在 Alpha 测试，Linux 与 Android 客户端尚未公开发布；部分能力存在平台差异，例如使用网络插件地址（如 `foo://studio`）的已保存主机在 2026-12-21 的 iOS 预览版（`1.0.4-preview.2488`）中无法连接（界面提示仅 Rex for Mac 可连接，且 Add Host 不接受此类地址）（[安装文档][rex-docs-install]、[Changelog][rex-changelog]）。
- **服务端保活、升级与程序恢复约束**：Linux 个人服务端若未启用 `loginctl enable-linger`，注销会话会销毁 socket 并终止全部会话；升级共享服务端（Shared Server）会中断正在运行的程序并依赖恢复机制重建；程序自动恢复（OSC 7577）需要程序自身或 hook 上报恢复命令并命中信任规则，且恢复后的程序继承新终端环境，手工导出的临时环境变量不会保留（[远程访问文档][rex-docs-remote]、[升级文档][rex-docs-upgrade]、[会话恢复文档][rex-restore]）。
- **更新检查联网边界**：Rex 本身不采集使用遥测或自有崩溃上报（iOS TestFlight 预览版按 Apple 平台机制提供崩溃与反馈上报），但 Rex for Mac 会定期（常规约每日一次、Snapshot 通道约每小时一次）访问 `blob.superlogical.com` 拉取签名更新清单，且该检查不可关闭（[隐私文档][rex-docs-privacy]）。

## 相关页面

- [[wiki/topics/systems/terminal|Terminal：终端模拟器、PTY 与程序]]
- [[wiki/topics/systems/osc-7501-program-status|OSC 7501：Program Status Protocol]]
- [[wiki/topics/tooling/cmux|cmux]]
- [[wiki/topics/ai/mcp|MCP]]
- [[wiki/topics/ai/personal-agent|Personal Agent 与 Super-agent]]

[rex-site]: https://www.superlogical.com/rex
[rex-vision]: https://www.superlogical.com/vision
[rex-changelog]: https://www.superlogical.com/rex/changelog
[rex-changelog-server]: https://www.superlogical.com/rex/changelog?platform=server
[rex-ga]: https://www.superlogical.com/updates/rex-available-to-everyone
[rex-docs-what]: https://www.superlogical.com/rex/docs/what-is-rex
[rex-docs-cli]: https://www.superlogical.com/rex/docs/automate/cli
[rex-docs-agents]: https://www.superlogical.com/rex/docs/automate/agent-skill
[rex-docs-api]: https://www.superlogical.com/rex/docs/automate/server-api
[rex-docs-lua-events]: https://www.superlogical.com/rex/docs/automate/lua-events
[rex-docs-community-mcp]: https://www.superlogical.com/rex/docs/community/community-mcp
[rex-docs-device-policy]: https://www.superlogical.com/rex/docs/server/device-policy
[rex-docs-adopt]: https://www.superlogical.com/rex/docs/security/adopt-rex-at-work
[rex-docs-install]: https://www.superlogical.com/rex/docs/installation
[rex-docs-remote]: https://www.superlogical.com/rex/docs/linux/remote-access
[rex-docs-upgrade]: https://www.superlogical.com/rex/docs/linux/upgrading
[rex-docs-privacy]: https://www.superlogical.com/rex/docs/security/privacy
[rex-restore]: https://www.superlogical.com/rex/docs/features/session-restore
[rex-demo]: https://x.com/mitchellh/status/2135139540893577598
[rex-lua-block]: https://x.com/mitchellh/status/2135149987374027048
[rex-demo-yt]: https://www.youtube.com/watch?v=0alUVbKHQbw
[rex-reply-os]: https://x.com/mitchellh/status/2135152670814155065
[rex-reply-plan9]: https://x.com/mitchellh/status/2135152914083791339
[rex-reply-call]: https://x.com/mitchellh/status/2135143311023476954
[rex-reply-remote]: https://x.com/mitchellh/status/2135157136531530047
[rex-tmux-diff]: https://x.com/mitchellh/status/2128264539456278960
[rex-hn-faq]: https://news.ycombinator.com/item?id=50750082
[rex-hn-noterm]: https://news.ycombinator.com/item?id=50750196
[rex-mastodon-local]: https://hachyderm.io/@mitchellh/117628595852925836
[rex-mastodon-zellij]: https://hachyderm.io/@mitchellh/117752906757299849
[rex-mastodon-ghostty]: https://hachyderm.io/@mitchellh/117632226869636268
[mitchell-superlogical]: https://mitchellh.com/writing/superlogical
[rex-mcp-bridge]: https://github.com/fatwang2/rex-mcp-bridge
[rex-amber]: https://github.com/rawnly/amber
[rex-marketplace]: https://rexpluginmarketplace.com/
[rex-awesome]: https://github.com/beejmaxx/awesome-rex
[rex-leaf]: https://github.com/DeepanshuMishraa/leaf
[rex-homemade]: https://github.com/usehomemade/rex-homemade
