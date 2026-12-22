---
title: Personal Agent 与 Super-agent
description: 脱离单次手动会话、在后台跨渠道响应事件并代表用户或团队并发执行任务的常驻型自主 Agent：核心特征、端到端数据流、内部运行时与外部协议版图，以及工程限制。另附产品视角下以人为中心的定义、输入侧能力维度、人与 Agent 共用操作台案例（Rex）和成立条件。
type: topic
category: ai
created: 2026-11-16
updated: 2026-12-23
timestamp: 2026-12-23
tags:
  - agent
  - personal-agent
  - super-agent
  - always-on
  - harness
source_refs:
  - raw/sources/building-always-on-agents.md
  - https://claude.com/resources/articles/building-always-on-agents
  - raw/sources/deepseek-superagent.md
  - https://x.com/DeepSeekHarness/status/2116857257245987236
  - https://github.com/deepseek-ai/dsh-superagent-prototype
  - raw/sources/personal-agent-protocol.md
  - https://personalagentprotocol.org
  - raw/sources/qi-junyuan-today-ai-interview.md
  - https://www.bilibili.com/video/BV1UjCEzxETh/
  - raw/sources/yusen-super-input.md
  - https://x.com/yusen/status/2134858025735500233
  - https://x.com/mitchellh/status/2135139540893577598
  - https://www.superlogical.com/rex
  - https://www.superlogical.com/rex/changelog
---

# Personal Agent 与 Super-agent

## 摘要

**Personal Agent（个人智能体）** 与 **Super-agent（超级智能体）** 指脱离单次手动会话（Session）、在后台长期存续并跨渠道响应外部事件的常驻型（Always-on）自主 Agent 系统。两者底层共享同一套基础模型与工具调用循环（[[wiki/topics/ai/agent|Agent Loop]]），区别在于外围架构接管了唤醒调度、跨运行状态管理、多任务并发路由以及对外服务协议：当系统面向个人跨设备处理邮件、日程、即时通讯与外部商业服务时，通常称为 **Personal Agent**；当系统作为连续实体同时横跨 IM 群聊、代码仓库与 CI 推进多项复杂任务时，DeepSeek Harness 将这一形态及其系统架构统称为 **Super-agent**。[Anthropic 指南][always-on]、[DeepSeek Super-agent §1][dsh-article]

## 为什么需要脱离单会话模型

在传统的单会话 Agent（如命令行或 IDE 内的单窗口 [[wiki/topics/ai/code-agent|Code Agent]]）中，一个 Session 同时承担两项职责：**管理模型的上下文窗口**，以及充当**人类管理项目的最小工作单元**。当模型单次执行能力提升后，继续以手动单 Session 为中心会遇到三个工程瓶颈：[DeepSeek Super-agent §1–§2][dsh-article]

1. **人的注意力成为多任务并发上限**：经验上一个人同时只能手动切换和跟踪 3 到 5 个活跃 Session，跨窗口同步背景信息的负担随并发数线性增加。
2. **单步同步循环阻塞交互**：即便给单 Session Agent 接上外部消息通道或 [[wiki/topics/ai/mcp|MCP]]，只要底层仍是单会话同步 ReAct 循环，长耗时命令就会阻塞后续消息响应，不同任务的中间推理也会交错污染同一个上下文窗口。
3. **设备生命周期与外部服务边界受限**：绑定单台开发机的 Agent 在机器休眠或断网时即停摆；而在访问外部商业公司（电商、航司、SaaS）时，要么被反爬机制拦截，要么需要交出用户主密码伪装成真人在网页上点击。[DeepSeek Super-agent §1][dsh-article]、[Poppy Introduction][poppy-intro]

