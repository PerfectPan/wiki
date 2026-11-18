---
title: KV Cache 与请求缓存的边界
description: 区分 KV Cache、Prompt Cache、请求缓存和普通结果缓存的作用范围、缓存对象和成本边界。
type: synthesis
category: ai
created: 2026-05-24
updated: 2027-01-01
timestamp: 2027-01-01
tags:
  - llm
  - inference
  - cache
  - transformer
source_refs:
  - raw/sources/2026-05-24-kv-cache-request-cache-conversation.md
  - https://x.com/_avichawla/status/2034902650534187503
  - https://developers.openai.com/api/docs/guides/prompt-caching
  - https://developers.openai.com/api/docs/guides/keep-prefix-unchanged
  - https://developers.openai.com/api/docs/guides/prompt-caching/diagnostics
  - https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra
  - https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages
---
# KV Cache 与请求缓存的边界

## 问题

KV Cache、请求缓存、Prompt Cache 和普通结果缓存经常被混在一起。它们到底是不是一回事？为什么 KV Cache 会占显存，又为什么它会成为 LLM 推理服务的核心成本变量？

## 简答

KV Cache 是单次自回归生成过程里的推理中间状态缓存；请求缓存或 Prompt Cache 是跨请求复用相同 prompt 前缀的服务端优化；普通结果缓存则是缓存最终答案。三者都叫缓存，但缓存对象、作用范围和失效条件不同。

## 综合结论

KV Cache 的缓存对象不是最终回答，而是 Transformer attention 里历史 token 的 Key/Value 中间结果。

自回归 LLM 每次只生成下一个 token。生成新 token 时，模型需要让当前 token 关注前面所有历史 token。如果没有 KV Cache，每生成一步都要重新计算历史 token 的 K/V，重复计算会快速膨胀。KV Cache 把历史 K/V 保存下来，后续 decode 步骤只计算新 token，并复用已经保存的历史 K/V。

这解释了一个常见体验：第一 token 往往更慢，后续 token 连续输出更快。第一 token 之前的 prefill 阶段要处理完整 prompt 并建立缓存；缓存建立后，decode 阶段就可以沿着已有中间状态继续生成。

KV Cache 通常放在 GPU 显存里，不是因为“缓存只能放显存”，而是因为 attention 计算发生在 GPU 上，而且每一步都会高频读取历史 K/V。如果把这些中间结果放在主存里，再反复搬到 GPU，数据传输会抵消缓存带来的收益。

请求缓存、Prompt Cache 或 Prefix Cache 是另一层优化。它关注的是多次请求之间是否有完全相同或可复用的 prompt 前缀，例如系统提示词、工具说明、长上下文前缀。如果服务端支持并命中，它可以减少下一次请求的 prefill 成本。它可能复用底层 K/V 结果，但工程语义已经从“单次生成内部缓存”变成了“跨请求前缀复用”。

普通结果缓存又是另一回事。它缓存的是某个输入对应的最终输出，类似业务系统里的 HTTP 缓存、Redis 缓存或搜索结果缓存。它不解决 LLM 逐 token 生成过程中的重复 attention 计算。

## 边界表

| 缓存类型 | 缓存对象 | 作用范围 | 典型命中判断 | 主要收益 | 主要代价 |
| --- | --- | --- | --- | --- | --- |
| KV Cache | 历史 token 的 K/V 中间结果 | 单次请求内部 | 推理引擎内部默认使用，用户通常只能从后续 token 输出速度间接感知 | 减少 decode 重复计算 | 占用显存，随上下文长度和并发增长 |
| Prompt Cache / Prefix Cache | 重复 prompt 前缀的推理中间结果 | 跨请求 | API 返回 cached tokens / cache hit，或相同长前缀的 TTFT 明显下降 | 减少重复 prefill 成本 | 依赖前缀一致性、过期策略和服务端支持 |
| 结果缓存 | 最终答案或业务响应 | 跨请求 | 相同请求直接返回已有结果 | 延迟最低，成本最低 | 容易过期，不适合个性化或动态问题 |

## 工程含义

- 长上下文贵，不只是因为输入 token 多，还因为每层都要为历史 token 保存 K/V。
- 高并发难，不只是因为模型权重大，而是每个活跃请求都会带着自己的 KV Cache。
- GQA、MQA、PagedAttention、MLA 等优化方向，本质上都在减少或更有效管理 KV Cache 的显存压力。
- 线上推理成本不能只看模型参数量，还要看上下文长度、并发、首 token 延迟、decode 速度和缓存管理策略。
- 判断“缓存有没有命中”时，需要先问清楚是哪一种缓存：单次推理内部的 KV Cache、跨请求的前缀缓存，还是最终结果缓存。

## Prompt Caching 的前缀命中与工程边界

跨请求前缀缓存（Prompt Caching / Prefix Caching）能否降低成本和首 token 延迟，取决于**稳定内容是否排在前缀、断点放在哪里、长会话是否按只追加方式演化**，以及**计费与排查规则**。下面总结主流 LLM API 的通用机制，并以 OpenAI Responses API（GPT-5.6 / 6.2 / 6.3）与 Anthropic Messages API 作为具体例子说明厂商差异（以下外部文档参数与费率均截至 2026-12-23）。

