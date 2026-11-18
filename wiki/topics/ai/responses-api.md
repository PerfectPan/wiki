---
title: Responses API
description: OpenAI Responses API 的输出条目、工具回传、会话续接，以及请求级指令和历史消息的区别。
type: topic
category: ai
created: 2026-08-03
updated: 2026-12-23
timestamp: 2026-12-23
tags:
  - llm
  - api
  - openai
  - agent
  - codex
source_refs:
  - raw/sources/2026-08-03-llm-101-conversation.md
  - https://developers.openai.com/api/reference/resources/responses/methods/create
  - https://developers.openai.com/api/docs/guides/conversation-state
  - https://developers.openai.com/api/docs/guides/prompt-caching
  - https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra
---
# Responses API

## 摘要

Responses API 是 OpenAI 面向 agent 产品线的主协议之一：一次调用对应一个带生命周期的 `response` 对象，输出是异构 `output[]` item，而不是单条 `message` 上堆字段。它不改变「本地执行工具」的基本分工，但让多类型块、续聊和托管工具更标准化。

## 关键点

- 典型端点：`POST /v1/responses`。
- 返回是 **Response 资源**，有 `id`、`status`（`completed`、`in_progress`、`incomplete`、`failed`、`cancelled`、`queued`）及输出条目。
- **`output[]` 多类型 item**（协议核心）：
  - `message`：给用户看的话
  - `reasoning`：思考块（一等类型）
  - `function_call` / `function_call_output`：工具调用与结果
  - 以及 web_search、code_interpreter 等 **内置/托管工具** 相关 item
- **`previous_response_id`**：指向上一条 Response，由服务端续接其上下文。客户端也可以按顺序重传所需的历史条目。
- 输入侧常用 `input`（字符串或 input item 数组）+ 顶层 `instructions`，形状不同于纯 `messages[]`。
- 流式更偏 **item 事件**（块开始/增量/结束），而不是只往一个 `delta.content` 里挤所有类型。
- **工具默认仍在客户端执行**（读盘、改仓库、跑命令）。托管工具只覆盖平台提供的那一类；coding agent 的本地副作用不因此上云。
- 「多步」指协议能清晰描述一轮任务中的多种步骤块，以及跨 turn 续跑；**不是**「以前只能一步、现在才能 agent」。Completions 时代客户端 while + 多 `tool_calls` 已经能多步。
- 产品动机：统一 agent 能力、对齐 Codex/ChatGPT 新链路、减少私有字段补丁；对终端用户写代码体感往往接近零。
- 其它厂支持情况：OpenAI 原生；DeepSeek V4-Flash 等强调兼容以便接 Codex；多数模型厂仍以 Completions 为主。

## 请求级指令与会话历史

`POST /v1/responses` 的顶层 `instructions` 只作用于**当前这一次请求**。用 `previous_response_id` 续接会话时，上一条响应的顶层 `instructions` **不会**自动传给下一条请求；同一会话里每条请求可以各自提供、替换或省略它。需要跨请求持续生效的规则，应作为 `developer` 消息放进 `input` 开头保存到历史。[Responses 接口定义](https://developers.openai.com/api/reference/resources/responses/methods/create)

下面用同一次订单查询说明：用户只问了一句，客户端工具调用拆成了两次模型请求。

第一次请求只要求模型先查订单：

```json
{
  "model": "gpt-6.3-astra",
  "input": "订单 A123 发货了吗？",
  "instructions": "先调用 get_order_status 查询订单。",
  "tools": [
    {
      "type": "function",
      "name": "get_order_status",
      "description": "按订单号查询发货状态",
      "parameters": {
        "type": "object",
        "properties": { "order_id": { "type": "string" } },
        "required": ["order_id"],
        "additionalProperties": false
      }
    }
  ]
}
```

客户端执行返回的 `function_call`，带上第一条响应的 `id` 和工具调用的 `call_id` 发起第二次请求。`tools` 同样是请求级参数，为保持前缀稳定命中缓存，续接时应原样保留 `tools` 定义与顺序（若本轮不希望再调工具，可设 `"tool_choice": "none"`；下列 ID 为示例）：

```json
{
  "model": "gpt-6.3-astra",
  "previous_response_id": "resp_example",
  "input": [
    {
      "type": "function_call_output",
      "call_id": "call_example",
      "output": "{\"status\":\"shipped\"}"
    }
  ],
  "instructions": "用一句话向用户说明查询结果。",
  "tools": [
    {
      "type": "function",
      "name": "get_order_status",
      "description": "按订单号查询发货状态",
      "parameters": {
        "type": "object",
        "properties": { "order_id": { "type": "string" } },
        "required": ["order_id"],
        "additionalProperties": false
      }
    }
  ],
  "tool_choice": "none"
}
```

第二次请求仍能读到原问题和工具调用记录，但生效的顶层指令已经换成「用一句话向用户说明查询结果」。如果某条约束需要覆盖整个客户端工具循环，就必须在回传工具结果时重新传入 `instructions`，或把它写进历史 `developer` 消息。服务端在同一次请求内执行的托管工具继续沿用当次 `instructions`。通过 `previous_response_id` 续接时，链条里的全部历史输入仍计入本次输入 token 用量（命中缓存的部分按缓存读取价计费）。[函数调用](https://developers.openai.com/api/docs/guides/function-calling) · [会话状态](https://developers.openai.com/api/docs/guides/conversation-state)

**GPT-6.2 起（含 GPT-6.3）的位置与缓存规则**：模型把顶层 `instructions` 拼在整个 `input` 之后、落在可缓存断点之外。更换临时指令时前面的历史仍有机会命中缓存，但顶层 `instructions` 本身每次都按未缓存普通输入计费，即使内容一字不改。可复用的固定系统规则必须放在 `input` 开头的 `developer` 消息里。断点、计费倍数与排查方式见 [[kv-cache-vs-request-cache#OpenAI GPT-5.6、6.2 与 6.3 的前缀缓存边界]]。[提示缓存前缀匹配](https://developers.openai.com/api/docs/guides/prompt-caching#how-prefix-matching-works)

## 相关页面

- [[chat-completions]]
- [[anthropic-messages-api]]
- [[chat-completions-vs-messages-vs-responses]]
- [[code-agent]]
- [[llm-101]]
- [[agent-execution-terms]]
- [[kv-cache-vs-request-cache]]
