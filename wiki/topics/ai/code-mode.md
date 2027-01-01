---
title: Code Mode（让模型写代码调工具）
description: 从 agent 动作空间看 Code Mode：模型写脚本在受控环境批量调工具、只把精简结果送回上下文，以及它的收益、代价与各家实现。
type: topic
category: ai
created: 2027-01-01
updated: 2027-01-01
timestamp: 2027-01-01
tags:
  - code-mode
  - tool-calling
  - agent
  - sandbox
source_refs:
  - https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling
  - https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling
  - https://aistudio.google.com/docs/code-execution
  - https://blog.cloudflare.com/code-mode-mcp/
  - https://learn.chatgpt.com/docs/app-server
  - https://code.claude.com/docs/en/code-mode
  - https://docs.github.com/en/copilot/concepts/prompting-and-context/programmatic-tool-calling
---

# Code Mode（让模型写代码调工具）

Code Mode 是一种 agent 调工具的范式：模型不逐个发出工具调用，而是写一段短代码，在受控运行环境里批量调用工具、处理中间结果，再把精简后的结果交回模型上下文。它属于 action space（动作空间）设计这一维度，和 ReAct 的推理与行动循环、[MCP](mcp.md)（Model Context Protocol，模型上下文协议）的工具接入协议、multi-agent 的角色编排并列。

![手绘示意图：上栏模型写下一段脚本，下栏脚本在运行环境里批量调用多个工具，中间结果留在运行环境，只把精简结果返回模型上下文。](../../../raw/assets/code-mode.svg)

ReAct 决定模型什么时候推理、什么时候行动；MCP 规定工具如何被发现和调用；multi-agent 拆分角色与协作；Code Mode 改变的是模型以什么动作形式使用工具、工具调用在哪里执行。下文实现信息核对自 2027-01-01 可访问的官方文档与发布说明，日期标在实现一览中，表示对应官方公告或发布说明的日期。

## 为什么

- **减少模型往返**：循环、分支和并发由脚本完成，模型不在每次工具调用之间重新采样。Anthropic 文档用“检查 20 名员工预算”举例：传统方式要 20 轮往返，PTC（Programmatic Tool Calling，程序化工具调用）用一段脚本查完并过滤，只返回超限名单。[anthropic-ptc] OpenAI 文档也说明 program 可以并行调用工具、使用循环和条件，并把中间结果留在托管运行时。[openai-ptc]
- **减少进入上下文的中间数据**：工具结果在运行环境里过滤、聚合或去重，只有脚本的最终输出进入模型上下文。[anthropic-ptc][openai-ptc] Cloudflare 把整份 Cloudflare API 的工具定义压成 `search()` 和 `execute()` 两个工具，文章称约 1,000 token；这是它的工具定义测量，不是端到端任务成本。[cloudflare-code-mode]
- **可组合**：后一个调用的参数可以来自前一个调用的结果，多个调用可以串接或并行，脚本也能处理失败和提前结束。[anthropic-ptc][openai-ptc] 收益取决于任务形状：Anthropic 的内部评测中，每轮一到两次串行调用为主的 τ²-bench 成本约高 8%；GitHub Copilot 文档也指出 `run_program` 会随每个请求一起发送，带来少量固定开销。[anthropic-ptc][copilot-ptc]

## 代价与边界

- **沙箱不是授权层**：各家运行时的限制不同。OpenAI 每次 program 使用新的隔离 V8，没有 Node.js、直接网络、通用文件系统、子进程或 `console`；[openai-ptc] Cloudflare 的 Dynamic Worker isolate 没有文件系统和环境变量，外部请求默认关闭；[cloudflare-code-mode] GitHub Copilot 的程序只能通过 Copilot 工具访问文件、网络和命令。[copilot-ptc] Anthropic 则明确说 `allowed_callers` 只控制工具怎样展示给模型，不是 API 级强制拦截，不能当作安全边界；[anthropic-ptc] Claude Code 的 JavaScript 与文件、网络、MCP 工具调用也在 sandbox 之外，只有 Shell 命令受 sandbox 设置约束。[claude-code-docs] 运行时隔离和业务权限要分别设计。
- **权限与审批要在应用层逐次检查**：即使工具由托管程序调用，应用仍要检查参数与权限；写入、付款和审批敏感动作默认走直接调用。[openai-ptc][anthropic-ptc] 嵌套调用也会触发各自的权限规则或 hooks：Claude Code 的 `auto` 模式分类器审查整段代码而不是逐个工具调用，看不到运行时才计算出的值；[claude-code-docs] Codex 的 `PreToolUse` 可以在工具运行前拦截或改写输入，`PostToolUse` 的阻止决定不能回滚副作用，但可以阻止结果进入正在运行的脚本。[codex-hooks]
- **回放与恢复各有前提**：OpenAI 在 `store: false` 时必须按顺序回放完整 output，包括 program、reasoning、function call/output 和 program_output；[openai-ptc] Anthropic 复用容器要带 container ID，容器 30 天后过期，等待程序化工具结果约 4 分钟超时；[anthropic-ptc] Claude Code 只能在开启 Code Mode 时恢复 Code Mode 会话；[claude-code-docs] Copilot 的程序之间不保留状态，停止程序也不会撤销已经完成的调用。[copilot-ptc] 脚本中途失败时，已经执行的写操作可能停在半完成状态，重试、幂等和补偿需要放在应用层。
- **哪类任务不适合**：单次查询或单次动作、每一步都要模型重新做语义判断的串行流程、少量小响应调用、需要在调用之间让用户逐步确认的流程，以及最终引用或原生工件需要逐项校验的任务，通常直接调用更合适。[openai-ptc][anthropic-ptc][copilot-ptc] 另外，模型写脚本时还没看到真实返回值；工具的返回结构和错误形态如果没写清楚，脚本容易取错字段或触发重跑。[anthropic-ptc][openai-ptc]
- **调试与审计成本**：中间调用不进入模型上下文，排障要依赖脚本源码、工具结果、hooks 或 transcript（对话记录）；各平台的恢复约定也不一致，例如 Gemini API 文档没有给出脚本级中断恢复约定（待核）。[claude-code-docs][copilot-ptc][gemini-code]

