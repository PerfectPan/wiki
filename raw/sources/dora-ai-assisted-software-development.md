<!--
source: https://dora.dev/research/2025/dora-report/
type: report
author: DORA (Google Cloud) / Nathen Harvey
published: 2025-11-25
fetched: 2026-12-09
note: combined verification record for public dora.dev 2025 report pages and 2026 official insight articles (gated full PDF not downloaded)
-->

# DORA AI 辅助软件开发研究核查记录（2025–2026）

## 访问元信息

- **2025 报告官方页**：[State of AI-assisted Software Development 2025](https://dora.dev/research/2025/dora-report/)（Google Cloud DORA；配套着陆页 `https://cloud.google.com/dora`）
- **AI 能力模型官方页**：[DORA AI Capabilities Model](https://dora.dev/research/ai/ai-capabilities-model/)（页面标注最后更新于 2025-11-25）
- **官方公开分析 1**：[Balancing AI tensions: Moving from AI adoption to effective SDLC use](https://dora.dev/insights/balancing-ai-tensions/)（作者：Nathen Harvey，发布于 2026-03-10）
- **官方公开分析 2**：[Finding balance in the era of tokenmaxxing](https://dora.dev/insights/finding-balance-in-the-era-of-tokenmaxxing/)（页面标注最后更新于 2026-06-02）
- **访问与核查日期**：2026-12-09（直接抓取上述四个公开网页）

## 核查证据

### 1. 2025 报告官方总括（`dora.dev/research/2025/dora-report/` 与 `cloud.google.com/dora`）

- **核心结论（原文核对）**：报告指出 AI 在软件开发中的首要角色是**放大器（amplifier）**，会同时放大组织既有的优势与弱点；AI 投入的最大回报并非来自工具本身，而是来自对底层组织系统的投入（*"AI’s primary role is as an amplifier, magnifying an organization’s existing strengths and weaknesses. The greatest returns on AI investment come not from the tools themselves, but from a strategic focus on the underlying organizational system."*）。
- **核心框架**：着陆页明确提出三点结构主张——将 AI 落地视为系统问题而非工具问题；通过 **DORA AI Capabilities Model** 提炼 7 项基础实践以放大正向收益；划分 7 类团队画像（从“和谐高绩效团队”到深陷“历史遗留瓶颈”的团队），并强调价值流管理（VSM，Value Stream Management）以防局部提速演变为下游混乱。

### 2. SDLC 实证权衡与 Google 内部调研（`dora.dev/insights/balancing-ai-tensions/`，2026-03-10）

- **引用 2025 DORA 报告核心指标**：**90%** 的技术从业者已在工作中使用 AI，**超过 80%** 的受访者认为 AI 提升了个人生产力。
- **吞吐与不稳定性并存**：文章明确指出，更高的 AI 采用率与**软件交付吞吐量上升**和**软件交付不稳定性上升**同时相关（*"higher AI adoption is associated with an increase in both software delivery throughput and software delivery instability"*），因为代码生成节省的时间常被重新消耗在审查和验证上。
- **1,110 份 Google 工程师开放反馈（2025 年 Q3）**：
  - 反馈最集中的 4 类活动：代码生成（600+ 条）、信息检索（150+ 条）、代码审查（150+ 条）、测试（150+ 条）；次要活动（各 50+ 条）包括调试、原型制作、创意发散、文档编写、重构与学习。
  - 跨全部 10 类活动同时出现正向收益（提速、弥补知识缺口、降低起步摩擦、样板自动化等）与负向成本（**全部 10 类均出现验证开销与模型编造**，代码生成/审查/测试/学习等场景中出现**技能退化**与**制造技术债**）。

### 3. 反对把 Token 消耗量当绩效指标（`dora.dev/insights/finding-balance-in-the-era-of-tokenmaxxing/`，2026-06-02）

- 针对 2026 年春业界流行的 “tokenmaxxing”（把 AI token 消耗量当成开发者绩效排行榜）现象，DORA 认为公司级总量汇总无意义、个人排行榜有害，会诱发表演式浪费、技术债和开发者倦怠。
- 推荐沿用端到端结果指标，例如标准 DORA 指标、故障解决时间，配合单次被接受变更的成本（cost per accepted change）与代码返工率（code rework rates）来衡量 AI 的真实工程影响。

## 验证记录

- 以上内容均直接抓取自 `dora.dev` 与 `cloud.google.com/dora` 公开页面；2025 完整 PDF 报告与 AI Capabilities Model 完整 PDF 需提交商务表单下载，本次未填写表单下载完整 PDF。
- 因此，本文不直接引用完整 PDF 内部未在公开页面写明的具体细节（例如 7 项能力清单逐条原始措辞或受访者低信任精确百分比），仅引用上述公开页面直接可核验的结论与数字。