### 静态内容放前缀，动态指令放末尾

前缀缓存按输入 token 序列从头做精确匹配。只要前缀中任意位置出现变动（例如时间戳、随机 ID、临时指令、增删或重排的工具定义），修改点之后整段都会失配，重新按未缓存或写缓存计费。

```text
容易失配：  [动态指令或变化的工具定义] + [固定系统规则 + 长上下文 + 历史]
推荐摆法：  [固定工具定义 + 固定系统规则 + 长上下文 / 历史] + [单次临时要求 / 新输入]
```

不同协议处理「临时指令」的位置差异，直接决定系统提示词该放在哪里：

- **以 OpenAI Responses API（GPT-6.2 / 6.3 起）为例**：顶层 `instructions` 拼在整个 `input` 之后、落在所有可缓存断点之外，且通过 `previous_response_id` 续接时不会自动带到下一轮（[Using GPT-6.2](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra)、[前缀匹配规则](https://developers.openai.com/api/docs/guides/prompt-caching#how-prefix-matching-works)）。把单次临时要求放进顶层 `instructions` 不会打断前面 `input` 缓存；但常见失误是把每轮相同的**固定系统提示词**放在顶层 `instructions`，导致即使内容一字不改也始终按未缓存普通输入计费（诊断字段甚至可能因前面 `input` 命中而显示 `cache_hit`）。需要复用的固定规则必须放到 `input` 开头的 `developer` 消息里（请求示例见 [Responses API 的请求级指令与会话历史](../../topics/ai/responses-api.md#请求级指令与会话历史)）。
- **以 Anthropic Messages API 为例**：顶层 `system` 位于前缀最前端，中途修改顶层 `system` 会让整段前缀失配；支持的模型可以在已有 `cache_control` 断点之后追加中途 `role: "system"` 消息，或使用带 `clear_at: "next_user_message"` 的当轮提醒，避免破坏先前前缀的缓存命中（规则与示例见 [Anthropic Messages 的中途系统消息](../../topics/ai/anthropic-messages-api.md#中途系统消息与仅当轮生效的提醒)）。

### 最小前缀长度、断点策略与计费规则

- **最小可缓存长度**：服务端前缀缓存通常设置最小 token 阈值，短于阈值不触发缓存。例如 OpenAI GPT-5.6 及之后（含 GPT-6.2 / 6.3）要求可见输入前缀至少 **1,024 token**（不含平台隐藏系统内容）；更早的 GPT-5.5 等按固定 token 间隔隐式切分（如 2,048 token），且最小长度随请求设置变化（[各代模型缓存差异](https://developers.openai.com/api/docs/guides/prompt-caching#summary-of-model-differences)）。
- **隐式断点与显式断点**：
  - 自动/隐式断点适合不断追加的多轮对话或 agent 循环，省去手动标记位置。
  - **隐式模式的常见失效**：如果每轮请求都是「静态系统提示词 + 每次都变的动态用户输入」，只靠隐式断点会把断点写到动态输入末尾，导致下次换了用户输入就不命中、还白付写缓存费。这类场景应使用显式断点只锁住静态前缀，让后面的动态内容走普通输入价。
  - **厂商实现示例**：OpenAI GPT-5.6+（6.2 / 6.3 沿用）默认 `prompt_cache_options.mode: "implicit"` 在最近一条合格消息结尾放断点（`user` 消息、连续工具结果的最后一条、或开头连续 `developer` 消息的最后一条）；改为 `"explicit"` 并在静态 `developer` 的 `input_text` 块上放 `prompt_cache_breakpoint: { "mode": "explicit" }` 即可隔离动态输入，单次请求最多写 **4 个断点**（隐式占 1 个槽位，可再叠 3 个显式断点），并支持 `prompt_cache_options.prewarm: true` 提前预热（[断点模式与常见问题](https://developers.openai.com/api/docs/guides/prompt-caching#a-shared-prefix-is-not-always-a-cached-prefix)）。Anthropic Messages API 则在内容块上显式声明 `cache_control` 断点（带 `clear_at` 的当轮系统消息不能挂 `cache_control`，断点应挂在前面的 `user` 消息末尾）。
- **保留时间（TTL）与费率语义**：
  - 前缀缓存通常区分**写入价**、**命中读价**与**最短保留时间（TTL）**；更长 TTL 往往对应更高的写入价，而读取价相同。
  - **计费资格不等于延迟保证**：最短保留时间决定的是计费折扣资格，不保证底层物理 KV 张量必定常驻显存或首 token 延迟必然下降，吞吐与延迟仍需单独实测。
  - **以 OpenAI Responses API 为例**：通过 `prompt_cache_options.ttl`（替代旧版 `prompt_cache_retention`）选择 `"30m"`（写入总价 **1.25×**，不与普通输入价叠加）或 `"12h"`（写入总价 **2.5×**，也可在单个显式断点覆盖 `ttl`）；命中读价方面，`gpt-6.3-astra`、`gpt-6.2-astra`、`gpt-6.2-sol`（及 `gpt-6.1-sol`、`gpt-6.1-terra`）为 **0.05×**（省 95%），其余 GPT-5.6+ 多数为 **0.1×**，`"30m"` 与 `"12h"` 读价相同（[保留时间与费率](https://developers.openai.com/api/docs/guides/prompt-caching#cache-lifetime)）。

### 长会话按只追加演化：保护缓存与推理状态

在多轮长会话中直接改写、截断或删除历史前缀（例如裁剪旧工具输出、改写早期消息、删除旧轮次），不仅会断开修改点之后的缓存，在携带推理状态（reasoning items / preserved thinking）的模型接口上，还会导致服务端移除后续推理条目或直接拒绝请求，进而增加重算耗时或影响回答质量。部分接口在触发特定模型切换（含降级）或切换终端用户/组织时同样会移除后续推理条目（如 OpenAI GPT-6.2 / 6.3 Responses API，见 [保持前缀不变](https://developers.openai.com/api/docs/guides/keep-prefix-unchanged)）。工程上应尽量按**只追加（append-only）**方式更新会话：

- **追加配置更新而非改动顶层参数**：以 OpenAI Responses API（GPT-6.2 / 6.3 起）为例，调整推理强度或结构化输出格式时保持顶层 `reasoning.effort`、`text.format` 不变，在 `input` 末尾追加 `configuration_update` 条目。
- **只追加方式增减可用工具**：同样以 OpenAI Responses API 为例，保持顶层 `tools` 定义与顺序不变；禁用工具用 `tool_choice: "none"`，限制子集用 `allowed_tools`，中途新增工具用 `developer` 角色的 `additional_tools`（或配合 `defer_loading: true` 按需加载，见 [Append-only 管理工具](https://developers.openai.com/api/docs/guides/prompt-caching#manage-tools-with-append-only-updates)）。
- **跨传输保持多媒体预处理一致**：在 OpenAI Responses API 上混用 HTTP 与 WebSocket 传输带图工具结果时，将 `image.context_compression` 显式统一为 `enabled` 或 `disabled`，避免 `auto` 在两种传输间选出不同配置导致前缀失配（[跨传输工具图片缓存](https://developers.openai.com/api/docs/guides/prompt-caching#tool-image-cache)）。
- **上下文压缩与已清除消息的兼容处理**：
  - 以 OpenAI 官方 compaction（`/responses/compact` 或 `context_management`）为例，压缩仍会改变前缀导致首轮少命中缓存，但服务端会保留后续推理条目；若自建压缩并插在旧轮次之前，会触发后续推理条目被移除。
  - 以 Anthropic Messages API 为例，触发清除的 `clear_at: "next_user_message"` 当轮系统消息在重传历史时仍须原样保留（服务端不再将其呈给模型也不计输入 token）；若手工删改历史，在开启保留思考块（preserved thinking）的模型上会触发前缀校验失败并返回 HTTP 400（[当轮系统消息规则](https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages#turn-scoped-system-messages)）。

### 排查缓存命中与失配

排查 Prompt Caching 成本异常或命中率下降，通常按三步进行：先看响应 `usage` 里的读缓存与写缓存 token 计数，再比对连续两轮请求中首个前缀差异点（工具定义、消息改动、配置或服务档位变化），最后确认历史推理状态是否被服务端丢弃或校验拦截。以 OpenAI Responses API 的诊断字段为例：

| 想确认什么 | OpenAI Responses API 对应字段 | 如何解释 |
| --- | --- | --- |
| 实际读缓存与写缓存量 | `usage.input_tokens_details` 下的 `cached_tokens`、`cache_write_tokens` 与 `cache_write_tokens_details`（内含 `ttl_30m_tokens` / `ttl_12h_tokens`） | 分别对应按缓存读价和两档写价计费的 token；剩余输入按普通输入价计费。计费折扣与实际延迟分开测量。 |
| 为什么比上一轮少命中 | 请求中传 `prompt_cache_options.comparison_response_id`，读响应里的 `prompt_cache_diagnostics` | 按尽最大努力返回首个差异原因（如 `tools_changed`、`input_changed`、`reasoning_effort_changed`、`service_tier_changed`）及估算漏命中 token。仅作诊断，不加载历史、不额外收费（[缓存诊断](https://developers.openai.com/api/docs/guides/prompt-caching/diagnostics)）。 |
| 旧推理条目是否被移除 | 响应中的 `input_transformations` | 查找 `prefix_mismatch` 记录，按条目 `id` 对照先前响应里的推理条目，确认哪次前置修改触发了移除。 |

## 还需要确认什么

- 这页还没有展开不同推理框架如何实现 Prefix Cache。
- 后续可以补充 vLLM PagedAttention、DeepSeek MLA、GQA/MQA 的具体内存计算方式。
