---
title: 何时用 Code Mode
description: 按任务形状决定直接工具调用、Code Mode 脚本还是单独审批的选型页；对比 Anthropic、OpenAI、Gemini、Cloudflare、Codex、Claude Code 与 VS Code Copilot 的执行方、数据回传、权限、恢复和成本。
type: comparison
category: ai
created: 2026-12-31
updated: 2026-12-31
timestamp: 2026-12-31
tags:
  - tool-calling
  - code-mode
  - agent
  - mcp
  - sandbox
source_refs:
  - https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling
  - https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool
  - https://platform.claude.com/docs/en/release-notes/overview
  - https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling
  - https://developers.openai.com/api/docs/changelog
  - https://ai.google.dev/gemini-api/docs/tool-combination
  - https://ai.google.dev/gemini-api/docs/code-execution
  - https://aistudio.google.com/docs/changelog
  - https://blog.cloudflare.com/code-mode-mcp/
  - https://developers.openai.com/codex/codex-manual
  - https://github.com/openai/codex/releases/tag/rust-v0.163.0
  - https://claude.com/changelog/claude-code-code-mode
  - https://code.claude.com/docs/en/code-mode
  - https://code.visualstudio.com/updates/v1_151
  - https://docs.github.com/en/copilot/concepts/prompting-and-context/programmatic-tool-calling
---

# 何时用 Code Mode

先看三个都围绕报销的任务：

- **单笔报销直接查**：查一笔报销单的状态，直接调用工具，读一条记录就能回答。
- **批量筛超支用脚本**：检查 20 个部门的报销明细，找出超支名单；让模型写一段代码，在运行环境里循环查询并过滤，只把命中的名单回传模型。
- **付款单独审批**：给供应商付款这类写操作，默认走直接调用，由应用逐步校验参数并单独审批。

**Code Mode**（也常与 PTC，即 Programmatic Tool Calling、程序化工具调用，一起出现）指的是让模型生成一段短代码，在受控运行环境里编排工具调用、处理中间数据，再把精简结果送回模型上下文。它常和 MCP（Model Context Protocol，模型上下文协议）工具一起出现，也和各家的 API（应用程序接口）及客户端产品结合。它适合上面的第二类任务，不是所有任务的默认方式。Anthropic 官方文档就用“检查 20 名员工预算、只返回超限员工”解释这套机制。[anthropic-ptc]

## 当前结论

选型按任务形状分三档，而不是按工具数量或默认偏好：

1. **一次查询、一次动作**：直接调用工具，模型看到原始结果就能决定下一步。
2. **控制流可预测、需要处理大量中间结果**：用 Code Mode 写脚本，在运行环境里完成循环、并发、过滤、排序、聚合或校验，只回传更小的结构化结果。
3. **写入、付款、审批敏感动作**：默认保持直接调用，由应用保留清晰的授权点与审批记录。

这与 OpenAI 官方指南的判断一致：单个查询或动作、每条结果都要模型重新做语义判断、需要审批或保留引用及原生工件时用直接调用；只有代码能归约出更小结构化结果的阶段才用程序化工具调用。[openai-ptc] Anthropic 文档也把 `allowed_callers` 作为引导而非安全边界，业务后端仍要处理模型直接调用工具的情况。[anthropic-ptc]

需要说明的是，以上是选型建议，不是厂商对各生态的统一结论。官方文档目前没有给出跨平台统一排序，也不能笼统认定某条路线成本最低。

## 模型读明细，还是脚本回名单

同一批 20 个部门的报销数据，两种路径的差别在于中间明细去了哪里：

![手绘示意图：上半栏为直接工具调用，模型发起 20 次查询，工具返回的数千行报销明细全部进入模型上下文，模型逐行读取后判断；下半栏为 Code Mode，模型写一段循环查询并过滤超支的脚本交给运行环境执行，明细留在运行环境，模型上下文只收到 3 人超支名单。底部提示选型：一次查询直接调、批量过滤用脚本、付款等写操作单独审批。](../../../raw/assets/when-to-use-code-mode.svg)

