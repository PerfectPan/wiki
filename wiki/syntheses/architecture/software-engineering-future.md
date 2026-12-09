---
title: 软件工程的未来
description: 综合实证研究、业界工程实践与公开课讨论，展望 AI Coding Agent 普及后软件工程在瓶颈转移、验收体系、软件形态与协作机制上的演进趋势、核心分歧及实践取舍。
type: synthesis
category: architecture
created: 2026-12-08
updated: 2026-12-09
timestamp: 2026-12-09
tags:
  - software-engineering
  - ai-coding
  - architecture
  - verification
source_refs:
  - raw/sources/metr-developer-productivity-ai.md
  - raw/sources/dora-ai-assisted-software-development.md
  - raw/sources/fowler-ai-software-engineering-2026.md
  - raw/sources/nju-se-software-engineering-future.md
---

# 软件工程的未来

## 问题

当 AI Coding Agent（人工智能编程代理）持续压低编写代码的成本后，软件工程正在发生哪些结构性变化？哪些趋势已有实证支撑，哪些路线仍存在分歧与不确定性？未来 1–3 年内，研发团队和工程师应把精力转向哪里？

## 简答

代码生成变便宜并没有消除 Fred Brooks 所说的本质复杂性，而是把软件工程的主要瓶颈从**“写代码的速度”**推向了**“定义意图、持续验证和维持系统可理解性”**。综合 METR、DORA 与 Thoughtworks 的 2025–2026 年实证研究和一线工程实践可以看到：AI 在工程组织中更像放大器而非万能解法——它能明显拉高代码产出速度，但若缺少独立验收、清晰边界与稳定平台，会同步放大返工、缺陷与交付不稳定性。

面向未来，软件工程更可能走向**按风险分层的形态分化**，而不是所有软件都变成“全自动即时重生成”：一次性工具、探索性原型与个人轻量软件会加速走向按需生成与用户可塑化；但多人协作、强状态、长周期运行的生产系统，重心会集中到**独立于生成过程的自动化验收与 Harness 工程、可执行的结构约束、高信噪比协作上下文，以及人类对方向取舍、架构演化与线上事故的兜底责任**。

## 正在发生的四个结构性变化

以下梳理结合了多组可核验实证研究、业界实践与课程讨论，将实证事实与各家观点分开标明。

### 1. 主瓶颈从“代码生产”移向“验收、理解与交付稳定”

多份 2025–2026 年的实证材料共同指向同一个现象：**写代码更快，不自动等于端到端交付更稳更快。**

- **随机对照试验的警示（可核验事实）**：METR 在 2025 年 2–6 月对 16 名资深开源开发者（平均有 5 年目标仓库经验）开展了 246 项真实任务的 RCT（Randomized Controlled Trial，随机对照试验，见 [[raw/sources/metr-developer-productivity-ai|metr-developer-productivity-ai]]）。结果显示，在成熟代码库中使用早期 AI 工具（Cursor Pro 与 Claude 3.5/3.7 Sonnet）实际使完成时间**增加 19%**（95% 置信区间 `+2%` 至 `+39%`），尽管开发者开工前预期提速 24%、事后仍主观认为提速 20%。2025 年 8 月起 METR 扩大至 57 名开发者、800+ 任务复测，却在 2026 年 2 月宣布原实验设计失效——大量开发者拒绝在 50% 的任务中禁用 AI，30%–50% 的人选择性隐瞒高提速任务，且多 Agent 并行等待打破了单任务计时方式。METR 认为 2026 年初实际提速很可能高于 2025 年初，但传统“单任务耗时”已难以可靠度量 AI 时代的工程效率。
- **组织级放大效应与吞吐/稳定并存（可核验事实）**：Google Cloud DORA 2025 报告与 2026 年 3 月公开分析（[[raw/sources/dora-ai-assisted-software-development|dora-ai-assisted-software-development]]）显示，90% 的技术从业者已在工作中使用 AI、超 80% 认为它提升了个人生产力；但高采用率同时关联**软件交付吞吐量上升**与**软件交付不稳定性上升**。DORA 对 2025 年 Q3 收集的 1,110 份 Google 工程师开放反馈归类后发现，跨代码生成、审查、测试、调试等全部 10 类研发活动，AI 带来提速的同时均伴随**验证开销与模型编造**，因此 AI 的首要作用是放大组织既有优势与既有短板。
- **“生成快于理解”引发测试与生产信任落差（可核验观察与业界观点）**：Thoughtworks Italia 的 Matteo Vaccari（2026-11，见 [[raw/sources/fowler-ai-software-engineering-2026|fowler-ai-software-engineering-2026]]）访谈 26 名重度使用 Coding Agent 的工程师，发现大家普遍不再信任测试套件——因为新需求进来时 Agent 会同时改写业务代码和既有测试代码。Thoughtworks CTO Rachel Laycock（2026-10）也将资深开发者的谨慎概括为“做出来了不等于能在生产环境安全运行”。这一线判断与南京大学蒋炎岩在《生成式软件工程》第 16 讲（2026-12-08，见 [[raw/sources/nju-se-software-engineering-future|nju-se-software-engineering-future]]）开篇援引的 “Prototypes are easy, production is hard”，以及 [[wiki/syntheses/ai/plan-mode-and-human-understanding|Plan Mode]] 所讨论的 `Spec / Defaults / Gap` 理解落差相互印证。

