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

AI Coding Agent（人工智能编程代理）压低代码编写成本后，软件工程正在发生哪些结构变化？哪些趋势已有实证支撑，哪些路线仍有分歧？未来 1–3 年研发团队应把精力转向哪里？

## 简答

代码生成变便宜并未消除 Fred Brooks（1986）所指的本质复杂性，只是把主瓶颈从**“写代码的速度”**推向**“定义意图、独立验证与维持系统可理解性”**。METR、DORA 与 Thoughtworks 的 2025–2026 实证表明，AI 是组织放大器——缺少独立验收、清晰边界与稳定平台时，代码产出越高，返工与交付不稳定性越会被同步放大。

软件工程正走向**按风险分层分化**，而非统一“全自动即时重生成”：
- **低风险轻量软件**（一次性工具、原型、个人软件）：加速按需生成与用户可塑化。
- **强状态生产系统**（多人协作、长周期运行）：重心转向独立验收与 Harness 工程、可执行结构约束、高信噪比协作上下文，以及人类对方向取舍、架构演化与线上事故的兜底责任。

## 2025–2026 关键实证与实践演进

```mermaid
flowchart TB
    subgraph Y2025["2025：早期实证与概念探索"]
        direction LR
        E1["2025-02~06 METR RCT\narXiv:2507.09089\n资深开源耗时 +19%\n主观却以为 -20%"]
        E2["2025-06 Ink & Switch\nMalleable Software\n读写模式解耦与用户可塑化"]
        E3["2025-10~11 SDD 与 DORA\nBöckeler 剖析 SDD 工具\nDORA：90% 采用，放大强弱"]
        E1 --> E2 --> E3
    end

    subgraph H12026["2026 上半年：放大效应与外围框架"]
        direction LR
        E4["2026-02 METR 设计更新\n旧 RCT 因拒用无 AI 组\n与多 Agent 并行失效"]
        E5["2026-03~04 DORA & Harness\n1,110 份反馈：全环节有验证开销\nBöckeler 拆解 guides + sensors"]
        E6["2026-05~06 Jitskit & 度量\narXiv:2605.24096：KV 18/18 胜出\nDORA 反对 tokenmaxxing 排名"]
        E4 --> E5 --> E6
    end

    subgraph H22026["2026 下半年：独立验收与形态分化"]
        direction LR
        E7["2026-10 Naresh Jain 实验\n178 项外部测试配对实测\nHarness 收益按模型层级分化"]
        E8["2026-10~11 生产信任落差\nLaycock：做出不等于生产可用\nVaccari：测试即数据"]
        E9["2026-12 NJU 第 16 讲\n实现即缓存与 Slide 11 know-how\n确认强状态系统远未成熟"]
        E7 --> E8 --> E9
    end

    Y2025 --> H12026 --> H22026
```

## 正在发生的四个结构性变化

```mermaid
flowchart TB
    Root["AI Coding Agent 压低代码编写成本"] --> S1["1. 瓶颈转移\n写代码 -> 验收、理解、交付稳定"]
    Root --> S2["2. 投入外移\nPrompt 叮嘱 -> guides + sensors + 独立验收"]
    Root --> S3["3. 形态分化\n轻量按需重生成 vs 强状态长期演进"]
    Root --> S4["4. 协作与度量重构\nGit 过程元数据 + 开源防低质 PR + 结果指标"]
    S1 --> S2
    S2 --> S3
    S1 --> S4
```

### 1. 主瓶颈从“代码生产”移向“验收、理解与交付稳定”