上栏是“模型读明细”：工具返回的每一行都要进入上下文，模型再从中找出超支项。下栏是“脚本只回超支名单”：循环、过滤和汇总在运行环境里完成，模型只读最终名单。具体到某个生态，运行环境可能由厂商托管、位于 MCP 服务端，或跑在本地客户端里。

## 生态对比：执行方、数据回传、权限、恢复、成本

下表按官方文档整理，日期标在各行；官方没写清的地方保留为“未说明”，不推断。表中会涉及零数据保留（Zero Data Retention，ZDR）和 HIPAA（美国医疗数据隐私法规），各平台的适用性不同，表后单独说明。

| 生态（日期） | 执行方 | 数据回传 | 权限 | 恢复 | 成本 |
| --- | --- | --- | --- | --- | --- |
| **Anthropic Messages API**（[2026-02-17][anthropic-notes]）[文档][anthropic-ptc] | Anthropic 托管容器运行 Python（也可执行 Bash），工具以异步 Python 函数暴露给脚本；调用自定义工具时暂停，由应用执行后用 `tool_result` 续跑。[anthropic-code] | 脚本在容器内过滤、聚合，只把代码输出送回模型上下文，中间工具结果留在容器。[anthropic-ptc] | `allowed_callers` 只控制工具怎样展示给模型，并会与 `tool_choice` 校验；官方明确它不是 API 级强制拦截，也不能当安全边界，客户端仍须处理直接 `tool_use`。[anthropic-ptc] | 传回 `container` ID 可复用容器与 REPL（交互式解释器）状态；容器 30 天后过期，约 5 分钟无活动会检查点；等待程序化工具结果约 4 分钟超时。[anthropic-ptc] | 代码执行按执行时长计费：最低 5 分钟，组织每月 1,550 小时免费，超出 $0.05/小时/容器；与 web search 或 web fetch 同用时免费。[anthropic-code][anthropic-notes] |
| **OpenAI Responses API**（[2026-07-09][openai-changelog]）[指南][openai-ptc] | OpenAI 托管隔离 V8 运行 JavaScript；每个 program 新开实例，无 Node.js、直接网络、通用文件系统、子进程、console，跨执行不保留 JavaScript 状态；`function` 等 client-owned 工具仍由应用执行。[openai-ptc] | 中间结果留在托管运行时，只把 `program_output` 作为程序结果带回；应用以 `function_call_output` 带回原 `caller` 恢复暂停的 program。[openai-ptc] | 应用用 `allowed_callers` 决定工具走直接调用、程序调用或两者；即使来自托管程序，应用仍要逐次校验参数与权限；写入和审批敏感动作默认直接调用，MCP 工具的 `require_approval` 可暂停 program 等批准。[openai-ptc] | 每次 program 都是新 V8，不保留 JavaScript 状态；`store: false` 时必须按顺序回放完整 output（含 `program`、reasoning、function call/output 与 `program_output` 等）；无状态 reasoning 还需回放 `reasoning.encrypted_content`。[openai-ptc] | 官方强调可减少中间工具输出进上下文，但效果取决于任务与工具响应，要求以直接工具调用为 baseline 评估，未承诺总成本必降。[openai-ptc] |
| **Gemini API**（[2026-03-18][gemini-changelog]）[文档][gemini-combo] | Google 侧 Python 代码执行工具；同一次 API 调用可混用内置工具（如代码执行）与自定义函数；自定义函数由客户端执行。[gemini-combo][gemini-code] | 内置工具与自定义函数的上下文会在同一次交互内保留并暴露：代码执行产出 `code_execution` / `code_execution_result` 步骤，自定义函数使用 `function_call` / `function_response` 步骤；官方说明内置工具调用部分计入 `prompt_token_count`，中间步骤属于会话历史。[gemini-combo] | 自定义函数仍在客户端执行。官方文档没有说明脚本可直接调用 MCP，也没有给出代码执行层的逐次权限模型；**脚本直调 MCP 未证实**。[gemini-combo][gemini-code] | Interactions API 可用 `previous_interaction_id` 续接多轮；官方文档未说明脚本级中断或断点恢复约定。[gemini-code] | 代码执行不额外收费，按所用模型的输入/输出 token 计费；内置工具调用步骤计入 `prompt_token_count`。[gemini-code][gemini-combo] |
| **Cloudflare MCP Server**（[2026-02-20][cloudflare-code-mode]） | MCP 服务端实现 Code Mode，只暴露 `search()` 与 `execute()`；生成代码在 Dynamic Worker isolate（轻量 V8 沙箱，无文件系统、无环境变量、默认禁用外部请求）中运行，`execute()` 拿到 `cloudflare.request()` 客户端调 API。[cloudflare-code-mode] | OpenAPI 规范不进入模型上下文；模型写代码查接口、取 schema、再执行并只返回需要的代码结果。[cloudflare-code-mode] | MCP 走 OAuth 2.1，用 Workers OAuth Provider 在用户连接时把 token 缩小到批准的范围，agent 只拿到用户明确授予的能力；外部请求默认关闭，需要时用 outbound fetch handler 显式放行。[cloudflare-code-mode] | 官方文章未说明脚本级中断或断点恢复约定。[cloudflare-code-mode] | 两个工具约占 1,000 token，且不随 API 端点数增长；文章按 tiktoken 测量称替代原生 MCP 的约 117 万 token 工具定义，输入 token 减少 99.9%，这是作者的工具定义测量，不是端到端任务成本。[cloudflare-code-mode] |
| **OpenAI Codex**（[2026-10-15][codex-release]） | 默认由 Codex app-server 启动本地 Code Mode host，可用 `--code-mode-host` 连远程 gRPC host；`features.code_mode.enabled` 目前仍在开发中且默认关闭。[codex-manual] | 模型从 JavaScript 发起的嵌套工具调用同样经过 hook（钩子）：`PreToolUse` 可拦截或改写输入，`PostToolUse` 的阻止决定可让结果不进入正在运行的脚本；官方手册未展开脚本最终输出如何回传模型。[codex-manual] | 嵌套调用受 `PreToolUse` / `PostToolUse` 约束，可由 hook 拦截、改写输入或阻止结果进入脚本；官方手册未另列 Code Mode 专属权限模型。[codex-manual] | 2026-10-15 的 0.163.0 发布说明称，打断当前回合也会停止正在运行的 Code Mode cell 及其嵌套工具调用。[codex-release] | 官方发布说明与手册未给出 Code Mode 的成本对比数字或单独计费项。[codex-release][codex-manual] |
| **Claude Code**（[2026-11-12][claude-code-changelog]） | 本地 Claude Code 会话内运行 JavaScript（`REPL` 工具）；JavaScript 本身及文件、网络、MCP 工具调用在沙箱之外，Shell 命令受 sandbox 设置约束；实验性、默认关闭，需 v2.1.323+。[claude-code-docs] | 一段代码可并发或串接多个工具调用，只返回模型需要读的部分；对话里显示工具调用（如 diff），代码本身折叠在 transcript（对话记录）的 Code 行，按 `Ctrl+O` 展开。[claude-code-changelog][claude-code-docs] | 权限模式决定检查方式：`auto` 模式的分类器审查整段代码而不是逐个工具调用，且看不到运行时才计算出的值；其他模式按该模式对触发的工具调用逐个提示；可用 `deny` / `ask` 规则和 `PreToolUse` hook 按工具名控制，也可用匹配 `REPL` 的 hook 检查代码。[claude-code-docs] | 只能在开启 Code Mode 时恢复 Code Mode 会话；前台运行 10 分钟停止，后台最长 2 小时；按 `Esc` 停止后要检查 `/tasks` 里仍在跑的子 agent、Shell 或 MCP 调用。[claude-code-docs] | 官方未给统一成本数字；变更与文档强调减少读进模型的工具输出与往返。实验性功能，不可用于 gateway，也不适用于 HIPAA 或 ZDR 组织。[claude-code-changelog][claude-code-docs] |
| **VS Code Copilot**（[2026-12-15][vscode-151]） | Copilot 用 `run_program` 在本机受限 JavaScript 环境运行程序；该环境内置于 Copilot，程序不能自行访问文件、网络或系统，只能调用 Copilot 的工具；预览功能，默认关闭（设置 `chat.copilot.programmaticToolCalling.enabled`）。[vscode-151][copilot-ptc] | 程序发起的工具调用结果不进入对话，只把程序输出加回模型；程序可把一次调用结果传给下一次调用，并过滤、排序、计数或合并结果。[copilot-ptc] | 每个工具调用仍走正常权限规则、提示、审查、hook 与组织策略；程序不能调用当前会话里不可用的工具，也不能直接向用户提问、管理子 agent、使用 skill、切换模式、结束任务或启动另一个程序。[vscode-151][copilot-ptc] | 官方发布说明未给出脚本级中断或断点恢复约定；启用设置作用于新会话与恢复的会话。[vscode-151] | GitHub 文档称可减少模型往返、把不必要信息留在对话外，并可能减少 AI Credit 用量；未给统一成本数字。[copilot-ptc][vscode-151] |