| 维度 | 单会话交互式 Agent | 常驻型 Personal Agent / Super-agent |
| --- | --- | --- |
| **驱动方式** | 人类在终端或聊天框逐轮输入 Prompt | 环境事件（Webhook、群聊、邮件、PR/CI）与定时器（跟进截止时间、周期计划）共同触发 |
| **基本工作单元** | 单个手动管理的 Session | 后台按事件唤醒的短运行周期（Run），或由全局路由层派发的隔离工单（Ticket / Worker Session） |
| **物理运行态** | 对话期间进程常驻，关闭终端或睡眠即停止 | 绝大部分时间处于休眠态，事件到达时由计算容器唤醒执行、落盘状态后再次休眠 |
| **人机交互时机** | 全程流式展示每一步推理与工具输出 | 后台静默执行；仅在需要澄清/授权、遇到阻塞或产出可交付结果时按渠道规范通知人 |
| **外部服务接入** | 本地环境变量凭据或面向工具的 [[wiki/topics/ai/mcp\|MCP]] | 外部代理注入凭据、延后工具调用审批，以及面向外部企业的 [[wiki/topics/ai/personal-agent-protocol\|Personal Agent Protocol（Poppy）]] |

## 四个核心特征

DeepSeek Harness 将常驻型 Super-agent / Personal Agent 的目标体验归纳为四个特征，这四个特征无法由单个 ReAct 循环提供，必须由外围系统架构协同实现：[DeepSeek Super-agent §1][dsh-article]

- **Continuous（跨渠道连续）**：用户直接在日常工作环境（IM 群聊、邮件、GitHub Issue/PR 评论）中与它交互，始终面对同一个 Agent 实体，无需关心“会话 X 是否知道会话 Y 里的改动”。
- **Productive（高并发产出）**：前一条指令或长耗时命令尚未跑完时即可接收新指令，后台隔离多个上下文并行推进复杂任务。
- **Proactive（事件驱动主动响应）**：监听环境事件流与定时触发器，识别值得处理的事项并在后台主动推进（如静默复现问题或预拟日程回复），其余时间保持安静。
- **Persistent（持续在线与异常自愈）**：计算与状态、执行环境解耦，不随单台终端设备休眠而中断，并在长程运行中通过持久队列与外部巡检恢复故障。

## 产品视角：以人为中心的 Personal Agent

上面按系统形态定义 Personal Agent，重点是脱离单次会话、跨渠道长期运行。做产品的人给出的用法更窄：系统足够了解一个人，并主动替这个人把生活和工作里的事办成。Today AI 创始人齐俊元在 2026 年 10 月的访谈里把它叫作“个性化的 AI”，“它服务每一个人的方式都是截然不同的，都是由那个人本身出发的”。他的做法是让 Agent 调用手机、电脑、手表等操作系统的能力，先得到对一个人的了解，再主动识别这个人最急需帮助、最麻烦的事情（齐俊元访谈 01:35）。

这类产品和任务型 Agent 的分界在于以谁为中心：

| | 以人为中心的 Personal Agent | 以任务为中心的 Agent（如 Manus、编程类 Agent） |
| --- | --- | --- |
| 优化目标 | 适应每一个人，跨场景、长期使用 | 把一件任务完成好 |
| 使用形态 | “我不管了，全交给你，中间你别来找我” | 人参与过程，对交付结果负责 |
| 上下文 | 关于同一个人的连续信息 | 多任务，各任务的上下文互相隔离 |
| 对时间的敏感度 | 高，事情有先后和截止时间 | 低 |

齐俊元用一个提问区分两者：“你想解决的是一群人把 AI 用得很深入的问题，还是更多人可以把 AI 用得无处不在的问题。”（齐俊元访谈 03:24）表中后两行是他对任务型 Agent 的描述：多任务、上下文天然隔离、对时间节奏不敏感（03:24、03:46）。

这类产品到这一代模型才做得出来，需要两个条件同时成立：模型能深度了解一个人，并且能在执行任务时用上这份了解。了解不只来自用户说过的内容，还来自 Agent 替用户在系统里做连接和执行的过程。齐俊元对现状的描述是“勉强在一些人身上是个能用的产品”，很多用户留存很高，同时出错的概率仍然很多（齐俊元访谈 03:15–03:17）。

