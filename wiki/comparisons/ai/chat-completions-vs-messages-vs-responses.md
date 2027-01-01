---
title: LLM API 协议选型
description: Chat Completions、Anthropic Messages、Responses 三种主流插头怎么选，以及和 Claude Code / Codex / OpenCode 的对应关系。
type: comparison
category: ai
created: 2026-08-03
updated: 2026-12-23
timestamp: 2026-12-23
tags:
  - llm
  - api
  - openai
  - anthropic
  - agent
source_refs:
  - raw/sources/2026-08-03-llm-101-conversation.md
  - https://developers.openai.com/api/reference/resources/responses/methods/create
  - https://developers.openai.com/api/docs/guides/prompt-caching
  - https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages
---
# LLM API 协议选型

## 决策问题

接模型或写 agent 时，该用 OpenAI [Chat Completions](../../topics/ai/chat-completions.md)、[Anthropic Messages](../../topics/ai/anthropic-messages-api.md)，还是 [OpenAI Responses](../../topics/ai/responses-api.md)？

## 简短结论

- **默认选 Chat Completions**：生态最大，自己写调用或接 OpenCode/Cline 最省事。
- **跑 Claude Code / Claude 原生能力**：选 **Anthropic Messages**（或厂商标了 `/anthropic` 的兼容端点）。
- **接 Codex 新链路 / OpenAI 托管工具产品线**：才需要认真做 **Responses**。
- 三者都能做多步 tool loop；差别主要在 **JSON 形状、续聊、托管工具和官方产品对齐**，不是「会不会 agent」。

## 对比表

| 维度 | Chat Completions | Anthropic Messages | Responses |
| --- | --- | --- | --- |
| 谁主推 | OpenAI 兼容生态事实标准 | Anthropic / Claude | OpenAI agent / Codex 新线 |
| 对话容器 | `messages[]` | `messages[]` + 顶层 `system` | `input` + response 资源 |
| 多类型怎么放 | message 上挂 `content`/`tool_calls`/私有 reasoning | `content[]` 类型块 | `output[]` 异构 item |
| 工具结果角色 | `role: tool` | user + `tool_result` | function_call_output 等 item |
| 续聊 | 客户端重传全历史 | 客户端重传全历史 | 可 `previous_response_id` |
| 临时开发者指令 | 由客户端自行拼进 `messages[]` | 支持的模型可中途插 `role: "system"`；加 `clear_at: "next_user_message"`（Beta）后遇下一条 `user` 消息失效 | 顶层 `instructions` 仅用于当前请求（不随 `previous_response_id` 延续）；GPT-6.2 起拼在 `input` 之后且不缓存 |
| 状态机 | 弱 | 弱（靠 stop_reason） | response `status` 一等 |
| 托管工具 | 弱/旁路 | 有限 | 主协议内更完整 |
| 本地 coding 工具 | 客户端执行 | 客户端执行 | 客户端执行（同） |

如果一条临时要求需要覆盖包含客户端工具调用的整轮用户交互，回传工具结果时要重新附上（Responses 重新传顶层 `instructions`，Messages 在 `tool_result` 后再追加），或把它改为持久规则。具体边界和同一订单查询示例见 [Responses API 的请求级指令与会话历史](../../topics/ai/responses-api.md#请求级指令与会话历史) 和 [Anthropic Messages 的中途系统消息](../../topics/ai/anthropic-messages-api.md#中途系统消息与仅当轮生效的提醒)。

## 客户端默认插头

| 客户端 | 默认协议口味 |
| --- | --- |
| OpenCode / Cline / 多数 | Chat Completions |
| Claude Code | Anthropic Messages |
| Codex | 越来越 Responses（Completions 仍可能经适配） |

## 厂商侧常见策略

- **只做 Completions**：覆盖最广的第三方接入。
- **Completions + `/anthropic`**：同时伺候 OpenCode 与 Claude Code（GLM Coding Plan、DeepSeek 等）。
- **再补 Responses**：为了进 Codex / OpenAI 新示例，不是让终端用户手写代码突然变强。

## 不该有的预期

- 换 Responses ≠ 工具改由云端改你的仓库。
- 换 Responses ≠ 以前不能并行 tool call。
- 协议新 ≠ 模型更强；模型能力与价格要单独比。