数据保留会直接影响能不能选 Code Mode：

- Anthropic 的代码执行容器用于 programmatic tool calling 时不适用 ZDR，也不适用 HIPAA，容器数据可保留最多 30 天。[anthropic-code][anthropic-ptc]
- Claude Code 的 Code Mode 明确不可用于使用 HIPAA 配置或启用 ZDR 的组织。[claude-code-changelog]
- OpenAI 侧只有组织或项目启用了 ZDR 才成立；设置 `store: false` 只是无状态续接，不会开启 ZDR，最终适用性还取决于完整请求中的模型、工具和第三方服务。[openai-ptc]

## 按任务选

| 如果需要 | 优先选 | 因为 | 需要承担的代价 |
| --- | --- | --- | --- |
| 查询一笔报销或读取一条记录 | 直接工具调用 | 一次调用就能拿到答案所需的原始结果，模型可直接判断 | 任务变成大批量查询时，轮次和上下文里的原始数据都会增长 |
| 批量查询、过滤、排序、去重、聚合或校验大量结果 | Code Mode | 循环、并发与过滤留在运行环境，只回传更小的结构化结果；官方文档把这类“结果可归约”的阶段列为适用场景。[openai-ptc][anthropic-ptc] | 要先定义工具的输入与返回结构、停止条件和失败形态；排查脚本、hook 与权限限制比单次调用复杂 |
| 每条结果都要模型重新做语义判断，或下一步依赖模型推理 | 直接工具调用 | 脚本只能预先写死控制流，难以替代模型逐条判断 | 工具调用轮次多，延迟和 token 用量可能更高 |
| 写入、付款、修改线上状态或需要审批的动作 | 直接工具调用 + 应用级审批 | 保留清晰的授权边界；官方指南建议写入和审批敏感动作默认走直接调用，且应用仍要逐次检查参数与权限。[openai-ptc][anthropic-ptc] | 需要为副作用设计幂等与重试规则，不能只依赖模型路由或 `allowed_callers` |
| 受 ZDR 或 HIPAA 等数据保留要求约束 | 先核对平台限制，再决定是否用 Code Mode | 各平台的保留与合规边界不同，部分 Code Mode 与代码执行形态直接不适用 | 可能需要放弃 Code Mode、改用直接调用，或换部署形态 |