从输入能力的构成看，戴雨森（`@yusen`）在 2026 年 12 月的[《Super Input：下一代 AI 超级应用的机会》][yusen-super-input]中进一步把“了解用户”拆成两层，用来区分常规的事件触发助理和更完整的 Personal Agent：

- **第三人称外在观察（持续实时智能注意力，Persistent Real-Time Intelligent Attention）**：不只接入邮件、日程、代码库等离散上下文，还借助全双工实时视频理解等多模态能力持续在场观察外部变化，补齐过去大模型“高智能但低持续注意力”的短板。
- **第一人称内在理解（心智理论，Theory of Mind）**：不只记录外部发生了什么客观事件，还基于持续上下文推断用户的目标、预期、担忧、验证中的判断以及想做却未做的事。缺少这一层时，纯事件驱动的 Personal Agent 容易停留在“带智能的 IFTTT”，漏掉长程多因素变化和“本该发生却没发生”的信号。

在这个视角下，理想的 Personal Agent 往往呈现 **Super Input，Minimal Output（大输入、小输出）** 形态：每天持续消化海量外部与个人信号，但只在关键时刻给出一次准确提示或帮用户做出关键决定，而不是以对话轮数或生成长度刷存在感（[戴雨森《Super Input》][yusen-super-input]）。

本页后文讲的唤醒、路由、记忆和权限是这类产品的工程基础。产品层面的具体做法见 [[wiki/syntheses/product/personal-agent-product-design|Personal Agent 产品设计的判断与做法]]，机会和创业路线见 [[wiki/syntheses/product/personal-agent-opportunities-and-startup|Personal Agent 的机会与创业路线]]。

## 工作台视角：人与 Agent 共用的操作台（Rex 非终端 Block）

上面《Super Input》从“输入覆盖与第一人称理解”切入，在终端与 Agent 交界处还存在另一条产品探索：把工作环境直接做成**人与 Agent 共用的跨机器操作台**。Superlogical 的 [Rex][rex-site] 将会话运行在本地或远端 Rex Server 上，让多机操作像在本机一样无缝切换；2026-12-21，Mitchell Hashimoto 发布约 10 分钟演示视频（无官方字幕，视频演示细节据本地转写整理；帖子正文与版本说明见 [X 演示帖][rex-demo] 与 [Changelog][rex-changelog]，对应预览版 Mac `1.0.2-preview.1` / Server `1.1.0-preview.2`），展示了首批用 Block SDK 在运行时注册的**非终端 block**：

- **等宽 TUI 外观，但无 PTY / shell**：演示了文件系统浏览器与通用文件查看器 block（`com.superlogical.viewer.file`）。画面仍是等宽字符网格，但底层不经过 [[wiki/topics/systems/terminal|PTY]]、shell 或子进程，因此翻阅 15 万行 CSV 时翻页流畅。帖子说明同一 block 未来可声明多种 UI 形态，除 TUI 外还将支持原生图形界面。
- **类桌面应用的块管理与可替换打开程序**：block 可像桌面应用一样自由挪动、拆分布局，并声明自己能打开的文件类型；实际交由哪个 block 打开由服务端配置（如 `open.handlers`）决定，用户可替换为第三方实现。
- **系统原生拖放与跨机器传文件**：接入操作系统原生窗口交互，可把文件从 Finder 或某台机器的文件浏览器直接拖到另一台机器的终端或 block 中，跨主机传输（拖入终端时自动填入路径）。
- **向 Agent 暴露结构化方法与事件**：block 对外暴露自定义方法与事件（例如读取当前 `selected file`），Agent 可自行发现并调用，工作方式类似 [[wiki/topics/ai/mcp|MCP]] server。人和 Agent 由此共享同一组可操作对象，而不必靠 Agent 抓取终端屏幕文本来猜测人正在看什么。