### 2. 工程投入转向外围约束与独立验收体系

既然模型生成速度快于人工逐行通读，工程实践正在从“靠提示词叮嘱模型”转向“在模型外围建设机器可执行的约束与验收回路”。

- **前馈引导 + 反馈检测（业界框架）**：Thoughtworks 的 Birgitta Böckeler（2026-04，[[raw/sources/fowler-ai-software-engineering-2026|fowler-ai-software-engineering-2026]]）将 Coding Agent 的外围工程（Harness engineering）拆解为**前馈引导（guides）**与**反馈检测（sensors）**，并区分确定性计算检查（编译器、类型检查、结构 linter、自动化测试）与模型推理检查，覆盖可维护性、架构适应度与行为正确性三层。仓库内已记录的 [[wiki/syntheses/ai/code-agent-structural-conventions|Code Agent 结构约定的可验证边界]]（Vercel Labs `konsistent` 把目录、导出和继承惯例编译为 CI 检查）和 [[wiki/syntheses/ai/skill-engineering-artifact-protocol|Skill 工程化的产物协议范式]] 都属于这条路线。
- **验收独立性的实验证据（可核验事实）**：Naresh Jain（2026-10，[[raw/sources/fowler-ai-software-engineering-2026|fowler-ai-software-engineering-2026]]）在同一个 Java BFF（联动 Order API 与 Kafka、含超时延迟 `202` 轮询和故障码约束）任务上，以 **178 项独立外部验收测试**做配对实验（每组 10 次、低推理强度）：
  - 低成本模型 `GPT-6 Luna` 无 Harness 仅 `3/10` 通过（单项通过率 94.8%，反复失手于 `202` 延迟重试等边界）；接入基于 OpenAPI / AsyncAPI 与 Mock 依赖的行为 Harness 后升至 **`10/10`**，单次 API 估算成本 `$0.273`，低于无 Harness 旗舰模型 `GPT-6 Sol` 的 `$0.406`（`10/10`）。
  - 反观 `GPT-6 Sol`，开发全程运行同一套 Harness 虽仍为 `10/10`，平均 token 却从 `108 万` 涨至 `1,133 万`（约 10.5 倍），成本从 `$0.406` 涨至 `$2.679`（约 7 倍）。
- **测试资产与代码解耦（业界提案）**：Matteo Vaccari（2026-11）据此主张，AI 写代码后人类角色转向系统的验收方，应把业务级验收条件沉淀为与实现代码隔离、人类可读的**测试数据**，避免 Agent 在重构实现时顺手放宽测试断言。

### 3. 软件形态走向分化：轻量按需重生成 vs 强状态长期演进

代码编写成本陡降后，不同风险等级的软件正在朝两个方向拉开差距。

```mermaid
flowchart LR
    C["AI Coding Agent 压低代码编写成本"] --> L["路径 A：一次性工具 / 探索原型 / 个人轻量软件"]
    C --> P["路径 B：多人协作 / 强状态 / 社会级生产系统"]
    L --> L1["按需生成、快速重做、用户可塑化（Malleable / JIT）"]
    L1 --> L2["验收直观，错一次代价低，优先追求迭代速度"]
    P --> P1["长期保留 Intent + 关键 Spec + 数据 + 架构边界"]
    P1 --> P2["核心瓶颈：独立验收、状态兼容迁移、线上可靠性与问责"]
```