## 与 OpenAI Programmatic Tool Calling 页的分工

配置、响应项、回放规则与信任模型留在 [OpenAI Programmatic Tool Calling](../../topics/ai/openai-programmatic-tool-calling.md)，本页不再重复。具体包括：

- Responses API 如何声明 `programmatic_tool_calling` 与 `allowed_callers`；
- `program`、`function_call`、`program_output` 的响应项结构，以及 `store: false` 时如何回放；
- OpenAI 侧的 Trust model（信任模型）与评估指标。

本页只回答两个问题：任务该直接调用还是用脚本；不同生态由谁执行脚本、回传什么、权限和恢复边界在哪里。Anthropic 官方明确 `allowed_callers` 不是安全边界；OpenAI 也要求应用逐次校验参数与权限，不论调用来自直接调用还是程序。[anthropic-ptc][openai-ptc]

## 尚未证实与使用限制

- **Gemini 脚本直调 MCP 未证实**：官方文档说明内置工具与自定义函数可在同一次调用中混用，并分别列出代码执行与自定义函数的上下文传递步骤；但文档没有说明脚本内可直接调用 MCP，不能把这两件事等同。[gemini-combo][gemini-code]
- **Codex 的输出与成本细节未在官方文档展开**：官方发布说明确认 2026-10-15 起打断回合会停止 Code Mode cell 和嵌套工具调用，手册列出本地与远程 host、hook 对嵌套调用的处理与功能开关；但脚本最终输出如何回到模型、成本如何对比，公开手册没有给出。[codex-release][codex-manual]
- **Cloudflare 文章未覆盖恢复与端到端成本**：文章只说明 `search()` / `execute()` 的沙箱、OAuth 2.1 缩小权限和约 1,000 token 的工具定义测量，没有说明脚本中断恢复或完整任务成本。[cloudflare-code-mode]
- **VS Code Copilot 仍是预览**：发布说明标注 Preview，默认关闭，未给出脚本级中断或恢复约定；GitHub 文档说明程序只能通过 Copilot 工具行动，并且不能直接向用户提问、管理子 agent、使用 skill、切换模式或结束任务。[vscode-151][copilot-ptc]
- **不能直接横向比较官方成本数字**：各家披露的内容不同，包括工具定义 token（Cloudflare）、输入 token 比例、容器执行时长计费（Anthropic）、按模型 token 计费（Gemini）以及 AI Credit 的定性说明（Copilot）；测量条件不同，不能据此给路线排成本高低。
- **读操作也要核对权限与数据保留**：即使脚本只做读取，也会把数据带进运行环境或模型上下文；`allowed_callers`、sandbox 和审批设置解决的是不同层面的问题，需要分别检查。[anthropic-ptc][openai-ptc]

[anthropic-ptc]: https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling
[anthropic-code]: https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool
[anthropic-notes]: https://platform.claude.com/docs/en/release-notes/overview
[openai-ptc]: https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling
[openai-changelog]: https://developers.openai.com/api/docs/changelog
[gemini-combo]: https://ai.google.dev/gemini-api/docs/tool-combination
[gemini-code]: https://ai.google.dev/gemini-api/docs/code-execution
[gemini-changelog]: https://aistudio.google.com/docs/changelog
[cloudflare-code-mode]: https://blog.cloudflare.com/code-mode-mcp/
[codex-manual]: https://developers.openai.com/codex/codex-manual
[codex-release]: https://github.com/openai/codex/releases/tag/rust-v0.163.0
[claude-code-changelog]: https://claude.com/changelog/claude-code-code-mode
[claude-code-docs]: https://code.claude.com/docs/en/code-mode
[vscode-151]: https://code.visualstudio.com/updates/v1_151
[copilot-ptc]: https://docs.github.com/en/copilot/concepts/prompting-and-context/programmatic-tool-calling
