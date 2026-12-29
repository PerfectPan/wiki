<!--
source: https://martinfowler.com/articles/exploring-gen-ai.html
type: blog
author: Birgitta Böckeler, Naresh Jain, Rachel Laycock, Matteo Vaccari (martinfowler.com)
published: 2025-10-15 to 2026-11-11
fetched: 2026-12-09
note: combined verification record of five 2025-2026 software engineering articles published on martinfowler.com
-->

# martinfowler.com AI 软件工程系列核查记录（2025–2026）

## 访问元信息

本次于 2026-12-09 直接抓取并核对以下 5 篇发表于 `martinfowler.com` 的工程文章（按发布时间排序）：

1. Birgitta Böckeler，[Understanding Spec-Driven-Development: Kiro, spec-kit, and Tessl](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)，2025-10-15
2. Birgitta Böckeler，[Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html)，2026-04-02
3. Naresh Jain，[Are Harnesses Worth the Cost?](https://martinfowler.com/articles/are-harnesses-worth-the-cost.html)，2026-10-13
4. Rachel Laycock（Thoughtworks CTO），[Why are good developers so wary of agentic development?](https://martinfowler.com/rachels-ramblings/good-devs-wary.html)，2026-10-29
5. Matteo Vaccari（Thoughtworks Italia Technical Principal），[Tests as data: ensuring AI-generated code does what we want](https://martinfowler.com/articles/tests-as-data.html)，2026-11-11

## 核查证据

### 1. 规约驱动开发的三层分化与质疑（Birgitta Böckeler，2025-10-15）

- 梳理 Kiro、spec-kit 与 Tessl 三款工具，将 SDD（Spec-Driven Development，规约驱动开发）区分为三个渐进层级：**`spec-first`**（先写规约再生成）、**`spec-anchored`**（后续迭代继续维护规约与代码同步）、**`spec-as-source`**（只编辑规约，代码完全作为生成产物）。
- 文章明确提出多项尚未解决的工程疑问：一套流程能否通吃所有规模任务、审阅大量 Markdown 是否真的优于审阅代码、是否制造“虚假控制感”、功能规约与技术规约如何切分，以及 `spec-anchored` / `spec-as-source` 是否会重蹈早期模型驱动开发的覆辙。

### 2. Harness 工程心智模型（Birgitta Böckeler，2026-04-02）

- 指出工程师对 AI 生成代码存在天然信任屏障——模型输出具有非确定性、缺乏项目上下文、以 token 预测而非真正理解代码。
- 将围绕 Coding Agent 搭建的外围控制体系拆分为两类机制与两种执行方式：
  - **前馈引导（Feedforward guides）**与**反馈检测（Feedback sensors）**；
  - **确定性计算检查（Computational controls）**与**模型推理检查（Inferential controls）**；
  - 按关注维度分为可维护性（Maintainability）、架构适应度（Architecture fitness）与行为（Behaviour）三类 Harness，并强调系统本身的“可套 Harness 程度（Harnessability）”。

### 3. Harness 成本与可靠性的配对实验（Naresh Jain，2026-10-13）

- **实验设置**：构建同一个 Java 后端服务（商品发现 BFF，需联动下游 Order API 与 Kafka，包含 `202` 超时延迟轮询、`429` 重试窗口、`503`/`502` 故障语义及“仅向 Kafka 投递首个可用商品”的选择规则）。所有任务给出非常详尽的书面需求说明；外环以 **178 项独立外部验收测试**全部通过作为“合格”标准。使用 Codex、低推理强度，每个模型对比“无 Harness”与“开发内环配行为 Harness（OpenAPI/AsyncAPI 规范、示例、Mock 依赖与测试技能）”各跑 10 次。
- **直接核对的 10 次均值结果**：

| 模型与条件 | 平均 Token 用量 | 平均自主耗时 | 估算 API 等价成本 | 通过全部 178 项测试的次数 |
| --- | --- | --- | --- | --- |
| `GPT-6 Sol`（旗舰）无 Harness | 1,076,371 | 6 分 51 秒 | ~$0.406 | 10 / 10 |
| `GPT-6 Sol`（旗舰）有 Harness | 11,331,970 | 19 分 53 秒 | ~$2.679 | 10 / 10 |
| `GPT-6 Luna`（低成本）无 Harness | 5,860,736 | 15 分 56 秒 | ~$0.086 | 3 / 10（平均通过 94.8% 单项，卡在 202 延迟超时等边界条件） |
| `GPT-6 Luna`（低成本）有 Harness | 22,933,648 | 35 分 | ~$0.273 | 10 / 10 |

- **作者结论与明确限制**：
  - 对 `GPT-6 Sol`，开发全程运行 Harness 使 token 增加约 10.5 倍、成本增加约 7 倍，未观察到合格率提升；对 `GPT-6 Luna`，Harness 把合格率从 `3/10` 拉升至 `10/10`，且单次成本（`$0.273`）比无 Harness 的 `GPT-6 Sol`（`$0.406`）低约 33%。
  - 核心启示：模型能力变化改变的是**何时运行独立检测**（弱/省钱模型放进开发全程，旗舰模型留作最终独立验收检查），而不是**要不要独立验收**。
  - 明确限制：样本仅覆盖 1 个新建 Java 服务、每组 10 次运行、需求极其详尽；费用未计入前期编写和维护 Harness、接口规范与测试数据的投入，也未在复杂遗留仓库中复现。

### 4. 资深工程师为何对全自动 Agent 开发保持谨慎（Rachel Laycock，2026-10-29）

- 开篇总结（TL;DR）：*"Good developers’ caution about agentic development comes from knowing that built isn’t the same as working in production."*（资深开发者保持谨慎，是因为他们深知“做出来了”不等于“能在生产环境稳定运行”）。
- 指出核心顾虑不是“爱手写代码”或“怕失业”，而是生产级判断与问责：边界是否划对、明年能否演化、故障时会怎样、别的团队能否接手，以及全行业几乎尚未长期运维过完全由 Agent 构建的生产系统。
- 记述 Thoughtworks 欧洲区“一周禁止人手写代码、全由 Agent 实现航空应用”的内部实验：团队大部分时间花在白板前厘清领域边界、排定下一步与制定 Agent 可执行的计划（最终完成约 80%）。

### 5. AI 生成测试的信任失效与“测试即数据”（Matteo Vaccari，2026-11-11）

- 2026 年初访谈某重度使用 AI 编码机构中的 26 名开发者，询问“是否信任测试套件”时，受访者普遍回答“不太信任”——原因在于新需求进来时，Agent 会同时重构业务代码和既有测试代码，让人无法确信旧行为约束仍受保护。
- 提出三点主张：（1）AI 写代码后，人类开发者转变为代码的用户/验收方；（2）人与 AI 之间的核心约定应是用户级验收测试而非实现细节单元测试；（3）把验收约定放进人类可读的**测试数据**而非测试代码中，更容易防止 Coding Agent 擅自改写测试语义。

## 验证记录

- 以上 5 篇文章均通过 `curl` 直接抓取自 `martinfowler.com` 正文页面，逐项核对了作者、发布日期、样本量、实验表格数值与作者自述限制。
- 文中 Matteo Vaccari 转引的外部行业报告数字（如 Faros AI、DX）未经我们回溯原报告核实，因此在综合页中不作二手转引。
