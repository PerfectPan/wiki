---
title: 软件工程的未来
description: 围绕南京大学《生成式软件工程》第 16 讲的核心讨论，结合站内工程实践页面，梳理 AI Coding Agent 普及后软件工程在复杂性边界、运行期演化、能力进度与慢科研上的核心观点与现实限制。
type: synthesis
category: architecture
created: 2026-12-08
updated: 2026-12-11
timestamp: 2026-12-11
tags:
  - software-engineering
  - ai-coding
  - architecture
  - verification
source_refs:
  - raw/sources/nju-se-software-engineering-future.md
  - https://jyywiki.cn/GSE/2026/lect16.md
  - https://www.bilibili.com/video/BV1MokZzBEmx
---

# 软件工程的未来

## 问题

AI Coding Agent（人工智能编程代理）压低代码编写成本后，软件工程的核心难题转移到了哪里？模块抽象、软件演化方式和学术研究节奏会发生什么变化？在“人人都能做软件”的愿景下，不同人群与不同复杂度的系统分别处在什么阶段？

## 简答

本页以南京大学 2026 秋《生成式软件工程》第 16 讲（蒋炎岩，2026-12-08，[讲义](https://jyywiki.cn/GSE/2026/lect16.md)、[18 页幻灯片](https://jyywiki.cn/GSE/2026/slides16.html)、[B 站视频 BV1MokZzBEmx](https://www.bilibili.com/video/BV1MokZzBEmx)；逐页核正与字幕对照见 [[raw/sources/nju-se-software-engineering-future|核查记录]] 与 [[raw/sources/nju-se-software-engineering-future-bilibili-ai-zh|字幕存档]]）为主要讨论框架——**注意：课堂判断属于单场公开课讲者的一家之言，并非跨行业统计实证**——并结合本库既有工程页面归纳核心取舍：

- **写代码变便宜没有消除本质复杂性**：讲者援引 Fred Brooks（1986）*No Silver Bullet* 指出，核心难点落在 `Intent（意图）` 到 `Spec（规约）` 的产品取舍、与人类有限注意力对齐的模块抽象，以及上线后的可靠验收。
- **软件形态按风险与复杂度分化**：
  - **一次性工具与轻量个人软件**：正向按需生成和“实现即缓存”演进，出错可重做，重点在于明确需求与直观看懂验收结果。
  - **多人协作与强状态生产系统**：仍远未成熟，真正需要长期保留和投入的是架构边界、既有数据与兼容迁移、独立自动化验收，以及专业团队对线上故障的兜底责任。

## 写代码变便宜后，难题去了哪里

![手绘示意图：代码生成变便宜后，复杂性与产品取舍留在 Intent 到 Spec 之间，模块边界与验收反馈决定原型能否变成日常产品](../../../raw/assets/software-engineering-intent-spec-gap.svg)

1. **原型容易，生产难（讲者 Slide 1、Slide 5，`[00:34–04:41]`、`[30:40–40:35]`）**：
   - 讲者援引马斯克的 “Prototypes are easy, production is hard”，指出 “Anyone can build anything” 的时代来了、但没完全来。
   - **课堂实例与数据**：讲者用 DeepSeek Harness 为孩子生成「圆团电子宠物」，输出 **66,780 tokens**（包含喂食、上厕所、睡觉、跳舞、洗澡、逗一逗 6 个按钮），几分钟就跑出可演示原型，但二维样式粗糙、未完全听从交互指令；团队日常敢用 YOLO mode，前提是背后有 GitLab 远端仓库与备份兜底，最坏也能恢复。
   - **日常场景缺的常不是代码，而是可验收、可负责的安排**：讲者举了三个身边的例子——「饭卡余额不足自动充 **20 元**」在第一次演示里，“每次不足就充”和“一天自动充一次，以后先问我”表现完全相同，要到晚饭再次余额不足时差异才显出来；报告现场幻灯片还要手翻、不能直接把手机变成翻页笔和激光笔；考试仍要按约每 **30 人**配一位监考老师，而不是用录播教室和视觉模型全自动监考并处置违纪。
2. **本质复杂性与 `Intent → Spec` 取舍（讲者 Slide 2–3，`[05:14–22:21]`）**：
   - 讲者援引 Fred Brooks（1986）*No Silver Bullet*，认为软件是“复杂性的容器”，编写代码再便宜，问题本身的本质复杂性还在。
   - 讲者以 **1997 年万代初代拓麻歌子（Tamagotchi）**（吃饱了、心情也好，却还在叫你，该陪它玩还是训它一顿）和自己备最后一节课时“尽可能全面”的取舍（每个方向讲五分钟，还是挑案例把几个方向串起来）为例，说明软件在无数方向上都可以做得更好，朝哪走、做到什么程度停下来，藏在意图（`Intent`）与可检验规约（`Spec`）之间。这与本库 [[wiki/syntheses/ai/plan-mode-and-human-understanding|Plan Mode]] 讨论的 `Spec / Defaults / Gap` 理解落差一致。
3. **代码交给 Agent 维护时，为什么还要抽象与验收（讲者 Slide 4，`[23:09–30:40]`）**：
   - 讲者指出，“干活”成本降下来后，借助 `模型（skills）+ 验收反馈`，普通人也能做出产品（例如挑几封真实邮件测试账单、催办与误分类，反复纠偏养出日常工具；相关封装方法见本库 [[wiki/syntheses/ai/skill-engineering-artifact-protocol|Skill 工程化的产物协议范式]]）。
   - 针对“如果以后长期读改代码的都是 Agent，还需要按人类好懂的方式拆模块吗，还是干脆让 Agent 自己扶屎山”这一发问，讲者的判断是**仍需与人类对齐的抽象和模块边界**：人脑的上下文窗口有限，模块与接口用来说明哪部分能换、哪些状态必须留下、改动会牵动哪里、出事从哪查起；放弃抽象，本质上就是放弃与人类对齐。
   - **本文评注（适用前提）**：`模型（skills）+ 验收反馈` 能闭环，隐含前提是使用者自己看得出来结果好坏（邮件分类、电子宠物、词云脚本都满足这一条件）。一旦进入普通人看不出好坏的领域（例如越权漏洞、并发竞态、隐蔽的数据损坏），缺少专业验收能力会把带缺陷原型直接当成可靠产品。

## 软件像 JIT 一样生长与“实现即缓存”

![手绘示意图：从 HotSpot JIT 分层编译、产品 MVP 迭代到运行期架构演化与 Jitskit 实现重生成，下方对照轻量软件与强状态系统的不同边界](../../../raw/assets/software-engineering-jit-cache-loop.svg)

1. **从 JIT 编译器到产品 MVP 的同一套循环（讲者 Slide 6–8，`[40:35–52:12]`）**：
   - 讲者借 **OpenJDK HotSpot JIT（Just-in-Time，即时编译）**说明“先跑起来再按热点优化”的思路（Slide 6 援引 [HotSpot 编译策略源码](https://github.com/openjdk/jdk/blob/master/src/hotspot/share/compiler/compilationPolicy.cpp)）：解释器相当于免费附送的 profiler（统计方法调用和循环回边）→ 第 3 层 C1 快速编译并继续收集分支频率与接收者类型 → 第 4 层 C2 对热点做重度优化；当优化依赖的假设失效时，可以退回解释执行。
   - 软件产品一直按同一套循环生长：先交付 MVP（Minimum Viable Product，最小可行产品），真实用户行为就是第一份 profile。讲者举了两个案例——**2004 年 Thefacebook** 从“哈佛学生查同校同课同学”的极小功能切入；Instagram 的前身 **Burbn**（Slide 8 援引联合创始人 [Mike Krieger 访谈](https://nextbigideaclub.com/magazine/conversation-do-fewer-things-better-instagram-co-founder-mike-krieger-on-simplicity-and-success/10579/amp/)）原本有签到、游戏、发照片，团队观察到游戏几乎没人玩，发照片最多的人却肯先去别的软件修图再回来发，还有人在演出现场急着等照片上传，于是砍掉游戏、专注“让照片更好看”和“赶快发完回去看演出”，下一版功能反而更少。
2. **运行期演化与 `Implementation Is Just a Cache`（讲者 Slide 9–10，`[52:44–60:55]`）**：
   - 讲者 Slide 9 援引 **Oreizy 等人（ICSE '98）**[*Architecture-Based Runtime Software Evolution*](https://www.cs.cmu.edu/~garlan/17811/Readings/oreizy-icse98.pdf)：1998 年研究者在运行中的货运调度系统上，通过查询运行期架构模型找到组件连接器，动态接入路线规划组件，而不是打一次性脆性补丁。这说明清晰的架构模型可以成为自动化修改软件的依据。
   - 在 Slide 10，讲者进一步提出 **`Implementation Is Just a Cache`**（实现只是缓存）：如果重新生成一份实现的成本足够低，真正要长期留下的是 **`Intent`、关键 `Spec`、验收测试与既有数据**。讲者现场援引 Ion Stoica 等人 2026 年 5 月预印本 **Jitskit**（[*The Time is Here for Just-in-Time Systems*](https://arxiv.org/abs/2605.24096)）：论文选取接口简单的键值存储（`put` / `get`），用规格卡（spec card）写明读写比例、可用内存、断电持久性等约束，让 Agent 生成专用实现并用测试结果反复修改；当读写比例变化或假设失效时可以重新生成实现，但之前答应用户的断电持久性仍须可验收，已有数据也必须带过去。
3. **真正稀缺的判断力与生产边界（讲者 Slide 11，`[61:00–68:36]`；一家之言与评注）**：
   - **讲者观点（Slide 11）**：实现便宜后，最值钱的是决定软件“走向何方”的 **`know-how`**（讲者在此链接 Ink & Switch 的 [*Malleable Software*](https://www.inkandswitch.com/malleable-software/)，并在 `[63:04]` 借“软件应当可重塑”强调主动挑战日常交互摩擦）。Burbn 的使用记录只能告诉你谁在发照片，日志里没有一列叫“把整家公司押在照片上”；这类判断带有赌博意味，用强化学习的话说就是**反馈信号极为稀疏**——每一步若有两种选择，走 $n$ 步就有 $2^n$ 条路径，讲者援引 [AlphaZero](https://deepmind.google/blog/alphazero-shedding-new-light-on-chess-shogi-and-go/) 可以自我对弈几百万盘，而做产品的人无法把同一家公司重来几百万次。讲者同时提到，备课时 **GPT-6.2 Astra** 的防御性本能建议删掉这个类比，而他认为人类社会的许多进步恰恰来自当时无法精确论证的“赌博”；在 `[68:29]`，他把 Agent 比作“车”，工程师要靠 `know-how` 当好驾驶员，并在 `[95:47]` 以自己发现并纠正 Agent 做 ICSE 词云时误混入非主轨 companion 论文为例，强调领域纠偏。
   - **本文评注（生产系统的刚性边界）**：上述“实现即缓存”与方向押注属于讲者一家之言，更契合接口规整、试错成本低的场景（一次性工具、早期原型或接口简单的键值存储）。进入多人共享、持续在线的强状态生产系统后，正如本课程前序页面 [[wiki/topics/architecture/software-engineering|软件工程]]（差分测试与状态引擎解耦）与 [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]]（零停机表结构迁移、老客户端证书链兼容、冷启动超时与灰度回滚）所记，真正高风险的难点不在重写无状态代码，而在数据一致性、底层排障、守住架构边界与事故问责——方向押注和底层工程把关是互补关系，后者并未被替代。此外，大模型在开放决策上的保守倾向，也与训练目标和现实环境缺乏低成本重放模拟器有关，不宜简单归结为 AI 永远无法处理不确定性。

## 课堂二维分区图复原：谁来做 × 做什么（蒋炎岩一家之言）

以下复原南京大学 2026 秋《生成式软件工程》第 16 讲 Slide 18 的二维分区图（`slides16.html` 第 18 页、`lect16.md`《Anyone 和 anything 都有很多种》、视频 `[04:37–04:41]` 预告与 `[94:44–97:14]` 详解“在这个时代找到自己的位置”）。**注意：本图属于单场高校公开课讲者的课堂主观判断（一家之言），不是跨行业统计实证。**

![手绘示意图：NJU 生成式软件工程第 16 讲 Slide 18 二维分区图，纵轴为五类参与者，横轴为五档任务复杂度，用绿、琥珀、珊瑚三色标注 25 格的阶段判断并指向右下演进方向](../../../raw/assets/software-engineering-anyone-anything.svg)

- **坐标轴与演进方向**：横轴为“做什么（Anything）”，从左到右按任务与系统复杂度递进（一次性工具 → 轻量产品 → 强状态系统 → 科研 → 自我改进）；纵轴为“谁来做（Anyone）”，自上而下列出五类参与者（普通人 / 领域用户、个人工程师、专业团队 / 组织、研究者、Agent / AI 自己）。讲者在口播 `[95:09–95:21]` 预测，随着模型对齐与 `intent / spec` 成熟，能力边界整体**向右下推进**。
- **三档分区与课堂实例**：
  - `● 基本已来`（绿色，7 格）：五类参与者的一次性脚本与原型（如普通人许愿打砖块、个人工程师几分钟搭出 ICSE 词云），以及个人工程师（如讲者 `[95:50]` 提到的逆向 Kindle 生成产品设计报告）、专业团队交付的轻量产品。
  - `◆ 来了，但没完全来`（琥珀色，12 格）：普通人（靠验收反馈改进邮件、统分等工作流）、研究者（做出 Randoop 类原型工具）与 Agent（边界明确时维护小服务）的轻量产品，以及个人工程师（如课程实验 [Lab3 蒸馏你自己](https://jyywiki.cn/GSE/2026/lab3.md)）、专业团队（处理状态迁移、合规、可靠性与把经验沉淀进 CI）、研究者（人机协作借 Lean 核查证明、设计新评测）在强状态系统、科研与自我改进上的前沿地带——也是讲者鼓励学生与专业从业者重点寻找自身位置的区域。
  - `□ 还在路上`（珊瑚红，6 格）：高复杂度三列的上下两端——普通人受限于看不清系统全貌、难以验收与验证，Agent 受限于缺人兜底、无法可靠自主选题实验与完成 RSI（Recursive Self-Improvement，递归式自我改进）。

## 学术群体智能、激励失衡与“慢科研”

![手绘示意图：全人类分布式思考链如何在产业实践与学术研究之间传递上下文，以及快反馈开源、评价体系刷指标与慢科研之间的分叉](../../../raw/assets/software-engineering-slow-research.svg)

1. **论文作为传递思想的“社交媒体”（讲者 Slide 12–15，`[68:36–86:41]`）**：
   - 讲者把学术界看作经同行评审（peer review）筛选思想的社交媒体：一篇好论文的点子应能压成一条推文或短博客，让同行愿意转发、动手试，甚至从中想出自己的新问题。
   - **讲者援引的经典案例与数据**：
     - Slide 13 援引 **Andreas Zeller** 的 **Delta Debugging**（[*Yesterday, My Program Worked. Today, It Does Not. Why?*](https://doi.org/10.1145/318774.318946)，ESEC/FSE '99，2009 年获 ACM SIGSOFT 十年影响力奖）：GDB 从 4.16 升到 4.17 共有约 **17.8 万行**改动，导致调试器前端 DDD（Data Display Debugger）无法传参；Zeller 把工程师手工试改动做成自动化的反复二分缩减实验，最终锁定唯一一行改动——GDB 把 `show args` 输出里的 `arguments` 改成了 `argument list`，DDD 原先的解析因此失效。
     - Slide 14 援引 [ICSE Most Influential Papers](https://icse-conferences.org/mostinfluential.html)（1978 年 Parnas 的扩展与收缩设计、1989 年 Inscape 的模块行为与依赖影响分析、1998 年 Oreizy 的运行期架构演化、2007 年 Randoop 用测试反馈指导方法调用组合），并展示课堂制作的 **[48 届 ICSE 共 3,621 个标题词云](https://jyywiki.cn/GSE/2026/p16/icse-review.html)**，指出产业界多数人熟悉自己负责的那一块，学术界的职责是从局部经验里提炼出跨领域可用的方法、工具与思想。
2. **分布式思考链、刷指标风险与慢科研（讲者 Slide 16–17，`[86:41–94:33]`）**：
   - 讲者把这套知识积累比作全人类一起维护的分布式思考链：读别人的论文或博客把前人思路带入自己的上下文（`injected context`），自己试出新东西再写出来注入下一个人的上下文（`context injection`）。
   - **激励失衡警示**：当顶会投稿与经费评审过度追逐容易量化、很快就能拿到反馈的题目，循环就会演变成迎合审稿人与 GPT 偏好的 `reward hacking` 和自娱自乐的权力金字塔（讲者 Slide 16 链接自己的[《科研劝退信》](https://jyywiki.cn/Letter.md)）。这种“把短期指标变成目标”的扭曲，与开源侧 AI 低质量 PR（Pull Request，拉取请求）泛滥（见 [[wiki/topics/architecture/open-source-ecosystem|开源软件生态]]）形成呼应。
   - **把“慢科研”留给学术界**：讲者 Slide 17 展示把完整 Linux 编译成 WebAssembly 放进浏览器运行的开源项目 [unkernel](https://unkernel.dev/)，指出开源项目一放出去当天就能收到试用、贡献乃至商业机会；相比之下，1999 年评审 Delta Debugging 时很难预知它十年后的影响，学术界应当为这些暂时收不到及时反馈、却可能让十年后的人换一种做法的“慢科研”留出空间。

## 按场景落地的工程取舍（综合建议）

结合上述第 16 讲的边界讨论与本库既有工程页面，不同风险层级的软件在引入 Coding Agent 时需要采取不同做法：

| 维度 | 一次性工具与轻量个人产品 | 强状态与多人协作生产系统 |
| --- | --- | --- |
| **实现定位** | 实现可视为可替换缓存，优先按需生成与快速迭代 | 必须长期保留架构边界、既有数据、兼容约定与可追溯变更记录 |
| **验收方式** | 以使用者直观试跑、样例纠偏和领域 Skill 为主 | 必须建立独立于 Agent 改写的自动化测试与结构检查（见 [[wiki/syntheses/ai/code-agent-structural-conventions\|Code Agent 结构约定的可验证边界]]） |
| **协作与审查** | 个人闭环为主，出错可推倒重来 | 需小批量 PR、显式核查 Agent 自决的 `Gap`、在 Git 之上沉淀过程上下文（见 [[wiki/syntheses/ai/git-agent-collaboration-friction\|Git 与 Agent 协作的摩擦点和演进方向]]） |
| **兜底责任** | 个人承担试错代价，失败成本低 | 零停机迁移、权限安全、尾延迟排障与事故问责仍需专业工程师兜底（见 [[wiki/topics/architecture/software-release-and-ops\|软件发布与运维]]） |

## 相关页面

- [[wiki/topics/architecture/software-engineering|软件工程]]（本课程前序内容：调试理论、可测性架构与软件测试）
- [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]]（跨环境分发、零停机迁移与线上可靠性边界）
- [[wiki/topics/architecture/open-source-ecosystem|开源软件生态]]（AI 低质量 PR 冲击、供应链安全与 Agent 时代产品范式）
- [[wiki/syntheses/ai/plan-mode-and-human-understanding|Plan Mode：如何规划，以及哪些决定需要人参与]]（`Spec / Defaults / Gap` 与人类理解边界）
- [[wiki/syntheses/ai/git-agent-collaboration-friction|Git 与 Agent 协作的摩擦点和演进方向]]（Git 之上的并行隔离与过程元数据）
- [[wiki/syntheses/ai/code-agent-structural-conventions|Code Agent 结构约定的可验证边界]]（把结构检查放进自动化流程）
- [[wiki/syntheses/ai/skill-engineering-artifact-protocol|Skill 工程化的产物协议范式]]（把领域经验封装为可验证 Skill）
- [[wiki/syntheses/ai/post-ai-human-value-and-distribution|后 AI 时代人的价值与分配问题]]（宏观视角的脑力替代与分配讨论）
