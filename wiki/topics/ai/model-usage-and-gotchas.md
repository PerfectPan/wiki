---
title: 模型使用与常见问题
description: 记录模型使用中的具体问题、处理技巧和适用范围，区分外部经验与自行验证的结果。
type: topic
category: ai
created: 2026-09-15
updated: 2026-12-23
timestamp: 2026-12-23
tags:
  - llm
  - agent
  - gemini
  - claude-code
  - openai
  - cache
  - performance
source_refs:
  - https://github.com/promptfoo/promptfoo
  - https://www.promptfoo.dev/docs/providers/custom-script/
  - raw/sources/2026-09-15-googlecloudtech-gemini-flash.md
  - https://x.com/GoogleCloudTech/article/2099507349828350285
  - https://code.claude.com/docs/en/hooks
  - raw/sources/claude-code-multi-agent-token-audit.md
  - https://code.claude.com/docs/en/prompt-caching
  - https://claude.dev/blog/unhobbling-agent-harnesses/
  - https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5
  - https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra
  - https://developers.openai.com/api/docs/guides/latest-model/gpt-6.3-astra
  - https://developers.openai.com/api/docs/guides/reasoning
  - https://platform.claude.com/docs/en/api/migration-2026-10-21
  - https://ai.google.dev/gemini-api/docs/troubleshooting
  - https://api-docs.deepseek.com/guides/thinking_mode/
  - https://docs.vllm.ai/en/latest/api/vllm/sampling_params/
  - https://openai.com/index/introducing-images-2-6/
  - https://learn.chatgpt.com/docs/image-generation
---

# 模型使用与常见问题

按模型或工具记录实际使用中的问题、可尝试的处理办法和适用范围。外部经验注明来源，亲自验证后再补充结果。

## Gemini

### 用 Read Hook 减少零碎读取和越界重试

**适用范围：这项技巧默认只对 Gemini 启用，其他模型直接跳过。状态：外部经验整理，来源信息已省略，尚未自行复现。**

当 Gemini 连续读取很短的代码片段，或请求超过文件末尾的行号时，可以通过 Read Hook 调整读取行为。先按模型名称判断是否启用，再介入文件读取工具；其他模型是否需要这项调整，应单独验证。

处理分为两步：

- **读取后给提示**：单次读取过短、需要更多上下文时，提示模型扩大范围，或读取较短文件的全文；已经明确目标行时，仍按需读取。提示不强制修改读取范围。
- **读取前处理越界**：起始行超出文件总行数时，把请求调整为文件尾部的一段。这个处理改变了请求位置；采用时应同时告知模型原请求越界、实际返回的行范围，避免误认内容。

扩大读取范围可能减少工具调用，也可能引入无关内容，不宜给所有模型统一套用。具体读取长度按文件和任务选择；尝试时固定其他配置，用相同任务比较耗时和完成质量。

#### 最小实现（Claude Code command hook）

下面是独立整理的 Python 3 示例，不是原始脚本。保存为项目内的 `.claude/hooks/gemini_read.py`。示例只处理 `Read`，仅检查不超过 1 MiB 的普通文本文件；未知模型、异常输入、空文件和读取失败均保持工具原有行为。

`READ_HOOK_MODEL` 是这个示例自定义的环境变量，由启动方填入实际模型名。未设置或不是 Gemini 时不生效；只用于固定 Gemini 的会话，切换模型要同步更新并重启。混合模型子任务需要由宿主逐次传入真实模型，不能共享一个固定值。