帖子文字还提到几项**尚未在本次视频中演示**的后续能力：自定义右键菜单（即使在 TUI 形态下也调用系统原生菜单）、多窗口以及音视频流（[X 演示帖][rex-demo]）。

在产品定位上，Mitchell Hashimoto 在[演示帖][rex-demo]中写道，2026 年人们还在拿 Rex 和终端模拟器或 `tmux` 类比，但拉长时间后，演进速度与方向（`velocity`）上的微小差别会演变为巨大的「位置（`position`）」差；据上述本地转写，他在视频中也提到当下人们常拿它和终端/`tmux` 比速度、未来拉开的差别在「位置」，并在路演被问及竞争对手时回答了 Windows / macOS / Linux。需要区分的是，关于长期「位置」分化以及对标操作系统的说法均属于作者本人的判断与愿景，而非既定结论；当前非终端 block 仍处于早期预览阶段，图形 UI 与第三方生态尚未成型。与前文《Super Input》强调持续采集跨场景上下文不同，这条路线试图先把人和 Agent 共同工作的操作面与结构化接口统一起来（关于输入侧与产品设计的讨论见 [[wiki/syntheses/product/personal-agent-product-design|Personal Agent 产品设计的判断与做法]]）。

## 核心数据流与系统全貌

下图展示常驻型 Agent 围绕一次运行（Run）形成的五个核心外围组件闭环：外部事件或到期定时器进入持久收件箱（`Event Inbox`）唤醒 Worker，在会话中读写跨运行持久记忆（`Memory`）、经凭据代理与延后审批（`Permissions`）调用外部工具或协议，最终通过发件箱（`Outbox`）控频投递给用户，或设下新的定时器（`Timers`）等待下次唤醒：[Anthropic 指南][always-on]

![常驻型 Agent 的五个核心组件：Event Inbox 唤醒 Worker Run，读写跨运行 Memory、经 Permissions 代理与延后审批执行操作，由 Outbox 控频投递，并通过 Timers 轮询再次唤醒](../../../raw/assets/always-on-agent-five-primitives.png)

当并发任务规模扩大并横跨多个交互渠道（如 IM 群聊、GitHub PR 与外部商业服务）时，上述单实例闭环进一步扩展为五层端到端链路：[DeepSeek Super-agent §2–§5][dsh-article]、[Poppy Spec §1][poppy-spec]

1. **触发与定时唤醒**：IM 消息、邮件、GitHub Webhook 与独立轮询的定时器（`follow-up` 截止时间 / `schedule` 周期任务）统一写入持久化收件箱。
2. **两级降噪过滤**：先由确定性代码（Fast Path / Gate）核对发送者白名单与接收范围筛除噪音，再将候选事件交由模型语义策略（Slow Path / Assessment）研判。
3. **两层路由与记忆召回**：长生命周期的 **Router 主会话**负责全渠道人机交互、Prefill 自动批处理与全局协调，通过引用图（Chain of Recall）按需多跳召回历史；具体任务派发给上下文隔离的 **Worker 会话**并发执行，已订阅同一话题（`Thread`）的后续事件直接由代码直通 Worker（详见 [[wiki/syntheses/ai/always-on-and-super-agent-architecture|常驻型 Agent 的系统架构]]）。
4. **权限隔离、执行环境与外部协议**：凭据由外部代理注入或经延后工具调用（Deferred Tool Calls）挂起等待人工批准；代码执行下发至按需云端沙箱或用户个人设备上的轻量守护进程（BYOM Daemon）；跨出个人环境访问外部商业公司时，通过 [[wiki/topics/ai/personal-agent-protocol|Personal Agent Protocol（Poppy）]] 或 [[wiki/topics/ai/mcp|MCP]] 交互。
5. **发件箱控频投递与外部巡检**：结果经持久发件箱（Outbox + Dispatcher）按渠道规范（IM 简短结论、GitHub/邮件结构化长文）送达用户；主系统之外由独立的 **Watchdog 会话**定时巡检死循环、目标偏离与基础设施故障。