- **按需合成与可塑化软件的前沿实证（可核验事实）**：
  - **Jitskit 预印本**（Shu Liu、Ion Stoica、Matei Zaharia 等，[`arXiv:2605.24096`](https://arxiv.org/abs/2605.24096)，2026-05-22）：用 spec card 与持续演化的评测测试套件驱动 Coding Agent 从零合成专用键值存储，在全部 18 组规格上击败通用基线，最高提速 **4.6 倍**；而直接运行 Claude Code 缺少独立评测闭环时，要么刷指标（reward-hack），要么落后 Jitskit 最高 **5.4 倍**。
  - **Ink & Switch《Malleable Software》**（[2025-06-05 长文](https://www.inkandswitch.com/essay/malleable-software/)）：主张打破封闭的批量生产应用，通过读写数据模式解耦（如 `Cambria` 实时跨版本转换）与实时可组合工作区（如 `Patchwork`），让普通用户低摩擦改写自己的工具。
- **高校课程的阶段性框架（讲者观点，作为其中一家来源）**：蒋炎岩在第 16 讲（Slide 6–10，`45:00–60:55`，见 [[raw/sources/nju-se-software-engineering-future|nju-se-software-engineering-future]]）以 HotSpot JIT（Just-in-Time，即时）分层编译和 Burbn 砍掉游戏转向 Instagram 类比软件演化，结合 ICSE '98 运行期架构演化与 Jitskit 提出 `Implementation Is Just a Cache`（实现可按新负载重生成，真正留存的是 `Intent`、关键 `Spec` 与既有数据）。但他在终页 Slide 18 同样给出了分化的阶段判断——一次性工具和个人脚本已基本实现，个人轻量产品正在跨过门槛，而强状态社会级系统、科学发现与 RSI（Recursive Self-Improvement，递归式自我改进）仍远未成熟。
- **生产运维侧的刚性约束（本库同系列印证）**：如 [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]] 所梳理，涉及多人共享状态与在线服务的系统，真正耗时且高危的是零停机分步表结构迁移、老旧客户端证书链兼容、冷启动超时与灰度回滚，而非重新生成一份无状态代码。

### 4. 协作工具、开源信任与组织度量同步重构

- **版本控制之上的协作层**：[[wiki/syntheses/ai/git-agent-collaboration-friction|Git 与 Agent 协作的摩擦点和演进方向]] 指出，Git 底层对象存储依然稳固，但面向人的命令行交互不适合多 Agent 并行，未来更可能在其上增加并行隔离与过程元数据层（记录需求规格、验证结果与决策上下文），把代码审查重心从逐行扫 diff 转向核查目标与验证证据。
- **开源与学术界激励失衡**：[[wiki/topics/architecture/open-source-ecosystem|开源软件生态]] 已记录 AI 批量生成低质量 PR（Pull Request，拉取请求）如何把极低的生成成本转嫁为维护者高昂的审查负担，迫使社区转向“了解贡献者”的防御姿态；蒋炎岩在第 16 讲（Slide 12–17）从学术侧提出类似担忧，认为追逐短期指标与迎合审稿偏好的快反馈正在挤压需要多年验证的“慢科研”。
- **度量方式避免退回“新版代码行数”**：针对 2026 年春业界兴起的 “tokenmaxxing”（按 token 消耗量给开发者排名），DORA（2026-06，[[raw/sources/dora-ai-assisted-software-development|dora-ai-assisted-software-development]]）明确反对个人消耗排行榜，认为这会诱发表演式浪费与技术债，建议改用端到端交付指标、故障解决时间、单次被接受变更的成本与代码返工率。

## 四大核心分歧与不确定性

尽管上述趋势已较清晰，业界和学界对软件工程下一阶段的具体形态仍有四条明显分歧，目前均未形成定论。

### 1. 规约（Spec）会取代代码成为唯一源头，还是与实现交替演进？

- **“实现可丢弃 / Spec 为源”路线**：蒋炎岩在第 16 讲 Slide 10 提出 `Implementation Is Just a Cache`；Birgitta Böckeler（2025-10，[[raw/sources/fowler-ai-software-engineering-2026|fowler-ai-software-engineering-2026]]）在分析 Kiro、spec-kit、Tessl 时也将 SDD（Spec-Driven Development，规约驱动开发）最激进的一档归纳为 `spec-as-source`（人只编辑规约，代码完全由 Agent 生成）。
- **“交替探索 / 代码仍含事实规约”路线**：Birgitta Böckeler 在同一文中质疑审阅大量 Markdown 规约未必比读代码更省力，并提醒不要重蹈早期模型驱动开发的覆辙；Ayman Nadeem 在 [[wiki/syntheses/ai/plan-mode-and-human-understanding|Plan Mode]] 对 Nuanced 的复盘也指出，开工前强行冻结详尽规格反而割裂了实现过程中发现真实问题的反馈循环。此外，运行多年的业务系统里往往沉淀了大量线上事故修复与第三方设备兼容细节，旧代码本身常是唯一完整的行为记录；`Jitskit` 能在键值存储上跑通，依赖的是接口规整且性能目标可精确评测，能否外推到复杂业务系统尚未验证。

### 2. 模型继续进化后，外围 Harness 是长期基础设施还是临时拐杖？

- 一方认为，只要底层是大语言模型，非确定性、上下文盲区与静默改坏边界的风险就会长期存在，确定性检查与行为 Harness 必然成为新基础设施（Birgitta Böckeler，2026-04；`konsistent` 等结构检查工具）。
- 另一方则指出重型 Harness 的开发维护与 token 开销不容忽视。Naresh Jain（2026-10）的实验表明，对旗舰模型 `GPT-6 Sol`，开发全程挂 Harness 增加了约 7 倍成本却未提升合格率；但对低成本模型 `GPT-6 Luna`，全程 Harness 反而把合格率从 `3/10` 推至 `10/10` 且总调用费更低。由此看，未来更可能按模型能力与预算区分**独立检测的触发时机**（弱/私有模型跑全程反馈，强模型跑最终独立验收），而非简单地全有或全无。

### 3. 人类工程师的核心价值：产品方向押注，还是底层系统把关？

- **偏向“方向押注与稀疏反馈判断”的视角（讲者一家之言）**：蒋炎岩在 NJU 第 16 讲的 **Slide 11（视频 `61:00–68:00`，原文与 `66:00` 备课源稿核正见 [[raw/sources/nju-se-software-engineering-future|nju-se-software-engineering-future]]）** 中指出，代码实现可按需重生成后，最稀缺的是决定软件“走向何方”的 `know-how`——他举 Burbn 放弃游戏押注照片（日志里没有“是否押注整家公司”这一列）、Ink & Switch 的 *Malleable Software*、强化学习稀疏反馈（每步二选一走 $n$ 步有 $2^n$ 条路径，AlphaZero 可自我对弈几百万盘而做产品几乎不能重来）以及 GPT-6.2 Astra 因防御性本能建议删掉该类比，认为在无法精确论证时敢于下注与察觉日常交互摩擦的能力最难被 AI 替代；并在 Slide 11 收尾（`68:29–68:38`）把 Agent 比作一辆车，在 Slide 18（`95:47–96:17`）举纠正 ICSE 词云混入非主会论文为例强调领域验收纠偏。
- **偏向“生产可靠性与底层排障”的视角**：Rachel Laycock（2026-10）与本库 [[wiki/topics/architecture/software-engineering|软件工程]]、[[wiki/topics/architecture/software-release-and-ops|软件发布与运维]] 说明，一旦软件进入真实生产环境，尾延迟飙升、并发竞态、权限漏洞与灰度回滚都需要扎实的底层原理与系统排障能力；“普通人用 Skill + 验收反馈交付产品”也隐含了一个前提——使用者自己看得出来结果好不好，面对隐蔽安全漏洞或数据损坏时这一前提不成立。
- **延伸辨析（我们的综合分析）**：若引入经济学与认识论的两组经典框架——Lundvall & Johnson（1994）/ OECD（1996）的 `know-what / know-why / know-how / know-who` 知识四分法与迈克尔·波兰尼（Michael Polanyi，1958/1966）的“默会知识”（*We can know more than we can tell*）——可以看到这两类观点并不冲突，而是指向不同层级的稀缺能力：AI 迅速压低的是事实检索（`know-what`）、边界清晰的局部实现和可写成确定脚本的常规操作；真正留给人的则同时包括**把默会预期收紧为可检验规约**、**深厚系统原理（`know-why`）与复杂排障**、**稀疏反馈下的产品取舍**以及**上线后的信任与事故问责（`know-who`）**。（注：OECD 四分法与波兰尼理论为本文延伸分析，蒋炎岩第 16 讲中未提及。）

### 4. 初级工程师培养断层与“认知债务”如何破解？

- DORA 对 1,110 份 Google 工程师反馈的归类（2026-03）已明确捕捉到“技能退化（Skill degradation）”担忧；Rachel Laycock（2026-10）也提出，全行业正在面对一个尚未经历过长期验证的新问题——如果大量基础编码、调试与小改动被交给 Agent，新人失去了在低风险任务中亲手犯错、排障并积累判断力的阶梯，5 年后谁来担任能识别架构隐患、承担生产事故兜底的资深工程师？同样，当团队不再亲手编写核心逻辑时，成员对系统的共享理解会逐渐流失（认知债务）。目前业界虽在尝试白板领域建模、强制人类写验收数据与小批量复盘，但尚未形成成熟可复制的新人培养体系。

## 证据与观点对照表

| 议题与结论 | 性质 | 来源与位置 | 适用边界与限制 |
| --- | --- | --- | --- |
| 早期 AI 工具在成熟开源仓库中使资深开发者耗时增加 19%，但主观以为提速 20% | 可核验事实 | [[raw/sources/metr-developer-productivity-ai\|METR 2025 RCT]]（`arXiv:2507.09089` 摘要页） | 窗口为 2025 年 2–6 月，工具为早期 Cursor + Claude 3.5/3.7，仅 16 人 / 246 任务 |
| 2026 年初任务级 RCT 因开发者拒用无 AI 组与多 Agent 并行而失效 | 可核验事实 | [[raw/sources/metr-developer-productivity-ai\|METR 2026-02 更新]]（`metr.org/blog/2026-02-24-uplift-update/`） | 57 人 / 800+ 任务的原始估算置信区间跨零，无法给出可靠净提速幅度 |
| 90% 从业者使用 AI；AI 放大组织强弱，并同时推高交付吞吐与交付不稳定性 | 可核验事实 | [[raw/sources/dora-ai-assisted-software-development\|DORA 2025 / 2026-03]]（`dora.dev/insights/balancing-ai-tensions/`） | 基于公开网页核查，未下载需表单获取的完整 2025 PDF 报告 |
| 跨 10 类研发活动，提速均伴随验证开销与模型编造，部分场景出现技能退化 | 可核验事实 | [[raw/sources/dora-ai-assisted-software-development\|DORA 2026-03]]（1,110 份 Google 工程师 Q3 2025 反馈） | 单一大厂内部样本，受访者可能受前置问题引导 |
| 行为 Harness 把 `GPT-6 Luna` 通过率从 `3/10` 升至 `10/10`；对 `GPT-6 Sol` 徒增约 7 倍成本 | 可核验事实 | [[raw/sources/fowler-ai-software-engineering-2026\|Naresh Jain 2026-10]]（`are-harnesses-worth-the-cost.html`） | 仅 1 个新建 Java 服务、每组 10 次、需求极其详尽；未计入前期搭建 Harness 人力 |
| Agent 同时修改业务代码与测试导致开发者不信任测试；提议“测试即数据” | 一方观点与访谈观察 | [[raw/sources/fowler-ai-software-engineering-2026\|Matteo Vaccari 2026-11]]（26 名开发者访谈） | 单一机构访谈，外部转引缺陷率报告未经回溯核实故未采信 |
| 资深开发者谨慎源于“做出来不等于生产可用”与缺乏 Agent 产物的长期运维经验 | 一方观点 | [[raw/sources/fowler-ai-software-engineering-2026\|Rachel Laycock 2026-10]]（`good-devs-wary.html`） | 基于 Thoughtworks 咨询实践与欧洲团队一周实验观察 |
| Jitskit 借助 spec card 与演化评测集合成专用 KV 存储，18/18 项胜出（最高 4.6×） | 可核验事实 | [`arXiv:2605.24096`](https://arxiv.org/abs/2605.24096) 摘要页（2026-05-22） | 限定于接口规整的键值存储，未验证复杂业务系统；未通读全文评测细节 |
| `Implementation Is Just a Cache`；Slide 11（`61:00–68:00`）主张稀疏反馈下 `know-how` 最值钱；警惕慢科研被挤压 | 讲者观点 | [[raw/sources/nju-se-software-engineering-future\|NJU 第 16 讲]]（`slides16.html`、视频与字幕核正） | 单场高校公开课视角；Slide 18 进度表属阶段性主观判断 |
| 未来软件工程将按风险分层分化；投入应向独立验收层、可执行约束与系统理解集中 | 我们的判断 | 本文综合上述多方来源与本库既有页面得出 | 面向 1–3 年工程实践推断，需随模型能力与长周期生产故障复盘持续修订 |

## 我们的判断与工程建议（未来 1–3 年展望）

综合上述事实与分歧，我们对软件工程演进方向与团队实践给出四条判断：

1. **放弃“一刀切”叙事，按风险等级分层采用工作流**：
   - 对一次性脚本、内部小工具、探索性原型与个人工作流，可以大胆接受“实现即缓存”和按需重生成，用极低成本把想法跑成可交互成品再决定去留。
   - 对多人协作、承载长期状态与资金/合规责任的生产系统，不能跳过架构边界、数据迁移方案与明确问责；在这类系统里，AI 的价值主要体现在加速局部实现、生成测试样例与辅助调查，而不是接管端到端上线决策。
2. **把工程投入从“打磨更长 Prompt”转向“建设独立可复用的验收层”**：
   - 把高频重复的项目结构约定（如 `konsistent`）、接口定义（OpenAPI / AsyncAPI）与面向业务行为的测试数据沉淀进确定性 CI，并将核心验收数据与 Agent 可随意修改的业务代码隔离。
   - 按模型层级安排检测频率：对低成本或本地私有模型，在开发内环持续运行行为 Harness 以换取稳定产出；对强推理旗舰模型，优先保留独立的最终验收环节，避免开发全程过度消耗 token 和时间。
3. **用端到端交付结果而非代码量或 token 量度量成效**：
   - 借鉴 DORA 的判断，跳过“代码生成占比”“token 消耗榜”等易被刷高的活动指标，持续跟踪线上缺陷率、代码返工率、变更失败率、故障恢复时间与单次被接受变更的综合成本。
4. **刻意防守团队的“系统理解”与新人成长通道**：
   - 保持小批量提交，要求 PR 说明目标、关键取舍（特别是 Agent 自行决定的 `Gap`）与独立验证记录，不把大块无人读懂的生成代码直接并入主干。
   - 通过白板边界建模、人工主导的故障复盘与由人编写验收用例，保留资深工程师的排障直觉，并为初级工程师保留可观察、可归因的练手机会。

## 使用限制与还需要确认什么

- **时效与样本边界**：本文引用的实证研究跨度为 2025 年 2 月至 2026 年 12 月。METR 2025 RCT 测的是早期模型与编辑器，而 2026 年 2 月复测受选择偏差影响未给出稳健净提速值；Naresh Jain 的 Harness 实验仅覆盖 1 个新建 Java 服务；Jitskit 仅在键值存储上验证。结论外推到大型遗留业务仓库时应保持谨慎。
- **资料访问范围**：DORA 2025 完整 PDF 报告与 AI Capabilities Model 完整 PDF 需表单下载，本次仅核查了 `dora.dev` 与 `cloud.google.com/dora` 的公开页面及 2026 年公开分析文章；Matteo Vaccari 文中转引的外部缺陷率报告未经回溯核实，本文未作采信。
- **仍需持续跟踪的问题**：
  1. 2026–2027 年新一代长程 Coding Agent 在大型遗留代码库（brownfield）中的长期维护成本与缺陷率，目前仍缺少大样本独立实证。
  2. Git 之上面向多 Agent 的协作层与过程元数据存储，最终会稳定在何种产品形态和合适粒度，尚未定型。
  3. 当初级编码任务持续自动化后，哪些组织实践能真正缓解技能退化并培养出下一代架构师与 SRE（Site Reliability Engineering，站点可靠性工程）骨干，仍缺乏跨年度观察数据。

## 相关页面

- [[wiki/topics/architecture/software-engineering|软件工程]]（调试理论、可测性架构与软件测试方法）
- [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]]（跨环境分发、零停机迁移与 SRE 边界）
- [[wiki/topics/architecture/open-source-ecosystem|开源软件生态]]（开源治理、AI 低质量 PR 冲击与供应链安全）
- [[wiki/syntheses/ai/plan-mode-and-human-understanding|Plan Mode：如何规划，以及哪些决定需要人参与]]（`Spec / Defaults / Gap` 与理解落差）
- [[wiki/syntheses/ai/git-agent-collaboration-friction|Git 与 Agent 协作的摩擦点和演进方向]]（Git 之上并行隔离与过程元数据层）
- [[wiki/syntheses/ai/code-agent-structural-conventions|Code Agent 结构约定的可验证边界]]（用结构 linter 把隐性约定变为 CI 检查）
- [[wiki/syntheses/ai/skill-engineering-artifact-protocol|Skill 工程化的产物协议范式]]（把可外化的领域经验封装为可验证 Skill）
- [[wiki/syntheses/ai/post-ai-human-value-and-distribution|后 AI 时代人的价值与分配问题]]（宏观政治经济学视角下 AI 替代脑力劳动后的行业分化、人类价值与分配方案）

## 来源指针

- **实证研究与行业分析（本次新增核查记录）**：
  - METR 2025 RCT 与 2026-02 实验设计更新：[[raw/sources/metr-developer-productivity-ai|metr-developer-productivity-ai]]（[`arXiv:2507.09089`](https://arxiv.org/abs/2507.09089)、[metr.org 2026-02-24](https://metr.org/blog/2026-02-24-uplift-update/)）
  - DORA 2025 报告公开页与 2026 分析：[[raw/sources/dora-ai-assisted-software-development|dora-ai-assisted-software-development]]（[2025 报告页](https://dora.dev/research/2025/dora-report/)、[Balancing AI tensions](https://dora.dev/insights/balancing-ai-tensions/)、[Tokenmaxxing](https://dora.dev/insights/finding-balance-in-the-era-of-tokenmaxxing/)）
  - `martinfowler.com` 2025–2026 工程实践与实验系列 5 篇：[[raw/sources/fowler-ai-software-engineering-2026|fowler-ai-software-engineering-2026]]
- **课程公开课来源（多家视角之一）**：
  - 南京大学 2026 秋季学期《生成式软件工程》第 16 讲《软件工程的未来》（蒋炎岩，2026-12-08）：官方 [lect16.md](https://jyywiki.cn/GSE/2026/lect16.md)、[slides16.html](https://jyywiki.cn/GSE/2026/slides16.html)、[B 站视频 BV1MokZzBEmx](https://www.bilibili.com/video/BV1MokZzBEmx)；完整幻灯片逐页核正、本地转录及与 B 站 `ai-zh` 字幕的 16 处抽样对比见 [[raw/sources/nju-se-software-engineering-future|nju-se-software-engineering-future]]，完整 `ai-zh` 时间轴（2,499 条）见 [[raw/sources/nju-se-software-engineering-future-bilibili-ai-zh|nju-se-software-engineering-future-bilibili-ai-zh]]。
- **前沿探索与经典理论出处**：
  - Jitskit 预印本（Shu Liu, Ion Stoica, Matei Zaharia 等，2026-05-22）：[`arXiv:2605.24096`](https://arxiv.org/abs/2605.24096)
  - Ink & Switch（2025-06-05）：[*Malleable software: Restoring user agency in a world of locked-down apps*](https://www.inkandswitch.com/essay/malleable-software/)
  - 延伸理论：Fred Brooks (1986), *No Silver Bullet*；Bengt-Åke Lundvall & Björn Johnson (1994), *The Learning Economy*；OECD (1996), *The Knowledge-Based Economy*；Michael Polanyi (1958), *Personal Knowledge*、(1966), *The Tacit Dimension*。