```python
import json
import os
import sys
from pathlib import Path


def positive_int(value):
    return type(value) is int and value > 0


def handle(event):
    model = os.environ.get("READ_HOOK_MODEL", "").lower()
    if "gemini" not in model or event.get("tool_name") != "Read":
        return
    args = event.get("tool_input")
    if not isinstance(args, dict):
        return
    phase = event.get("hook_event_name")
    limit = args.get("limit")
    output = {"hookEventName": phase}
    if phase == "PostToolUse" and positive_int(limit) and limit < 200:
        output["additionalContext"] = (
            "需要整体上下文时，建议一次读取 300～500 行或短文件全文；"
            "已明确目标行时继续局部读取。"
        )
    elif phase == "PreToolUse":
        offset = args.get("offset")
        name = args.get("file_path")
        if not positive_int(offset) or not isinstance(name, str) or not name:
            return
        path = Path(name)
        if not path.is_absolute():
            path = Path(event.get("cwd") or os.getcwd()) / path
        if not path.is_file() or path.stat().st_size > 1024 * 1024:
            return
        with path.open("rb") as file:
            content = file.read(1024 * 1024 + 1)
        if len(content) > 1024 * 1024 or b"\x00" in content:
            return
        content.decode("utf-8")
        lines = content.count(b"\n") + int(bool(content) and not content.endswith(b"\n"))
        if lines == 0 or offset <= lines:
            return
        size = limit if positive_int(limit) else 100
        start = max(1, lines - size + 1)
        output["updatedInput"] = {**args, "offset": start, "limit": lines - start + 1}
        output["additionalContext"] = (
            f"原请求起始行 {offset} 超过文件末尾；已调整为第 {start}～{lines} 行。"
            "这是尾部切片，不代表已找到原目标。"
        )
    else:
        return
    return {"hookSpecificOutput": output}


try:
    event = json.load(sys.stdin)
    result = handle(event) if isinstance(event, dict) else None
    if result:
        print(json.dumps(result, ensure_ascii=False))
except (OSError, ValueError, TypeError):
    pass
```

将以下配置合并到 `.claude/settings.local.json` 的现有 `hooks` 中，保留已有条目。启动这个固定 Gemini 会话前，在同一终端设置 `READ_HOOK_MODEL` 为实际模型名；这只控制 Hook 的启用，不会替你配置模型路由。

```json
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "^Read$",
      "hooks": [{
        "type": "command",
        "command": "python3 \"$CLAUDE_PROJECT_DIR/.claude/hooks/gemini_read.py\"",
        "timeout": 5
      }]
    }],
    "PostToolUse": [{
      "matcher": "^Read$",
      "hooks": [{
        "type": "command",
        "command": "python3 \"$CLAUDE_PROJECT_DIR/.claude/hooks/gemini_read.py\"",
        "timeout": 5
      }]
    }]
  }
}
```