## 主题版图与页面导航

围绕 Personal Agent 与 Super-agent，本知识库按**内部系统架构**、**外部交互协议**和**底层持久与工作区组件**三层组织相关页面：

### 1. 内部系统架构（如何唤醒、路由、记忆与自愈）

- [[wiki/syntheses/ai/always-on-and-super-agent-architecture|常驻型 Agent（Always-on / Super-agent）的系统架构]]：对比整合 Anthropic《Building always-on agents》的五个基础组件（Event Inbox、Timers、Memory、Permissions、Outbox）与 DeepSeek《Exploring Super-agent Design》及 `dsh-superagent-prototype` 的五大模块（Router-Worker 两层架构、二级过滤与 Thread 订阅直通、Inline & Spill + Chain of Recall、全双工异步调用、计算/状态/BYOM 环境解耦与独立 Watchdog）。
- [[wiki/syntheses/ai/agent-loop-control-boundaries|Agent 循环工作流的控制边界]]：从 Turn-based、Goal-based、Time-based 到 Proactive loop 的控制权移交，以及“最大化 Agent 产出、最小化人的注意力投入”的双重优化目标。

### 2. 外部服务与商业交互协议（如何代表用户对外办事）

- [[wiki/topics/ai/personal-agent-protocol|Personal Agent Protocol（Poppy）]]：个人 Agent 代表用户与外部企业（Company）交互的开放协议（v1.0），定义 `/.well-known/poppy.json` 发现、按企业隔离的伪匿名 `Poppy-Session` JWT、标准 OAuth Direct/Device Sign-In、跨 OpenAPI / MCP / 网页 Browser Join / 企业客服 Agent 对话的统一会话，以及 `operations` 精确条款审批与幂等扩展。
- [[wiki/topics/ai/mcp|MCP]] 与 [[wiki/topics/ai/mcp-authorization|MCP 授权流程]]：连接宿主与外部工具/数据源的标准协议及其基于 RFC 9728 / RFC 8414 的运行时 OAuth 授权流程。
- [[wiki/topics/ai/agent-client-protocol|Agent Client Protocol]]：编辑器/客户端与 Coding Agent 之间的会话、流式更新与权限确认协议（特别是 v2 Draft 面向后台长任务与多观察者拆解 `session/prompt` 生命周期的设计）。

### 3. 底层持久运行时、工作区与记忆组件

- **可恢复执行与 Harness 演进**：[[wiki/syntheses/ai/agent-harness-runtime-architecture|Agent Harness 运行时架构与演进]]、[[wiki/topics/ai/pi-durable|Pi Durable]]、[[wiki/topics/ai/agentscope-durable|AgentScope Durable]]、[[wiki/topics/ai/tetral|Tetral]]。
- **持久工作区与多端接入**：[[wiki/topics/ai/rivet-agentos|Rivet agentOS：执行环境与持久会话]]、[[wiki/topics/ai/cloudflare-computer|Cloudflare Computer]]、[[wiki/topics/ai/botmux|Botmux：在飞书中使用本地 Coding CLI]]、[[wiki/syntheses/architecture/machine-identity-and-agent-provisioning|机器身份与 Agent 节点自举授权范式]]。
- **跨会话记忆与本地证据索引**：[[wiki/topics/ai/agent-memory|Agent Memory]]、[[wiki/syntheses/ai/agent-memory-implementation|如何实现 Agent Memory]]、[[wiki/topics/ai/obelisk|Obelisk]]、[[wiki/comparisons/ai/agent-memory-approaches|Agent 记忆方案对比：gbrain、memU、agentmemory 与 Letta]]。

## 工程限制与风险边界

