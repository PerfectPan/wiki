---
title: Anthropic Messages API
description: Claude Messages API 的顶层 system、会话中途系统消息、工具结果回传及当轮指令的作用范围。
type: topic
category: ai
created: 2026-08-03
updated: 2026-12-23
timestamp: 2026-12-23
tags:
  - llm
  - api
  - anthropic
  - claude
  - tool-calling
source_refs:
  - raw/sources/2026-08-03-llm-101-conversation.md
  - https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages
---
# Anthropic Messages API

## 摘要

Anthropic Messages 是 Claude 官方对话与工具协议。思想仍是「messages + 客户端跑工具」，但 JSON 形状、鉴权头、工具结果角色和 thinking 表达与 OpenAI Chat Completions 不通用。

## 关键点

- 典型端点：`POST /v1/messages`；头需要 `x-api-key` 与 `anthropic-version`（Bearer 体系不兼容）。
- **顶层 `system`** 放适用于整个会话的规则。支持的模型也接受 `messages` 中途插入的 `role: "system"` 消息。
- `messages` 角色主要是 **user / assistant**；几乎总是 **`content` 块数组**，而不是纯字符串。
- 工具定义字段更接近：`name` + `input_schema`（而非 OpenAI 的 `function.parameters` 包一层）。
- 模型调工具：assistant `content` 里出现 `type: "tool_use"` 块；`stop_reason` 常为 `tool_use`。
- 回传工具结果：**user 消息**里放 `type: "tool_result"`，用 `tool_use_id` 关联——**没有** OpenAI 的 `role: "tool"`。
- Thinking 在 Messages 体系里更一等：请求侧 thinking 参数，响应侧 `thinking` 内容块。
- 流式事件模型不同：`content_block_start` / `delta` / `stop` 等，与 OpenAI SSE 形状不通用。
- Claude Code 默认走 Messages 语义；因此 z.ai Coding Plan、DeepSeek 等会提供 **`/anthropic` 兼容端点**，让 CC 只改 base_url/key 即可。

## 与 Chat Completions 对照（工具一轮）

| 步骤 | Chat Completions | Anthropic Messages |
| --- | --- | --- |
| 模型要调工具 | `message.tool_calls[]` | `content[]` 中 `tool_use` |
| 你返回结果 | `role: tool` | `role: user` + `tool_result` |
| 系统提示 | 常在 messages 内 | 顶层 `system`，支持的模型也可在对话中追加 |
| 停因字段 | `finish_reason` | `stop_reason` |

## 中途系统消息与仅当轮生效的提醒

**中途追加系统消息（稳定特性）**：Claude Opus 4.8 及 Claude 5 系列等支持的模型允许在 `messages` 中途插入 `role: "system"` 消息（具体支持型号见 [Availability](https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages#feature-availability)）。含内容（文本或工具增删）的 `system` 消息必须紧跟在一条 `user` 消息（含携带 `tool_result` 的 `user` 消息）或以服务端工具结果结尾的 `assistant` 消息之后，且后面只能结束输入或接 `assistant` 消息。默认从插入点起持续生效，可覆盖更早的规则；在已有 `cache_control` 断点之后追加不会破坏先前前缀的缓存命中，而改动顶层 `system` 会让整段前缀失配。[中途系统消息与缓存](https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages)

**仅当轮生效（Beta）**：如果一条提醒只想在下一次生成里生效，可附带 `anthropic-beta: mid-conversation-system-clear-at-2026-08-21` 头并设置 `clear_at: "next_user_message"`。以同一个订单查询为例：

```text
user       订单 A123 发货了吗？
system     先查订单，暂不回复用户。（clear_at: next_user_message）
assistant  tool_use: get_order_status
user       tool_result: 已发货          ← 这条 user 消息会清除上面那条当轮指令
assistant  订单 A123 已发货。
```

使用时需要注意三条边界规则（[当轮系统消息规则](https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages#turn-scoped-system-messages)）：

- **客户端工具结果也会触发清除**：只包含 `tool_result` 的 `user` 消息同样算后续 `user` 消息，会清除前面的当轮提醒；若希望工具回传后继续提醒，需在 `tool_result` 消息之后再追加一条新的当轮系统消息。服务端工具循环或 `pause_turn` 续跑没有新增 `user` 消息，不会触发清除。
- **重传历史时原样保留已清除消息**：不要把它从 `messages` 数组中删掉或改写内容。被清除后服务端不再把它呈给模型，也不计输入 token；如果删改历史，在保留思考块（preserved thinking）的模型上会让后续 `thinking` 块的前缀检查失败并返回 HTTP 400。
- **仅支持文本且不挂 `cache_control`**：带 `clear_at: "next_user_message"` 的消息只能包含文本，不能放 `tool_addition`、`tool_removal` 或 `output_config`，也不能在它的内容块上设置 `cache_control`（应把缓存断点挂在前面的 `user` 消息末尾）。

## 相关页面

- [[chat-completions]]
- [[responses-api]]
- [[chat-completions-vs-messages-vs-responses]]
- [[code-agent]]
- [[llm-101]]
- [[agent-execution-terms]]