输入输出字段依据 [Claude Code Hooks 文档](https://code.claude.com/docs/en/hooks)：修改参数时保留完整输入，额外说明通过 `additionalContext` 交给模型。示例不自动批准工具调用。已用模拟事件验证脚本分支，尚未在真实模型会话中验证效果。

### Flash 负责日常执行，复杂问题及时求助

**适用范围：Google Cloud Tech 以 Gemini Flash 与 Claude 配合为例的使用建议，尚未自行复现。**

让 Gemini Flash 承担查询、检查、按既定方案执行等明确任务；需要复杂规划或风险分析时，再交给擅长深度推理的模型。重点是把 Gemini 的任务、工具和求助方式配清楚。

- **工具保持聚焦**：只提供任务需要的工具，例如读文件、写文件、运行测试，并用明确的 JSON Schema 定义参数。原文举了 3～5 个工具的例子，应理解为减少无关工具，不是固定数量限制。
- **明确怎么求助**：提供类似 `ask_for_help(reason, failed_attempts, context)` 的入口。遇到歧义、不可逆操作或连续失败时，带上原因、已做的尝试和必要上下文交给深度推理模型。涉及不可逆操作时，应在执行前判断是否升级。
- **复杂任务先规划再执行**：让 Claude 分析问题并制定方案，Gemini 按任务执行、汇报结果，再由 Claude 检查是否完成。规划角色按职责提供文档和约束，不必同时授予直接写文件的权限。
- **用实际任务决定分工**：比较完整任务的正确率、耗时和总成本，把重试与模型交接算进去。优先按清楚的任务边界分工，避免只凭第一次输入就自动猜测该用哪个模型。

原文的成本倍数、请求处理比例和“失败两次就升级”都是案例或示例配置，不作为通用保证；实际模型组合和升级条件要用自己的任务验证。

#### 用 Promptfoo 对比 Gemini 与 Claude 的完整任务表现

谷歌文章使用 [Promptfoo](https://github.com/promptfoo/promptfoo) 组织测试，通过 `exec:` 调用 OpenCode，让 Gemini 和 Claude 分别执行相同任务。评测链路是：

```text
Promptfoo（组织用例、收集结果）
  → OpenCode（运行 Agent、调用工具）
    → Gemini / Claude（完成任务）
```

文章选择了“用一句话总结 Git 分支状态”和“设计数据库零停机迁移方案”两个任务。比较的是模型在 OpenCode 中完成任务的表现，结果也受工具、提示和运行环境影响，不是脱离 Agent 的模型能力排名。

Promptfoo 的 [自定义脚本接口](https://www.promptfoo.dev/docs/providers/custom-script/) 可以接入外部命令。文章给出的配置没有质量断言，因此只是建立了对照运行的入口，不能据此认为完成质量已自动验证。复用这个方法时，还要补上：

- **一致的任务环境**：使用相同代码版本、输入与权限；会写文件的任务使用独立工作副本，避免前一次运行影响后一次。
- **任务完成标准**：分支检查应与实际 Git 状态一致；迁移方案应检查兼容、回滚等必要条件，不能只判断是否生成了回答。
- **完整的计量**：确认外部命令如何回传耗时、用量与成本，不假定 `exec:` 会自动获得底层模型的全部指标。

先用少量真实任务找出 Gemini 适合承担的工作，再扩大用例集。文中的两个示例不足以证明所有任务都适合相同分工。

## Claude Code

### Claude 5 这类强模型不需要那么多约束

**适用范围：Anthropic 面向 Claude 5 系列强模型（Opus 5 / 5.5、Fable 5 / 5.2）总结的提示词与 harness（包裹在模型外层的运行环境，负责提示词、工具和执行流程）实践。状态：外部经验整理（依据 Lance Martin 2026-12-08 文章 [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/) 及 [Prompting Claude Opus 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5)），本仓库尚未自行复现。**

早期模型容易出错，往往要靠大量写死的步骤规则、功能单一的专用工具和中途审查来防错。模型能力提高后，保留这些旧约束通常只会增加成本，却不提升准确率；原文把这套做法概括为「去掉多余的限制，给模型留出判断空间」（*getting out of Claude's way*）。其中少在执行中途插手、改在任务结束时验收、尽量给通用工具的思路对其他强模型也有参考价值，但原文的全部实验数据、API 参数和多项行为规则均只针对 Claude 5 系列，未经跨厂商验证，不能当成跨模型通则。

#### 提示词怎么写

- **删掉多余的系统提示词和固定步骤**：面向 Opus 5 和 Fable 5，Claude Code 删掉 80% 以上的系统提示词（含多条写死的步骤规则），内部编程评测未测出效果下降。做法是把写死的规则改为交代目标、原因和完成标准，由模型结合代码库上下文自行判断，不同层级分别怎么精简见 [[wiki/syntheses/ai/claude-5-context-engineering|Claude 5 时代的上下文工程]]。不要求严格按顺序做的任务不硬塞步骤清单，保留下来的规则写明适用条件和原因。
- **不堆砌 `IMPORTANT` / `MUST` / `CRITICAL` 和空泛的谨慎要求**：Claude 5 系列对系统提示词更敏感，堆大写强调词会让模型盲目加力、难以控制轻重；想调节思考和工作深度，应改用 API 的 `effort` 参数（控制模型思考深度的设置）。在 Anthropic 的 44 单客服测试集里，加入「be extra careful on every ticket」（每单都格外小心）后，模型在退款单上多查了一次没人要求的客户退款历史，平均每单成本上升约 11%（1.59¢ 升至 1.77¢）。

#### 过程检查、思考与任务分工

- **改在任务结束时验收，不要每次调工具前都审查**：Opus 4.5 在耗时较长的开发任务中曾需要每阶段检查，Opus 4.6 起改为任务结束时按明确完成标准做一次验收检查，只把具体失败项退回修改并限制重试次数（如 Claude Code 的 `/goal`）。在 44 单测试中，每次调工具前都加一个模型做审查，平均每单成本上升约 89%（1.81¢ 升至 3.42¢），准确率无提升。安全和权限检查仍须留在执行前。
- **去掉模型自查后的多余复查**：Opus 5 起模型会主动核查结果，再固定要求它「再查一遍」只会触发重复调用。同一测试中，要求 Opus 5.5 在退款或升级工单（转交上级处理）后重查订单，平均每单成本上升约 23%（1.59¢ 升至 1.95¢），表现无提升。
- **去掉外加的思考标签和专用思考工具**：Claude 4 起支持在工具调用之间自动边做边想（原生交替思考，interleaved thinking），`<brainstorm>` 思考标签和专门用来打草稿的 `think` 工具大多已没必要。在 Opus 5.5 上，要求在正文写出内部推理过程还可能触发 `reasoning_extraction` 安全检查（用来拦截套取内部推理的规则）导致拒答；需要看思考摘要时，应改读 API 返回的 `thinking` 块（专门输出思考内容的字段）。
- **不强制把任务拆给子 agent**：多个企业部署显示，单个 agent 配合按需加载的 Skills（需要时才载入的任务指南），表现常优于提前按固定角色拆好的多 agent 团队。44 单测试中，强制把核查信息交给专门的子 agent（对照组是提供该子 agent 但不强制调用），平均每单成本上升约 55%（1.63¢ 升至 2.52¢），因为子 agent 查完后主 agent 常会重查同一订单。只需说明什么时候值得分出去做，由模型自己根据是否需要隔离上下文（避免细节占满主对话）来决定拆分。

#### 工具、预算、耗时与问题上报

- **工具设计的三条原则**：原文对怎么给模型配工具给出三条明确原则：
  1. 给模型接口简单的通用工具（例如 shell 或 SQL）。费马大定理形式化证明实验（用代码验证数学证明）中，用 git 和共享 SQL 数据库替代专门写的调度与发消息工具后，早期版 Fable 5.2 自行建表协调 1,000 个 agent，完成更快且输出 token 降为约三分之一。
  2. 避免提供功能重叠的单一用途工具。
  3. 只保留两类专用小工具：一是用来限制权限或操作范围的，二是经过测试确认确实有用的。
- **按模型重新定好并展示 token 预算**：Opus 4.8 及之前默认关闭深度思考（thinking），Opus 5.5 默认始终开启，按老版本设的预算容易偏小。在每轮处理 12 单的班次测试中（展示预算倒计时，但用完不强行中断），6,000 token 下模型临近耗尽时提前停工并写下无人接手的交接笔记，每班次后 5 单解决率仅 41%（18 班次共 90 单中解决 37 单），调到 40,000 token 时达 100%（90/90）。同时应保留固定上限防止失控。
- **告诉模型已经过了多久（elapsed time）**：设有超时却不告诉模型已经耗时多久，模型容易误判剩余时间。Opus 5.5 对已耗时提示响应很灵敏（如附带 `elapsed 340s / 1200s`），能据此安排进度并在多 agent 场景同时并行处理更多任务，外层程序仍须保留真正的超时中止机制。
- **无人值守任务提供问题上报工具**：批处理、评测或后台无人值守任务应提供专门工具，让模型上报任务或环境异常（如缺失文件、失效的密钥或凭据、出错却不返回错误提示的工具）并返回固定确认，避免卡住时原地空转，也便于排查 harness 缺陷（Anthropic 官方 `claude-api` skill 中的 `/claude-api harness-audit` 命令用于检查自定义 agent 的 harness 代码是否残留过时约束，也会检查无人值守任务是否缺这项工具）。

#### 适用范围与数据说明

- **外部实验数据，本仓库未复现**：上述 +89%、+55%、+23%、+11% 及 6,000 与 40,000 token 对照均来自 Anthropic 的 44 单简化版客服测试集（文中明确二次复查实验跑在 Opus 5.5，其余对照图未逐一标明模型型号，预算测试统计 18 班次后 5 单）。系统提示词删 80%+ 来自 Claude Code 内部评测，`/claude-api prompt-audit` 与 `/claude-api harness-audit` 审计命令平均降低成本约 23% 为人为放入 8 类常见坏写法（5 类提示词 + 3 类 harness 反模式）后的示意结果。以上数据本仓库均未复现，仅作参考假设。
- **适用前提与跨模型限制**：减少过程约束的前提是强模型配合明确完成标准和可靠验收（单元测试、校验脚本或明确验收条件），弱模型、轻量模型或早期型号仍需要更多专用小工具、分步引导和中途检查，不能照搬。安全限制、权限检查、不可逆操作前的确认与防失控固定上限不应删去。原文未测试 Gemini 或 GPT 等其他模型，`effort` 参数、thinking 默认开启和正文写推理触发拒答属 Claude 5 系列特定行为，跨模型或升级版本时应用自己的真实任务重新测试为准。

### 叫回闲置的 subagent 会整段重写缓存

**适用范围：Claude Code 用 subagent 分多轮完成任务（实现、复审、修改、rebase）。状态：自行统计一次约一天的多 agent 开发任务的 transcript 验证。**

协调者让写代码的 subagent 交付后等 review，再用 SendMessage 叫回它修问题或 rebase。subagent 的缓存只保留 5 分钟（主会话在订阅额度内是 1 小时），等 review 往往超过 5 分钟，被叫回后的第一次请求要按写入价把整个上下文重写一遍，之后每次请求还要重读这份已经很大的上下文。1M 上下文的模型接近 1M 才自动压缩，subagent 的上下文常涨到 700k～900k，这个问题更明显。

这次任务里，被叫回的后续轮次输入侧花费 $298，比各自第一轮的 $203 还多；缓存过期后的整段重写约占总额 20%。计价方式和统计方法见 [[token-usage-and-billing]]。

处理办法：

- **叫回前先看成本**：从 transcript 取它最后一次请求的上下文大小和时间，判断缓存是否已过期，再比较两种做法。续用约等于剩余请求数 × 当前上下文，缓存已过期时再加一次整段重写；新开约等于剩余请求数 × 新上下文（简报、交接说明、要重读的文件），再加重新熟悉代码的请求。上下文大、缓存已过期、下一步又是一整轮工作时，新开通常便宜几倍；缓存还热的几次请求以内的追问，续用更划算。
- **派发时要交接说明**：预计有后续轮次的任务，要求交付里附上改动、决定和遗留问题，新开的 agent 从这份说明和 diff 接手。
- **控制复审轮次**：只在阻止合入的问题修复后复审，复审只核对这些修复，每轮新开 reviewer。这次任务里有个 reviewer 被同一会话叫回 7 轮，写缓存占它输入花费的一半以上。
- **不急着把 TTL 改成 1 小时**：社区实测把所有 subagent 改成 1 小时后总花费上升 8.6%。按这次的数据估算，全部改成 1 小时净省约 7%，只改 reviewer 约 2%，都不如改用法；确实需要隔一段时间再叫回的 agent，可在它的定义里单独设置 `experimental.cacheTtl`。

## OpenAI（GPT-6.2 / GPT-6.3 与 Codex）

### GPT-6.2 与 GPT-6.3 的提示词写法：定清交付范围，6.3 进一步精简约束

**适用范围：OpenAI GPT-6.2（`gpt-6.2-astra`、`gpt-6.2-sol`）与 GPT-6.3 Astra（`gpt-6.3-astra`）的提示词写法。状态：依据 OpenAI 官方指南整理（[Using GPT-6.2](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra)、[Using GPT-6.3](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.3-astra)，截至 2026-12-23），本仓库尚未自行复现。**

OpenAI 将 `gpt-6.2-astra` 定位在最难的任务，将 `gpt-6.2-sol` 定位在注重性价比的日常与 agent 任务；`gpt-6.3-astra` 是当前旗舰，在同等文本单价（短上下文输入 $8 / 输出 $40 每百万 token）下新增了原生音频理解、按需读帧的视频工具 `video_read`，以及最长 24 小时的 Persistent Reasoning 公开测试版。两代模型在提示词上的官方建议如下：

- **GPT-6.2（Astra / Sol）重点写清交付与边界**：
  - **写作风格与独立可读**：Astra 默认输出偏简洁直接，迁移时先检查旧系统提示词里是否残留「保持简洁」等重复要求。对外起草文档或消息时交代受众与必要背景；长任务里要求最终回复可独立阅读，不把中间推理或子 agent 简写带进正文。
  - **推进与确认条件**：用户意图不清时，模型可能先给计划再停下等确认。无人值守或长任务要明确可验证的交付结果、哪些可逆决定允许模型先假设并继续推进、哪些高风险或超出范围的事项才需停下确认。
  - **编码与前端**：编码任务写清仓库约定与需要保留的调用行为；前端有明确视觉要求时，直接说明图片风格、字体或附设计参考图，再结合渲染结果迭代。
- **GPT-6.3 Astra 补充：逐条删掉宽泛套话，留出独立判断空间**：
  - **精简旧约束**：从现有提示词起步，逐条删除关于格式、代码风格和前端设计的笼统规则（例如应用只需要一行状态更新，就删掉「每次都要附总结和下一步」），只保留应用真正依赖的约定和输出格式，并在相同任务和线上同款推理配置下对照验证。
  - **鼓励基于证据的独立判断**：用户质疑结果时，要求模型按证据评估——推理站得住就坚持，不确定就继续查，错了再指出具体错误并修正，而不是机械顺从。
  - **无人值守任务的验收与局部阻塞处理**：写清自检方式；若方案受阻但并非需求、策略或真实技术依赖所致，允许它在任务范围内换方案继续，仅部分受阻时先完成其余部分并说明未完成项及原因。

### GPT-6.2 / GPT-6.3 接口迁移与参数差异

**适用范围：从早期 OpenAI 模型迁往 GPT-6.2（Astra / Sol），或从 GPT-6.2 Astra 迁往 GPT-6.3 Astra。状态：依据 OpenAI 官方迁移指南与模型文档整理（截至 2026-12-23），本仓库未逐项发请求实测。**

- **工具调用统一用 Responses API**：GPT-6.2 Astra / Sol 虽支持 Chat Completions，但官方文档明确工具调用必须使用 [[responses-api]]。GPT-6.3 指南同样以 Responses API 为主（官方模型页与推理指南未说明 Chat Completions 是否已放开函数调用，按官方建议继续使用 Responses API）。[Using GPT-6.2](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra#migration-quickstart) · [Reasoning](https://developers.openai.com/api/docs/guides/reasoning#reasoning-effort)
- **推理强度与端点限制**：
  - 新接入默认从 `medium` 起步；`gpt-6.2-astra`、`gpt-6.2-sol` 拒绝 `reasoning.effort: "none"`（旧请求用 `none` 或 `minimal` 时迁到 `low`）。
  - `gpt-6.3-astra` 在 Responses API 支持 `low`、`medium`、`high`、`xhigh`、`max`（省略时默认 `medium`）；在 Chat Completions 仅支持前四档，传 `max` 会返回 HTTP 400（`unsupported_value`）。启用 Persistent Reasoning 公开测试版时需省略 `reasoning.effort`。[GPT-6.3 Astra 模型页](https://developers.openai.com/api/docs/models/gpt-6.3-astra) · [Reasoning](https://developers.openai.com/api/docs/guides/reasoning#reasoning-effort)
- **从 GPT-6.2 Astra 升到 GPT-6.3 Astra 的破坏性变更**：
  - **不支持 Pro 模式**：若请求里设了 `reasoning.mode: "pro"`，必须删除 `mode`（Responses 默认走 `standard` 模式）。
  - **不支持 Ultrafast 服务档位**：Responses API 需把 `service_tier: "ultrafast"` 改为 `"fast"` 或省略；Agents API 更新已保存 agent 或现有会话时，**必须在同一次请求里一起改掉服务档位**（已保存 agent 在更新 `model` 时一并将 `service_tier` 改为 `"fast"` 或 `"auto"`，现有会话在更新 `agent.model` 时一并将 `agent.service_tier` 改为 `"fast"` 或 `null`），否则沿用 `"ultrafast"` 会直接失败。[Using GPT-6.3](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.3-astra#gpt-6.3-astra-migration-quickstart)
  - GPT-6.2 Astra / Sol 与 GPT-6.3 Astra 均不支持 Flex 处理（`service_tier: "flex"`）；可接受异步等待的折扣任务改用 Batch API 或 Responses API 后台完成窗口（`2h` / `8h`，公开测试版）。[API Pricing](https://developers.openai.com/api/docs/pricing)
- **不支持的采样与对数概率参数**：GPT-6.2 迁移清单要求 Chat Completions 省略 `temperature`、`top_p`、`logprobs`、`top_logprobs`，Responses 省略 `temperature`、`top_p`、`top_logprobs` 并从 `include` 移除 `message.output_text.logprobs`。GPT-6.3 迁移指南说明沿用 6.2 的大部分 API 设置，未见官方说明恢复这些参数（是否有个别例外尚未在本仓库实测）。
- **固定规则与前缀缓存**：GPT-6.2 及之后（含 GPT-6.3 Astra）会把 Responses API 顶层 `instructions` 拼在 `input` 之后且按未缓存原价计费；需要缓存的固定规则应放到 `input` 开头的 `developer` 消息里。断点规则、计费倍数与 `prefix_mismatch` 排查见 [[kv-cache-vs-request-cache#OpenAI GPT-5.6、6.2 与 6.3 的前缀缓存边界]]。

### Codex 内置生图文档与 Image API 型号需分开核对

**适用范围：在 Codex 中使用内置生图，或通过 Image API 指定图片模型。状态：对照 OpenAI 官方公告与文档整理（截至 2026-12-23），未实测当前 Codex 后端实际路由的快照。**

OpenAI 的 [Images 2.6 发布公告](https://openai.com/index/introducing-images-2-6/) 宣布 Images 2.6 已在 ChatGPT、Codex 和 API 上线，API 提供偏快的 `gpt-image-2.6-flare` 与偏高细节和精细编辑的 `gpt-image-2.6-sunburst`。但截至 2026-12-23，[Codex 生图指南](https://learn.chatgpt.com/docs/image-generation) 在 CLI / IDE 扩展部分仍标注内置生图使用 `gpt-image-2`。

产品公告与客户端文档可能存在同步时间差。如果任务要求明确的型号版本和编辑一致性，不要假定 Codex 内置生图等同于特定快照，应改走 Image API 显式指定 `gpt-image-2.6-sunburst`（按 API token 计费，见 [Sunburst 模型文档](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst)）。

## 跨模型通用注意事项

### 采样温度（temperature）不能按统一习惯传参

**适用范围：跨厂商调用推理模型或新版本 API 时的采样参数配置。状态：依据各厂商官方文档整理（截至 2026-12-23），本仓库未逐一发请求验证。**

`temperature` 控制下一个 token 的采样分布，但新一代推理模型普遍不再开放温度调节，各厂商对传入该字段的处理完全不同：

| 厂商 / 模型或版本 | 传入 `temperature` 的官方行为 | 建议做法 |
| --- | --- | --- |
| OpenAI GPT-6.2（及迁往 GPT-6.3 的默认设置） | 6.2 迁移清单要求省略 `temperature`、`top_p`；6.3 沿用 6.2 设置，未见官方说明恢复。[Using GPT-6.2](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra#migration-quickstart) | 省略采样字段，用 `reasoning.effort` 调推理投入，需要多候选时在提示词里写清差异 |
| Anthropic API `2026-10-21` | 发送 `temperature`、`top_p` 或 `top_k` 一律返回 HTTP 400（即使传默认值 `1.0`）。[Claude API 迁移](https://platform.claude.com/docs/en/api/migration-2026-10-21) | 升级到 `2026-10-21` 时删除这三个字段；旧模型若必须使用非默认值，只能停留在 `2023-06-01` |
| Google Gemini 3.5 Flash / 3.5 Flash-Lite / 3.6–3.8 Flash / Gemini 4 | 范围内取值（`0.0–2.0`）**静默忽略**（HTTP 200，无任何警告）；更早的 Gemini 3 低于默认 `1.0` 可能引发循环或推理退化。[Gemini 故障排查](https://ai.google.dev/gemini-api/docs/troubleshooting) · [Gemini 3 指南](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/get-started-with-gemini-3?hl=en) | 不依赖温度调节；更早的 Gemini 3 保持默认 `1.0` |
| DeepSeek 思考模式 | 不支持 `temperature`、`presence_penalty`、`frequency_penalty`，传入不报错但无效（`top_p` 行为因具体模型而异）。[DeepSeek 思考模式](https://api-docs.deepseek.com/guides/thinking_mode/) | 思考模式下不把温度当作生效参数 |
| vLLM 自托管推理 | `SamplingParams` 仍提供 `temperature` 等采样参数。[vLLM 采样参数](https://docs.vllm.ai/en/latest/api/vllm/sampling_params/) | 按自托管模型本身的要求配置 |

跨厂商网关或封装层不能只看 SDK 类型里有没有 `temperature` 字段就默认透传，应按模型和 API 版本白名单决定是否携带采样参数。

## 相关页面

- [[agent-harness]]
- [[code-agent]]
- [[token-usage-and-billing]]
- [[responses-api]]
- [[kv-cache-vs-request-cache]]
- [[wiki/syntheses/ai/claude-5-context-engineering|Claude 5 时代的上下文工程]]