## 各家实现一览

下表只列名字和一句话定位；执行方、数据回传、权限、恢复与成本的逐项对比见 [何时用 Code Mode](../../comparisons/ai/when-to-use-code-mode.md)。

| 实现（日期） | 一句话 |
| --- | --- |
| **Anthropic programmatic tool calling**（2026-02-17） | Anthropic 托管的代码执行容器里运行 Python，工具以异步函数暴露给脚本；官方发布说明称该功能从该日起无需 beta 标头。[anthropic-ptc][anthropic-notes] |
| **OpenAI PTC**（2026-07-09） | OpenAI Responses API 的 `programmatic_tool_calling` 在每次 program 新建的隔离 V8 中运行 JavaScript，随 GPT-5.6 推出；配置与回放见 [OpenAI Programmatic Tool Calling](openai-programmatic-tool-calling.md)。[openai-ptc][openai-changelog] |
| **Gemini code execution**（2026-03-18） | Gemini API 的 Google 侧 Python 代码执行工具；该日起支持内置工具与自定义函数调用在同一次请求中混用。[gemini-code][gemini-changelog] |
| **Cloudflare Code Mode MCP**（2026-02-20） | Cloudflare API 的 MCP 服务端只暴露 `search()` 和 `execute()`，代码在 Dynamic Worker isolate（V8）中运行，通过 `cloudflare.request()` 调 API。[cloudflare-code-mode] |
| **Codex hooks**（2026-10-15） | Codex app-server 默认启动本地 Code Mode host，也可用 `--code-mode-host` 连接远程 HTTP/2 gRPC host；模型从 JavaScript 发起的嵌套工具调用经过 `PreToolUse` 和 `PostToolUse` hooks；0.163.0 起中断回合同步停止活跃 cell。[codex-app-server][codex-hooks][codex-release] |
| **Claude Code code mode**（2026-11-12） | Claude Code 在本地会话里用 `REPL` 工具运行 JavaScript，一段代码可以并发或串接多个工具调用；实验性、默认关闭，需 v2.1.323+。[claude-code-docs][claude-code-changelog] |
| **VS Code Copilot `run_program`**（2026-12-15） | Copilot 在本机内置的受限 JavaScript 环境中运行短程序，程序只能通过 Copilot 工具行动；公开预览、默认关闭，随 VS Code 1.151 发布。[copilot-ptc][vscode-151] |

[anthropic-ptc]: https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling
[anthropic-notes]: https://platform.claude.com/docs/en/release-notes/overview
[openai-ptc]: https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling
[openai-changelog]: https://developers.openai.com/api/docs/changelog
[gemini-code]: https://aistudio.google.com/docs/code-execution
[gemini-changelog]: https://aistudio.google.com/docs/changelog
[cloudflare-code-mode]: https://blog.cloudflare.com/code-mode-mcp/
[codex-app-server]: https://learn.chatgpt.com/docs/app-server
[codex-hooks]: https://learn.chatgpt.com/docs/hooks
[codex-release]: https://github.com/openai/codex/releases/tag/rust-v0.163.0
[claude-code-docs]: https://code.claude.com/docs/en/code-mode
[claude-code-changelog]: https://claude.com/changelog/claude-code-code-mode
[copilot-ptc]: https://docs.github.com/en/copilot/concepts/prompting-and-context/programmatic-tool-calling
[vscode-151]: https://code.visualstudio.com/updates/v1_151