1. **不可信事件流放大提示词注入（Prompt Injection）风险**：常驻型 Agent 直接监听公开群聊、外部邮件、GitHub 评论及第三方企业返回的数据。若缺乏确定性发送者准入检查（如 `dsh-superagent` 的 `Gate` 与 `Mandate` 范围校验）或跨企业数据隔离（如 Poppy §10.1 禁止因企业 A 的返回内容去操作企业 B），攻击者可通过外部事件诱导 Agent 执行未授权操作。[DeepSeek Super-agent §8.4][dsh-article]、[dsh-superagent Authorization][dsh-auth]、[Poppy Spec §10.1][poppy-spec]
2. **云端控制面与本地设备（BYOM）的信任耦合**：将云端常驻 Agent Loop 通过轻量守护进程连接到个人电脑或开发机（BYOM）时，若云端会话被外部输入注入或服务端遭入侵，攻击面会延伸到存有未提交代码、内网权限和私人数据的全部挂载终端。[DeepSeek Super-agent §8.4][dsh-article]
3. **凭据一旦进入模型上下文即可能外泄**：无论是内部研发环境还是外部商业操作，模型都可能被诱导在回复中复述上下文里的字符串。因此访问令牌、密码、私钥与一次性验证码必须通过外部代理注入（Credential Proxy）或在模型不可读的宿主代码中处理，确保 Agent“能使用凭据但看不见凭据”。[Anthropic 指南][always-on]、[DeepSeek Super-agent §8.4][dsh-article]、[Poppy Spec §10.2][poppy-spec]
4. **跨月度运行的长期记忆衰减与噪音控制**：引用图按需召回（Chain of Recall）和文件索引适合近期任务续接；当系统连续运行数月后，过期事实清理与全局记忆分片仍是主要瓶颈。同时，主动触发规则若未经“仅记录不行动（observe）”阶段验证就全量开启，极易产生大量无效通知消耗人类注意力。[Anthropic 指南][always-on]、[DeepSeek Super-agent §8.1][dsh-article]、[dsh-superagent Philosophy][dsh-phil]

## 相关页面

- [[wiki/syntheses/ai/always-on-and-super-agent-architecture|常驻型 Agent（Always-on / Super-agent）的系统架构]]
- [[wiki/topics/ai/personal-agent-protocol|Personal Agent Protocol（Poppy）]]
- [[wiki/topics/ai/agent|Agent]]
- [[wiki/topics/ai/agent-harness|Agent Harness]]
- [[wiki/syntheses/ai/agent-loop-control-boundaries|Agent 循环工作流的控制边界]]
- [[wiki/syntheses/ai/agent-harness-runtime-architecture|Agent Harness 运行时架构与演进]]
- [[wiki/topics/ai/botmux|Botmux：在飞书中使用本地 Coding CLI]]
- [[wiki/topics/systems/terminal|Terminal：终端模拟器、PTY 与程序]]
- [[wiki/syntheses/product/personal-agent-product-design|Personal Agent 产品设计的判断与做法]]
- [[wiki/syntheses/product/personal-agent-opportunities-and-startup|Personal Agent 的机会与创业路线]]

[always-on]: https://claude.com/resources/articles/building-always-on-agents
[dsh-article]: https://x.com/DeepSeekHarness/status/2116857257245987236
[dsh-phil]: https://github.com/deepseek-ai/dsh-superagent-prototype/blob/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/docs/000-philosophy.md
[dsh-auth]: https://github.com/deepseek-ai/dsh-superagent-prototype/blob/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/docs/002-authorization.md
[poppy-intro]: https://personalagentprotocol.org/docs/introduction.md
[poppy-spec]: https://personalagentprotocol.org/docs/1.0/spec.md
[yusen-super-input]: https://x.com/yusen/status/2134858025735500233
[rex-demo]: https://x.com/mitchellh/status/2135139540893577598
[rex-site]: https://www.superlogical.com/rex
[rex-changelog]: https://www.superlogical.com/rex/changelog
