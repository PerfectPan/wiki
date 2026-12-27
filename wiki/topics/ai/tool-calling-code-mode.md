---
title: Tool Calling 与 Code Mode
description: 总结 gaocegege 博客《Tool Calling 与 Code Mode》，梳理 Programmatic Tool Calling 的问题背景、四条技术路线、Anthropic 与 OpenAI 原生 API 对比、工程取舍及作者判断。
type: topic
category: ai
created: 2026-12-27
updated: 2026-12-27
timestamp: 2026-12-27
tags:
  - tool-calling
  - code-mode
  - agent
  - mcp
  - sandbox
source_refs:
  - https://gaocegege.com/Blog/genai/tool-calling-code-mode
---

# Tool Calling 与 Code Mode

## 摘要

本页总结 gaocegege 于 2026-12-27 发布的文章 [《Tool Calling 与 Code Mode》](https://gaocegege.com/Blog/genai/tool-calling-code-mode)（许可协议 [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)）。文章梳理了 **Programmatic Tool Calling（PTC，程序化工具调用）**——也常被称为 **Code Mode** 或 **CodeAct**——的核心机制：让模型生成一段短代码，在沙箱内完成循环、并发调用与数据过滤，最后只把精简结果返还给模型上下文。

以下数据、基准结果与各实现细节均转述自原文及其引用的公开资料，本仓库未独立复现基准或逐项核查原文引用的第三方来源；事实整理与作者本人的判断分节呈现。

## 文章讨论的问题与演进脉络

### 传统 Function Calling 的两个瓶颈

2023 年 6 月 OpenAI 推出 Function Calling 后，主流 Agent 沿用同一套交互模型：宿主先将全部工具的 JSON Schema 写入提示词，模型每轮返回一次结构化调用，宿主执行后把原始返回值拼入对话历史，再发起下一轮推理。原文指出，接入真实业务和 MCP（Model Context Protocol，模型上下文协议）后会出现两个瓶颈：

- **工具定义占用大量上下文**：接入三五个常规 MCP Server 后，几十上百个工具的 JSON Schema 常消耗数万 token。文中引述 Cloudflare 测算：把自家 2,594 个 API 端点直接展开成标准 MCP 工具，在发送第一条用户消息前就会用掉 117 万 token（接近 200K 上下文窗口的六倍）；改由模型写 TypeScript 代码按需查询并执行，只需 2 个工具、1,069 个 token。
- **中间数据全部进入上下文，轮次多且延迟高**：以查询 20 个部门报销记录并找出超预算条目为例，传统方式要么串行往返 20 轮，要么并行调用 20 次后把数千行原始 JSON 全部塞回上下文再由模型筛选。PTC 则让模型写一段循环代码在沙箱内一次查完并过滤，仅把命中的记录返回上下文。

### 从 PAL 到原生 API 的演进事实

原文按时间线梳理了代码调用外部能力的发展过程：

1. **2022 年底–2023 年 3 月（专用推理与视觉流水线）**：CMU 提出 [PAL（Program-aided Language Models，程序辅助语言模型）](https://arxiv.org/abs/2211.10435)，同期有 PoT（Program of Thoughts，程序思维），用 Python 代码和解释器处理数学与符号推理；2023 年 3 月的 ViperGPT 将这一方式扩展到视觉子模型编排。
2. **2024 年 2 月（通用 Agent 动作空间）**：UIUC 提出 [CodeAct](https://arxiv.org/abs/2402.01030)（后发表于 ICML 2024），对比文本、JSON 和可执行 Python 代码三种动作空间；文中引述其结果称代码动作的任务成功率比 JSON 工具调用高出最多 20%，所需交互轮数明显减少，后来成为 OpenDevin（现 OpenHands）的默认架构。
3. **2024 年 11 月（MCP 与开源框架跟进）**：Anthropic 发布 MCP 统一外部工具接入，工具 Schema 与中间结果开销随之凸显；同期 Hugging Face 开源 [smolagents](https://github.com/huggingface/smolagents)，以 `CodeAgent` 为核心形态验证代码调用减少交互步数。
4. **2025 年 9 月–2026 年 2 月（Cloudflare 与 Anthropic 工程化）**：
   - 2025 年 9 月，Cloudflare 的 Kenton Varda 与 Sunil Pai 发表 [《Code Mode: the better way to use MCP》](https://blog.cloudflare.com/code-mode/)，指出模型在预训练阶段读过大量 TypeScript 代码而较少见过合成的工具调用格式，提出将 MCP 工具转为 TypeScript API 并交由 V8 沙箱执行。
   - 2025 年 11 月初，Anthropic 工程团队发表 [《Code execution with MCP》](https://www.anthropic.com/engineering/code-execution-with-mcp)，按目录树将 MCP 工具暴露为代码模块；文中引述其 Google Drive 会议纪要同步到 Salesforce 的演示将 token 消耗从 150,000 降至 2,000（降幅 98.7%）。
   - 2025 年 11 月下旬，Anthropic 上线原生 [Programmatic Tool Calling](https://www.anthropic.com/engineering/advanced-tool-use) 公测（`advanced-tool-use-2025-11-20`），并于 2026 年 2 月 17 日随 `code_execution_20260120` 正式 GA（Generally Available，全面可用）；文中引述复杂研究类任务平均 token 从 43,588 降至 27,297（减少 37%）。
5. **2026 年上半年（轻量运行时与厂商 API 补齐）**：2 月 Pydantic 开源 Rust 实现的极简 Python 解释器 [Monty](https://github.com/pydantic/monty)；3 月 Cloudflare 发布基于 V8 Isolate 的 [Dynamic Workers](https://blog.cloudflare.com/dynamic-workers/)，把 2,500 多个 API 压缩为 `search` 和 `execute` 两个工具（静态定义约 1,000 token）；OpenAI 在 Responses API 和 Agents API 中加入基于无状态 V8 运行时的原生 `programmatic_tool_calling`。

## 四条技术路线对比

原文将现有框架、插件、MCP 桥接工具和厂商 API 归为四条路线，差异集中在语言选择、隔离运行时与外部工具桥接方式：

| 路线 | 代表项目 / 实现 | 执行环境与工具桥接 | 文中提及的开销 / 性能数据 | 优势与主要限制 |
| --- | --- | --- | --- | --- |
| Bash 与 CLI（命令行工具） | `mcporter`（OpenClaw 生态）、`mcp2cli`、Claude Code、`pi`、Vercel `just-bash` | 动态把 MCP 转 CLI 按需跑 `--list`/`--help` 并配合 `jq`/`grep`/`awk` 管道裁剪；或原生 Bash 配临时脚本；服务端可用 `just-bash`（纯 TypeScript 模拟 Bash 与内存/SQLite 虚拟文件系统） | 动态 MCP 转 CLI 称可省去 96% 以上静态 Schema 开销 | 零学习门槛、复用 CLI 生态成本最低；但文本流缺少强类型约束，复杂并发与错误重试不如高级语言清晰，落到宿主机 Shell 时进程和网络隔离负担转嫁给沙箱层 |
| V8 Isolate 与 Code Mode | `@cloudflare/codemode`、Cloudflare Dynamic Workers、UTCP（`universal-tool-calling-protocol/code-mode`，通用工具调用协议）、OpenAI [Codex](https://github.com/openai/codex) | 将 MCP JSON Schema 转为带注释 TypeScript 定义或只暴露 `search`/`execute`（Codex 在 `CodeModeOnly` 下只暴露 `exec`/`wait`），脚本仅能经宿主注入的 RPC（远程过程调用）Binding 或回调访问外部工具，默认切断外网、磁盘与环境变量 | Cloudflare Dynamic Workers 官方演示加载加执行约 5 ms；2,500+ API 静态定义约 1,000 token | 启动快、隔离边界清晰；但只适合工具编排与轻量数据处理，需要 `pandas`、`numpy` 或本地 C 扩展时仍需回到 Linux 容器或宿主机命令 |
| In-process Python Sandbox | CodeAct、`smolagents`（已集成 `MontyExecutor`）、Pydantic [Monty](https://pydantic.dev/docs/monty/) | Monty 用 Rust 从零实现极简 Python 子集沙箱，作为依赖包在进程内运行；无文件系统、环境变量和网络，外部能力由宿主显式传入；堆栈可控，状态可序列化为几 KB 快照便于挂起恢复 | 进程池取新沙箱不到 1 ms（文中引述官方基准约 0.8 ms，含完整 agent 执行约 1.2 ms；对照本地 Docker 近 200 ms、远程 E2B/Modal 超 1 s）；Pydantic 2026-10 [基准](https://pydantic.dev/articles/why-code-mode-is-the-future)称 AIOps（智能运维）长任务成本降 26%–32% | 进程内启动极快、适配 Python 生态且支持轻量挂起快照；但属于受限 Python 子集，不能直接安装第三方 C 扩展包 |
| 模型厂商原生 API | Anthropic Messages API（`code_execution_20260120`）、OpenAI Responses API / Agents API（`programmatic_tool_calling`） | 厂商托管执行环境；采用五步流程（声明代码执行与允许代码调用的业务工具 → 模型脚本在托管环境运行 → 调自定义工具时挂起并返回 `caller` → 业务后端在内网执行并回传 `tool_result`，凭据不离开业务侧 → 注入结果继续运行，仅最终输出进入上下文） | Anthropic 复杂研究类任务平均 token 从 43,588 降至 27,297（减少 37%）；原文未给 OpenAI 对应数据 | 免去应用自建沙箱与执行循环、凭据留在业务内网；具体能力、状态保留与合规边界受限于各厂商实现 |

### Codex 的本地 V8 Code Mode 实现细节

原文结合 `codex-rs` 源码拆解了 OpenAI Codex 在客户端的 V8 路线实现：

- **可配置模式**：支持按模型配置在 `Direct`、`CodeMode` 和 `CodeModeOnly` 之间切换；开启 `CodeModeOnly` 后，模型顶层仅看到 `exec` 和 `wait` 两个工具，命令执行与 MCP 工具收进 JS 环境的全局 `tools` 对象。
- **独立常驻进程隔离**：不直接在主进程运行 Node，而是以 Rust 嵌入 V8（`rusty_v8`）拆出独立常驻进程 `codex-code-mode-host`，通过 gRPC 或 stdio 与主进程通信。每次 `exec` 新建一个 V8 Isolate，没有 Node、磁盘与外网，源码中还移除了 `console` 和 `WebAssembly`，脚本只能回调主进程执行 `tools` 方法。
- **按需检索与跨轮挂起**：常用工具 Schema 转为 TypeScript 声明写入 `exec` 描述，延迟加载工具放入全局数组 `ALL_TOOLS` 供脚本按名检索；脚本通过 `text()`、`image()` 输出结果，用 `store()` 与 `load()` 在同一会话的多次 `exec` 间共享数据；执行超过 `yield_time_ms` 时先返回已有输出和 `cell_id`，后续用 `wait` 等待或终止。

## Anthropic 与 OpenAI 原生 API 对比

原文对比了两家模型厂商原生 PTC 接口的实现形态与官方限制：

| 维度 | Anthropic | OpenAI |
| --- | --- | --- |
| 底层运行时 | 托管 Python 容器（异步 Python，可用 `asyncio.gather` 并发调用） | 无状态 V8 JavaScript 运行时（标准 JS、顶层 `await`，可用 `Promise.all` 并发调用），与 Codex 本地 `code-mode-host` 接口思路一致 |
| 请求配置方式 | 启用 `code_execution_20260120`，在工具定义中设置 `allowed_callers: ["code_execution_20260120"]` | 在 `tools` 中添加 `{ "type": "programmatic_tool_calling" }`，在函数定义中设置 `allowed_callers: ["programmatic"]` |
| 状态与环境能力 | 容器跨轮次保留 REPL（交互式解释器）状态和临时文件，便于顺手做复杂数据处理 | 每次执行启动新 V8 实例，无 Node.js API、本地磁盘、`console` 与外网，通过内置 `text(...)` 或 `image(...)` 输出精简结果；完整文件系统与 Shell 拆到独立 Hosted Shell 容器工具（`container_auto`） |
| 权限与合规边界（文中引述官方限制） | ① `allowed_callers` 仅是对模型的引导，并非硬性 API 权限拦截，业务后端仍须处理模型直接调用的情况；② 服务端保留容器与中间状态，不兼容 ZDR（Zero Data Retention，零数据保留）和 HIPAA（美国医疗数据隐私法规）合规场景 | 无持久化残留，原生支持 ZDR |

## 工程取舍与限制

原文总结了落地 PTC 时的三类实际代价与风险：

1. **小任务反而更贵更慢**：仅查一次天气或读单条记录时，先写代码、启动沙箱再回传结果反而增加开销。文中引述 Pydantic 在 8 个模型、1,200 次运行中的测试：当处理对象为 5 条（`N=5`）时，开启代码模式在日历、聊天和看板任务上的成本反而上升 21%–38%，耗时增加 15%–31%；当任务规模达到几十条以上，或需要并发查多接口、过滤大段返回数据时，才开始省钱省时间。
2. **写代码前看不到返回值**：直接调用工具时模型先看到原始 JSON 再决定处理逻辑；PTC 要求模型在见到返回值前就写出解析代码。如果工具的 `description` 没有写清返回字段名、嵌套格式和大致体量，脚本容易因字段取错或类型不符报错，进而触发重跑。
3. **排查和写操作回滚更复杂**：传统模式下每次调用的入参、出参和推理过程都在对话历史中；进入沙箱后，排障必须把脚本源码、每次挂起注入的原始工具数据和标准错误输出一起落盘。此外，只读循环基本无风险，但若循环包含发邮件、改数据库或扣款等写操作，中途抛异常（如执行到第 13 次失败）会让线上状态停在半截。原文指出，工程实践中构建 harness 时一般只把只读查询和幂等接口放给代码模式，带副作用的高风险写操作仍走单次调用加确认。

## 作者的判断与结论

以下为原文作者 gaocegege 在《结》一节给出的个人判断（不代表本仓库额外结论）：

- **不必把所有工具都切到代码模式**：作者认为很多请求原本就只需查询一次接口或读取一条记录，配合 tool search 按需定位工具后直接调用即可，既避免把几百个工具定义提前放进提示词，也不用多绕一圈启沙箱写脚本；真正遇到需要翻几十页、并发调用大量接口，或从大段原始数据中筛选少量记录时，再让模型写代码进沙箱执行才划算。
- **不必在 harness 里手写路由规则替模型决策**：作者判断，单次请求该直接调用还是写代码，完全可以交由模型通过后训练自行选择。文中以 Anthropic、OpenAI 原生 API 均允许同一工具同时支持直接调用与代码调用，以及 Codex 保留共存模式作为这一方向的佐证。

## 相关页面

- [[wiki/topics/ai/openai-programmatic-tool-calling|OpenAI Programmatic Tool Calling]]：OpenAI Responses API 原生 PTC 的配置、恢复机制、安全边界与评估实践
- [[wiki/syntheses/ai/sandboxed-agent-workflows|动态工作流：用沙箱脚本编排多 Agent]]：结合 Claude PTC 与沙箱脚本编排多 Agent 的调用代理与隔离设计
- [[wiki/syntheses/ai/agent-harness-runtime-architecture|Agent Harness 运行时架构与演进]]：上下文容量限制、代码沙箱编排与流式执行的架构演进
- [[wiki/topics/ai/framer-harness-2|Framer Harness 2]]：将模型生成代码按语句切分并边写边跑的流式执行模式
- [[wiki/topics/ai/mcp|MCP]]：Model Context Protocol 的协议演进、Tool Search 与扩展能力
- [[wiki/topics/ai/responses-api|Responses API]]：OpenAI Responses API 的协议与工具调用机制
- [[wiki/topics/ai/anthropic-messages-api|Anthropic Messages API]]：Anthropic Messages API 的协议机制与限制