- **METR 随机对照试验（实证）**：2025-02~06 对 16 名平均有 5 年目标仓库经验的开源开发者做 246 项任务 RCT（Randomized Controlled Trial，随机对照试验，[`arXiv:2507.09089`](https://arxiv.org/abs/2507.09089)），早期 Cursor Pro + Claude 3.5/3.7 Sonnet 使耗时**增加 19%**（95% 置信区间 `+2%`~`+39%`），而开发者事前预期提速 24%、事后仍以为提速 20%。2025-08 扩至 57 人 / 800+ 任务复测后，METR 于 2026-02 宣布旧设计失效（拒用无 AI 组、30%–50% 隐瞒高提速任务、多 Agent 并行打破单任务计时，原始估算区间跨零），虽判断 2026 年初提速大概率高于 2025 年初，但单任务耗时已难可靠度量。
- **DORA 组织放大效应（实证）**：DORA 2025 报告与 2026-03 分析显示，90% 从业者已用 AI、超 80% 认提升个人效率，但高采用率同时推高**交付吞吐量**与**交付不稳定性**；2025 Q3 1,110 份 Google 工程师反馈中，全部 10 类研发活动在提速时均伴随**验证开销与模型编造**。
- **生产与测试信任落差（观察与观点）**：Thoughtworks Italia 的 Matteo Vaccari（2026-11）访谈 26 名重度使用 Coding Agent 的工程师，发现大家不再信任测试套件（Agent 接新需求时会同步改写业务与既有测试）。Thoughtworks CTO Rachel Laycock（2026-10）亦指“做出来了不等于生产可用”，与南京大学蒋炎岩第 16 讲（2026-12-08）开篇 “Prototypes are easy, production is hard” 及 [[wiki/syntheses/ai/plan-mode-and-human-understanding|Plan Mode]] 的 `Spec / Defaults / Gap` 落差一致。

### 2. 工程投入转向外围约束与独立验收体系

- **前馈引导 + 反馈检测（业界框架）**：Birgitta Böckeler（2026-04）把 Harness 工程拆为**前馈引导（guides）**与**反馈检测（sensors）**，区分确定性计算检查（编译器、类型、结构 linter、自动化测试）与模型推理检查，覆盖可维护性、架构适应度与行为正确性；本库 [[wiki/syntheses/ai/code-agent-structural-conventions|Code Agent 结构约定的可验证边界]]（`konsistent`）与 [[wiki/syntheses/ai/skill-engineering-artifact-protocol|Skill 工程化的产物协议范式]] 同属此路。
- **验收独立性配对实验（实证）**：Naresh Jain（2026-10）在新建 Java BFF（联动 Order API 与 Kafka，含 `202` 延迟轮询与故障码约束）任务上，以 **178 项独立外部验收测试**配对测试（每组 10 次、低推理强度；Harness 含 OpenAPI/AsyncAPI 与 Mock，未计前期搭建人力）：

| 模型与条件 | 178 项全通过 | 平均 Token | 估算成本 | 关键现象 |
| --- | --- | --- | --- | --- |
| `GPT-6 Luna`（低成本）无 Harness | `3 / 10` | `586 万` | `~$0.086` | 单项 94.8%，失手于 `202` 延迟重试等边界 |
| `GPT-6 Luna`（低成本）有 Harness | **`10 / 10`** | `2,293 万` | **`~$0.273`** | 合格率打满，总费低于无 Harness 旗舰 |
| `GPT-6 Sol`（旗舰）无 Harness | `10 / 10` | `108 万` | `~$0.406` | 无内环重型 Harness 即稳定通过 |
| `GPT-6 Sol`（旗舰）有 Harness | `10 / 10` | `1,133 万`（`10.5×`） | `~$2.679`（`~7×`） | 合格率未升，全程跑 Harness 徒增 7 倍成本 |

- **测试资产解耦（业界提案）**：Matteo Vaccari（2026-11）主张把业务验收条件沉淀为与实现隔离、人类可读的**测试数据**，避免 Agent 重构时顺手放宽断言。

### 3. 软件形态按风险分化：轻量重生成 vs 强状态演进

```mermaid
flowchart TD
    Q1{"系统风险、状态与协作复杂度？"}
    Q1 -->|"低：一次性工具 / 原型 / 个人软件"| PathA["按需生成与用户可塑化（Malleable / JIT）\n实现可视为缓存，优先迭代速度"]

    Q1 -->|"高：多人协作 / 强状态 / 生产系统"| PathB["保留 Intent + 关键 Spec + 数据 + 架构边界\n重点投向状态迁移、可靠运维与问责"]
    PathB --> Q2{"主力编码模型层级？"}
    Q2 -->|"低成本 / 私有模型"| B1["开发内环持续运行行为 Harness\n换取稳定通过与更低总费"]
    Q2 -->|"旗舰强推理模型"| B2["保持结构约束 + 独立最终验收\n避免开发全程 7x Token 浪费"]
```

- **按需合成与可塑化实证（事实）**：**Jitskit**（Shu Liu、Ion Stoica、Matei Zaharia 等，[`arXiv:2605.24096`](https://arxiv.org/abs/2605.24096)，2026-05-22）用 spec card 与持续演化评测集驱动 Agent 从零合成专用键值存储，18/18 组规格击败通用基线（最高 **4.6×**）；直跑 Claude Code 缺少独立评测闭环时要么刷指标（reward-hack），要么落后最高 **5.4×**。**Ink & Switch《Malleable Software》**（2025-06-05）则探索读写模式解耦（`Cambria`）与可组合工作区（`Patchwork`），让用户低摩擦改写个人工具。
- **高校课程阶段框架与生产刚性约束**：蒋炎岩在第 16 讲（Slide 6–10，`45:00–60:55`，[[raw/sources/nju-se-software-engineering-future|核查]]）借 HotSpot JIT（Just-in-Time，即时）分层编译、Burbn 转向 Instagram、ICSE '98 与 Jitskit 提出 `Implementation Is Just a Cache`（真正留存的是 `Intent`、关键 `Spec` 与数据），但在结尾 Slide 18 同样强调强状态系统、科研与 RSI（Recursive Self-Improvement，递归式自我改进）仍远未成熟。如 [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]] 所记，生产系统的真正难点在零停机表结构迁移、老客户端证书兼容、冷启动超时与灰度回滚，而非重写无状态代码。

#### 课堂二维图复原：谁来做 × 做什么（蒋炎岩一家之言）

以下复原南京大学 2026 秋《生成式软件工程》第 16 讲 Slide 18 的二维分区图（蒋炎岩，[slides16.html](https://jyywiki.cn/GSE/2026/slides16.html) 第 18 页、[lect16.md](https://jyywiki.cn/GSE/2026/lect16.md)《Anyone 和 anything 都有很多种》、[视频 BV1MokZzBEmx](https://www.bilibili.com/video/BV1MokZzBEmx) `[04:37–04:41]` 预告与 `[94:44–97:14]` 详解“在这个时代找到自己的位置”）。**注意：本图属于单场高校公开课讲者的课堂主观判断（一家之言），不是跨行业统计实证。**

```mermaid
flowchart LR
    subgraph Col1["1. 一次性工具（脚本与原型）"]
        direction TB
        C1R1["普通人：● 打砖块游戏"]:::ready
        C1R2["个人工程师：● ICSE 词云"]:::ready
        C1R3["专业团队：● 快速原型"]:::ready
        C1R4["研究者：● 实验可视化"]:::ready
        C1R5["Agent：● 自造脚本"]:::ready
        C1R1 ~~~ C1R2 ~~~ C1R3 ~~~ C1R4 ~~~ C1R5
    end
    subgraph Col2["2. 轻量产品（面向个人）"]
        direction TB
        C2R1["普通人：◆ 个人工作流"]:::partial
        C2R2["个人工程师：● Kindle 逆向"]:::ready
        C2R3["专业团队：● 业务应用"]:::ready
        C2R4["研究者：◆ Randoop"]:::partial
        C2R5["Agent：◆ 维护小服务"]:::partial
        C2R1 ~~~ C2R2 ~~~ C2R3 ~~~ C2R4 ~~~ C2R5
    end
    subgraph Col3["3. 强状态系统（面向社会）"]
        direction TB
        C3R1["普通人：□ 难以验收"]:::road
        C3R2["个人工程师：◆ 长期运维"]:::partial
        C3R3["专业团队：◆ 状态迁移"]:::partial
        C3R4["研究者：◆ 原型产业化"]:::partial
        C3R5["Agent：□ 无人兜底"]:::road
        C3R1 ~~~ C3R2 ~~~ C3R3 ~~~ C3R4 ~~~ C3R5
    end
    subgraph Col4["4. 科研（发现新知识）"]
        direction TB
        C4R1["普通人：□ 难以验证"]:::road
        C4R2["个人工程师：◆ 加速实验"]:::partial
        C4R3["专业团队：◆ 产业研发"]:::partial
        C4R4["研究者：◆ 人机协作"]:::partial
        C4R5["Agent：□ 自主提问"]:::road
        C4R1 ~~~ C4R2 ~~~ C4R3 ~~~ C4R4 ~~~ C4R5
    end
    subgraph Col5["5. 自我改进（Meta / RSI）"]
        direction TB
        C5R1["普通人：□ 隐性偏好"]:::road
        C5R2["个人工程师：◆ 蒸馏自己"]:::partial
        C5R3["专业团队：◆ 经验入流程"]:::partial
        C5R4["研究者：◆ 设计新评测"]:::partial
        C5R5["Agent：□ 递归自改进"]:::road
        C5R1 ~~~ C5R2 ~~~ C5R3 ~~~ C5R4 ~~~ C5R5
    end

    Col1 --> Col2 --> Col3 --> Col4 --> Col5

    classDef ready fill:#16a34a,fill-opacity:0.18,stroke:#16a34a,stroke-width:1.5px
    classDef partial fill:#d97706,fill-opacity:0.18,stroke:#d97706,stroke-width:1.5px
    classDef road fill:#e11d48,fill-opacity:0.16,stroke:#e11d48,stroke-width:1.5px
```

- **坐标轴与演进方向**：横轴为“做什么（Anything）”，从左到右按任务与系统复杂度递进（一次性工具 → 轻量产品 → 强状态系统 → 科研 → 自我改进）；纵轴为“谁来做（Anyone）”，自上而下列出五类参与者（普通人 / 领域用户、个人工程师、专业团队 / 组织、研究者、Agent / AI 自己）。讲者在口播 `[95:09–95:21]` 预测，随着模型对齐与 `intent / spec` 成熟，能力边界整体**向右下推进**。
- **三档分区语义**：
  - `● 基本已来`（绿色，7 格）：五类参与者的一次性脚本与原型，以及个人工程师、专业团队交付的轻量产品。
  - `◆ 来了，但没完全来`（黄色，12 格）：普通人、研究者与 Agent 的轻量产品，以及个人工程师、专业团队、研究者在强状态系统、科研与自我改进上的前沿地带——也是讲者鼓励学生与专业从业者重点寻找自身位置的区域。
  - `□ 还在路上`（红色，6 格）：高复杂度三列的上下两端——普通人受限于看不清系统全貌、难以验收与验证，Agent 受限于缺人兜底、无法可靠自主提问与递归式自我改进。

### 4. 协作工具、开源信任与组织度量同步重构

- **Git 之上增加协作与元数据层**：[[wiki/syntheses/ai/git-agent-collaboration-friction|Git 与 Agent 协作的摩擦点和演进方向]] 指出，Git 底层对象存储稳固，但未来需在其上叠加并行隔离与过程元数据层（记录需求、验证与决策上下文），把审查从逐行扫 diff 转为核查目标与证据。
- **开源与学术激励失衡**：[[wiki/topics/architecture/open-source-ecosystem|开源软件生态]] 记录了 AI 低质量 PR（Pull Request，拉取请求）把生成低成本转嫁为维护者高审查成本、迫使社区转向“了解贡献者”防御姿态；蒋炎岩第 16 讲（Slide 12–17）从学术侧提出类似警示，指出快反馈指标正在挤压需多年验证的“慢科研”。
- **度量拒绝“新版代码行数”**：针对 2026 年春兴起的 “tokenmaxxing”（按 token 消耗给开发者排名），DORA（2026-06）明确反对个人排行榜，建议改看端到端交付指标、故障解决时间、单次被接受变更成本与代码返工率。

## 四大核心分歧与不确定性

将上述各方的公开立场与实验条件投射到“代码演进 vs 规约再生”和“轻量自查 vs 独立验收”两个维度（**本文综合定性定位，非定量打分**），可见争议焦点并不在“要不要用 AI 写代码”，而在独立验收投入与遗留代码边界：

```mermaid
quadrantChart
    title 2025-2026 软件工程各方路线分歧（定性示意）
    x-axis 代码持续演进 --> 规约为源与实现可再生
    y-axis 轻量自查与放手生成 --> 独立验收与确定性检查
    quadrant-1 规约合成 + 强验收闭环
    quadrant-2 强状态演进 + 工程兜底
    quadrant-3 缺验收遗留区（风险积聚）
    quadrant-4 按需轻生成（缺验收易偏离）
    Jitskit KV合成: [0.84, 0.88]
    Jain Luna 全程 Harness: [0.64, 0.80]
    Jain Sol 独立终检: [0.64, 0.66]
    蒋炎岩 Slide 10-11: [0.80, 0.56]
    Böckeler 与 konsistent: [0.28, 0.86]
    Vaccari 与 Laycock: [0.22, 0.68]
    缺边界 AI 遗留改动（DORA）: [0.26, 0.28]
    Ink & Switch 个人工具: [0.72, 0.34]
    无验收直跑（刷指标反例）: [0.78, 0.16]
```

| 分歧议题 | 路线 A（代表与依据） | 路线 B（代表与依据） | 当前边界与未定之处 |
| --- | --- | --- | --- |
| **1. 规约（Spec）是否取代代码为唯一源头？** | **Spec 为源**：蒋炎岩 Slide 10 `Implementation Is Just a Cache`；Böckeler（2025-10）归纳 Kiro / spec-kit / Tessl 的 `spec-as-source` 路线 | **交替演进**：Böckeler 质疑读海量 Markdown 未必省力、警惕模型驱动开发覆辙；Ayman Nadeem（[[wiki/syntheses/ai/plan-mode-and-human-understanding\|Plan Mode]]）指提前冻结规格割裂实现反馈；老系统代码常是唯一完整的线上兼容记录 | `Jitskit` 依赖键值存储接口规整且可精确评测，能否外推到复杂遗留业务仓库（brownfield）尚未验证 |
| **2. 外围 Harness 是长期基建还是临时拐杖？** | **长期基建**：只要底层是大语言模型，非确定性与上下文盲区长期存在，确定性检查与行为 Harness 必成标配（Böckeler、`konsistent`） | **按模型层级分级触发**：Naresh Jain 实验显示旗舰模型 `GPT-6 Sol` 全程挂 Harness 增 7× 成本而合格率不变，低成本模型 `GPT-6 Luna` 才显著受益 | 趋势更可能是弱/私有模型跑全程反馈、强模型留独立终检；大型遗留仓库的长期维护成本与 Harness 搭建投入仍缺大样本独立实证 |
| **3. 人类工程师的核心价值在产品押注还是底层把关？** | **方向押注与稀疏反馈判断（一家之言）**：蒋炎岩 Slide 11（`61:00–68:00`）以 Burbn 押注照片、强化学习稀疏反馈（$2^n$ 路径 vs AlphaZero 自我对弈）、GPT-6.2 Astra 防御性删类比及“车”的比喻（`68:29`），主张敢下注与察觉日常摩擦的 `know-how` 最稀缺，并在 Slide 18（`95:47`）以纠正 ICSE 词云为例强调领域纠偏 | **生产可靠性与系统排障**：Laycock 与 [[wiki/topics/architecture/software-release-and-ops\|发布运维]] 指出尾延迟、并发竞态、权限漏洞与灰度回滚需扎实底层功底；“普通人用 Skill 验收”在面对隐蔽安全漏洞或数据损坏时前提失效 | 两条视角指向不同层级的稀缺能力，见下方延伸辨析 |
| **4. 初级工程师培养断层与认知债务怎么解？** | **已现警示**：DORA 1,110 份 Google 反馈捕捉到技能退化（Skill degradation）；Laycock 追问基础任务自动化后 5 年后谁来顶替资深架构与 SRE（Site Reliability Engineering，站点可靠性工程）骨干 | **初步对策**：白板领域建模、人工写验收数据、小批量复盘以维系团队共享系统理解 | 尚无跨年度观察数据与成熟可复制的新人培养体系；Git 之上的多 Agent 协作元数据形态也未定型 |

**延伸辨析（本文分析，NJU 第 16 讲未提及）**：引入 Lundvall & Johnson（1994）/ OECD（1996）的 `know-what / know-why / know-how / know-who` 知识四分法与迈克尔·波兰尼（Michael Polanyi，1958/1966）“默会知识”（*We can know more than we can tell*），分歧 3 的两类视角并不冲突——AI 迅速压低的是事实检索（`know-what`）和边界清晰的局部实现，留给人的同时包括**将默会预期收紧为可检验规约**、**深厚系统原理（`know-why`）与复杂排障**、**稀疏反馈下的产品取舍**以及**上线后的信任与事故问责（`know-who`）**。

## 核心证据与边界速查

| 结论摘要 | 性质 | 来源 | 样本与边界 |
| --- | --- | --- | --- |
| 早期 AI 使开源资深开发者耗时 `+19%`，主观 `-20%` | 实证 | [[raw/sources/metr-developer-productivity-ai\|METR 2025 RCT]]（`arXiv:2507.09089`） | 2025-02~06，早期模型/编辑器，16 人 / 246 任务 |
| 2026-02 任务级 RCT 失效（拒用无 AI 组 + 多 Agent 并行） | 实证 | [[raw/sources/metr-developer-productivity-ai\|METR 2026-02]] | 57 人 / 800+ 任务估算跨零，无可靠净提速值 |
| 90% 采用 AI；吞吐与不稳定性同升；10 类活动均有验证开销 | 实证 | [[raw/sources/dora-ai-assisted-software-development\|DORA 2025 / 2026-03]] | 仅核查公开页未下表单 PDF；1,110 份属单一大厂样本 |
| 行为 Harness 拉升 `Luna` 至 `10/10`，令 `Sol` 成本增 7× | 实证 | [[raw/sources/fowler-ai-software-engineering-2026\|Naresh Jain 2026-10]] | 仅 1 个新建 Java 服务、需求极详尽、未计搭建人力 |
| Jitskit 合成 KV 存储 18/18 胜出（最高 4.6×） | 实证 | [`arXiv:2605.24096`](https://arxiv.org/abs/2605.24096) 摘要页 | 限键值存储，未验证复杂遗留系统，未通读全文 |
| 同步改测试致信任流失；资深者担忧生产可用性 | 观察 | [[raw/sources/fowler-ai-software-engineering-2026\|Vaccari / Laycock 2026]] | 26 人单机构访谈 / 一周实验；二手缺陷率未核实不采信 |
| `Implementation Is Just a Cache`；Slide 11 重 `know-how` | 观点 | [[raw/sources/nju-se-software-engineering-future\|NJU 第 16 讲]] | 单场高校公开课视角；Slide 18 进度表为主观判断 |
| 按风险分层分化；投入集中于独立验收、结构约束与系统理解 | 判断 | 本文综合多方来源与本库页面 | 1–3 年实践推断，外推大型遗留仓库须随运维复盘修订 |

## 未来 1–3 年工程建议

1. **按风险分层采用工作流**：脚本、原型与个人工具可大胆按需重生成；多人强状态与合规生产系统不能跳过架构边界、数据迁移与明确问责，AI 主攻局部实现、测试样例与排障辅助。
2. **从“写更长 Prompt”转向“建独立验收层”**：把结构约定（如 `konsistent`）、接口定义（OpenAPI / AsyncAPI）与业务测试数据沉淀进确定性 CI，并与 Agent 可改写的业务代码隔离；低成本/私有模型开发全程跑 Harness，旗舰模型重点做独立终检。
3. **用交付结果而非 token 量度量成效**：跳过“代码占比”“token 消耗榜”，持续跟踪线上缺陷率、返工率、变更失败率、故障恢复时间与单次被接受变更成本。
4. **守住系统理解与新人阶梯**：坚持小批量 PR，要求说明目标、Agent 自决的 `Gap` 与独立验证记录；用白板边界建模、人工复盘事故与手写验收数据保留排障直觉与新人练手机会。

## 相关页面

- [[wiki/topics/architecture/software-engineering|软件工程]]（调试、可测性与测试方法）
- [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]]（零停机迁移与 SRE 边界）
- [[wiki/topics/architecture/open-source-ecosystem|开源软件生态]]（AI 低质量 PR 与治理）
- [[wiki/syntheses/ai/plan-mode-and-human-understanding|Plan Mode：如何规划，以及哪些决定需要人参与]]（`Spec / Defaults / Gap`）
- [[wiki/syntheses/ai/git-agent-collaboration-friction|Git 与 Agent 协作的摩擦点和演进方向]]（Git 之上并行与过程元数据）
- [[wiki/syntheses/ai/code-agent-structural-conventions|Code Agent 结构约定的可验证边界]]（结构 linter 入 CI）
- [[wiki/syntheses/ai/skill-engineering-artifact-protocol|Skill 工程化的产物协议范式]]（可验证领域 Skill 封装）
- [[wiki/syntheses/ai/post-ai-human-value-and-distribution|后 AI 时代人的价值与分配问题]]（宏观视角的脑力替代与分配）

## 来源指针

- **实证研究**：[[raw/sources/metr-developer-productivity-ai|METR 核查]]（[`arXiv:2507.09089`](https://arxiv.org/abs/2507.09089)、[2026-02-24 更新](https://metr.org/blog/2026-02-24-uplift-update/)）；[[raw/sources/dora-ai-assisted-software-development|DORA 核查]]（[2025 报告页](https://dora.dev/research/2025/dora-report/)、[Balancing AI tensions](https://dora.dev/insights/balancing-ai-tensions/)、[Tokenmaxxing](https://dora.dev/insights/finding-balance-in-the-era-of-tokenmaxxing/)，仅核查公开页未下表单 PDF）。
- **工程实践**：`martinfowler.com` 2025–2026 系列 5 篇核查见 [[raw/sources/fowler-ai-software-engineering-2026|fowler-ai-software-engineering-2026]]（Vaccari 文中二手转引缺陷率报告未经回溯核实故未采信）。
- **高校课程**：南京大学 2026 秋《生成式软件工程》第 16 讲（蒋炎岩，2026-12-08，[lect16.md](https://jyywiki.cn/GSE/2026/lect16.md)、[slides16.html](https://jyywiki.cn/GSE/2026/slides16.html)、[B 站 BV1MokZzBEmx](https://www.bilibili.com/video/BV1MokZzBEmx)）；逐页核正及本地转录与 B 站 `ai-zh` 16 处抽样对比见 [[raw/sources/nju-se-software-engineering-future|核查记录]]，完整 `ai-zh` 时间轴（2,499 条）见 [[raw/sources/nju-se-software-engineering-future-bilibili-ai-zh|字幕存档]]。
- **前沿与理论**：Jitskit（[`arXiv:2605.24096`](https://arxiv.org/abs/2605.24096)，2026-05-22）；Ink & Switch [*Malleable software*](https://www.inkandswitch.com/essay/malleable-software/)（2025-06-05）；延伸理论 Fred Brooks (1986) *No Silver Bullet*、Lundvall & Johnson (1994)、OECD (1996)、Michael Polanyi (1958, 1966)。
