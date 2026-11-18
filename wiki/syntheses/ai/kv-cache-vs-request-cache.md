---
title: KV Cache 与请求缓存的边界
description: 区分单次生成的 KV Cache、跨请求的前缀缓存与结果缓存，并说明 OpenAI GPT-5.6 / 6.2 / 6.3 的匹配、计费与排查边界。
type: synthesis
category: ai
created: 2026-05-24
updated: 2026-12-23
timestamp: 2026-12-23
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

## OpenAI GPT-5.6、6.2 与 6.3 的前缀缓存边界

以 OpenAI 现行 Responses API 缓存规则（截至 2026-12-23，覆盖 GPT-5.6 起及 GPT-6.2 / GPT-6.3 系列）为例，跨请求前缀缓存的实际行为取决于**消息位置、断点选择、计费倍数**和**前缀不可变约束**。

### 顶层 `instructions` 的位置变化与常见失误（GPT-6.2 起，含 GPT-6.3）

从 GPT-6.2 开始，Responses API 把顶层 `instructions` 拼在整个 `input` 之后、落在所有可缓存断点之外，且通过 `previous_response_id` 续接时不会自动带到下一轮。[Using GPT-6.2](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra) · [前缀匹配规则](https://developers.openai.com/api/docs/guides/prompt-caching#how-prefix-matching-works)

```text
固定规则放错位置（每次按未缓存原价计费）：
  请求 1：[input: 对话历史] [instructions: 固定系统规则]
  请求 2：[input: 对话历史 + 新问题] [instructions: 固定系统规则]

推荐摆法（前缀稳定可命中，临时要求放末尾）：
  请求 1：[input: developer(固定规则) + 长文] [instructions: 用中文总结]
  请求 2：[input: developer(固定规则) + 长文] [instructions: 用英文总结]
```

这一变化同时带来好处和误区：

- **好处**：只作用于单次的临时要求放在顶层 `instructions`，换要求不会打断前面 `input` 的前缀缓存。
- **常见失误**：如果把每轮都相同的**固定系统提示词**放在顶层 `instructions`，即使一字不改，也始终按未缓存普通输入计费（`prompt_cache_diagnostics` 甚至可能报告 `cache_hit`，因为前面 `input` 命中了，但 `instructions` 仍是原价）。需要复用的固定规则必须放到 `input` 开头的 `developer` 消息里。顶层 `instructions` 与会话续接的具体示例见 [[responses-api#请求级指令与会话历史]]。

### 断点模式、最小长度与计费倍数（GPT-5.6 起，6.2 / 6.3 沿用）

- **最小可缓存长度**：GPT-5.6 及之后（含 GPT-6.2 / 6.3）要求可见输入前缀至少 **1,024 token**（不含 OpenAI 隐藏系统内容）；GPT-5.5 及更早模型按固定 token 间隔隐式切分（如 GPT-5.5 为 2,048 token），且最小长度随请求设置变化。[各代模型缓存差异](https://developers.openai.com/api/docs/guides/prompt-caching#summary-of-model-differences)
- **隐式与显式断点**：
  - 默认 `prompt_cache_options.mode: "implicit"` 会在最近一条合格消息结尾自动放断点（`user` 消息、连续工具结果的最后一条、或开头连续 `developer` 消息的最后一条），适合不断追加的多轮 agent。
  - **隐式模式的常见失效**：如果每轮结构是「静态 `developer` + 每次都变的 `user`」，只开隐式模式会把断点写到动态 `user` 结尾，下一次换了 `user` 内容就不命中。应在静态 `developer` 的 `input_text` 块上放显式断点 `prompt_cache_breakpoint: { "mode": "explicit" }`，并把 `prompt_cache_options.mode` 设为 `"explicit"`，让之后的动态内容直接走普通输入价、不付写缓存费。[断点模式与常见问题](https://developers.openai.com/api/docs/guides/prompt-caching#a-shared-prefix-is-not-always-a-cached-prefix)
  - 单次请求最多写 **4 个断点**（隐式断点占 1 个槽位，可再叠 3 个显式断点）；支持 `prompt_cache_options.prewarm: true` 在不生成输出的前提下提前预热缓存。
- **保留时间与费率**：
  - 使用 `prompt_cache_options.ttl`（替代旧版 `prompt_cache_retention`）选择最短保留时间：默认 `"30m"` 写入价为普通输入的 **1.25×**；Responses API 可选 `"12h"`，写入价为 **2.5×**（也可在单个显式断点上单独覆盖 `ttl`）。写入价是总价，不与普通输入价叠加。
  - 读取命中价：`gpt-6.3-astra`、`gpt-6.2-astra`、`gpt-6.2-sol`（及 `gpt-6.1-sol`、`gpt-6.1-terra`）均为 **0.05×**（省 95%），其余 GPT-5.6+ 多数为 **0.1×**；`"30m"` 与 `"12h"` 读取价相同。[保留时间与费率](https://developers.openai.com/api/docs/guides/prompt-caching#cache-lifetime)
  - 最短保留时间决定**计费资格**，不保证每次命中都一定复用物理 KV 张量或降低延迟；吞吐和首 token 延迟需单独测量。

### 长会话保持前缀不变：不只是缓存，还关系到推理条目（GPT-6.2 起）

从 GPT-6.2 起（含 GPT-6.3），在会话中途改写历史前缀（如截断旧工具输出、改写早期消息、删除旧轮次），或触发特定模型切换（含降级）、切换终端用户/组织时，Responses API 不仅会断开修改点之后的缓存，还会**移除后续的推理条目（reasoning items）**，可能导致模型重做推理、增加耗时与 token 或降低回答质量。[保持前缀不变](https://developers.openai.com/api/docs/guides/keep-prefix-unchanged)

为避免改写前缀，官方建议按「只追加」方式更新会话配置：

- **调整推理强度或结构化输出格式**：保持顶层 `reasoning.effort`、`text.format` 不变，在 `input` 末尾追加 `configuration_update` 条目。
- **增减可用工具**：保持顶层 `tools` 定义与顺序不变；禁用工具用 `tool_choice: "none"`，限制子集用 `allowed_tools`，中途新增工具用 `developer` 角色的 `additional_tools` 条目（或配合 `defer_loading: true` 按需加载）。[Append-only 管理工具](https://developers.openai.com/api/docs/guides/prompt-caching#manage-tools-with-append-only-updates)
- **上下文压缩**：使用 OpenAI 官方 compaction（`/responses/compact` 或 `context_management`）仍会改变前缀导致首轮少命中缓存，但服务端会保留后续推理条目；自建压缩插在旧轮次之前会丢掉其后的推理条目。
- **WebSocket 与 HTTP 混用带图工具结果**：把 `image.context_compression` 显式统一为 `enabled` 或 `disabled`，避免 `auto` 在两种传输间选出不同配置导致前缀失配。[跨传输工具图片缓存](https://developers.openai.com/api/docs/guides/prompt-caching#tool-image-cache)

### 排查缓存与推理丢失看哪里

| 想确认什么 | 看哪里 | 如何解释 |
| --- | --- | --- |
| 实际读缓存与写缓存量 | `usage.input_tokens_details` 下的 `cached_tokens`、`cache_write_tokens` 与 `cache_write_tokens_details`（内含 `ttl_30m_tokens` / `ttl_12h_tokens`） | 分别对应按缓存读价和两档写价计费的 token；剩余输入为普通输入价。读取折扣与实际延迟分开测。 |
| 为什么比上一轮少命中 | 请求中传 `prompt_cache_options.comparison_response_id`，读响应里的 `prompt_cache_diagnostics` | 按尽最大努力返回首个差异原因（如 `tools_changed`、`input_changed`、`reasoning_effort_changed`、`service_tier_changed`）及估算漏命中 token。仅作诊断，不加载历史、不额外收费。[缓存诊断](https://developers.openai.com/api/docs/guides/prompt-caching/diagnostics) |
| 旧推理条目是否被移除 | 响应中的 `input_transformations` | 查找 `prefix_mismatch` 记录，按条目 `id` 对照先前响应里的推理条目，确认哪次前置修改触发了移除。 |

## 还需要确认什么

- 这页还没有展开不同推理框架如何实现 Prefix Cache。
- 后续可以补充 vLLM PagedAttention、DeepSeek MLA、GQA/MQA 的具体内存计算方式。

## 相关页面

- [[responses-api]]
- [[model-usage-and-gotchas]]
- [[token-usage-and-billing]]
