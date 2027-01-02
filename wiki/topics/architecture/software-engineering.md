---
title: 软件工程
description: 软件工程中的调试理论、可测性架构设计、软件测试、遗留系统演进与 AI 验证闭环。
type: topic
category: architecture
created: 2026-11-18
updated: 2027-01-02
timestamp: 2027-01-02
tags:
  - software-engineering
  - software-testing
  - ai-coding
source_refs:
  - raw/sources/nju-se-software-quality-1.md
  - raw/sources/nju-se-software-quality-2.md
  - raw/sources/nju-se-course-summary.md
  - https://michaelfeathers.silvrback.com/characterization-testing
  - https://claude.dev/blog/chaos-loop-claude-docs-launch/
  - https://arxiv.org/abs/2612.18018
---

# 软件工程

软件工程的核心问题是解决 **`Intent`（人类意图）→ `Spec`（需求规约）→ `Implementation`（代码实现）** 之间的落差。上游如何从用户反馈与访谈中搜集并验证需求，见 [产品方法论](../product/product-methodology.md)。

软件系统通常从极简原型（独木舟）通过大量小步提交演化成复杂系统（航母）。当 AI Agent 参与开发、一次任务就能生成数百个 commit 与上万行代码时，人类不再读懂每一行实现；同时模型往往倾向于跳过单元测试、只做一次端到端运行交差。代码生产变快之后，**把“什么叫对”定义清楚，并建立能自动暴露错误的架构与验证闭环**，比手写代码本身更重要。

## 调试理论：`Fault → Error → Failure`

理解软件测试与调试，可以从错误传播的三段链条入手：

```mermaid
flowchart LR
    F["Fault（代码缺陷 / 与 Spec 不一致）"] -->|"输入覆盖（触发执行路径）"| E["Error（静默的错误内部状态）"]
    E -->|"检查机制（断言 / 比对 / 证明）"| L["Failure（可观测失效：crash / hang / 结果错误）"]
```

- **Fault（缺陷 / Bug）**：静态存在于代码中的错误，例如把内层循环 `j++` 写错成 `i++`，或漏掉边界条件。
- **Error（错误状态）**：程序执行后内部状态已经违反规约，但 CPU 不会主动报错，多数 Error 是静默（silent）的。例如覆盖了一块后续未用到的栈内存，当次运行结果可能看似正常。
- **Failure（失效）**：Error 最终传播到外部可观测层面，表现为崩溃、死循环超时或输出错误（例如 Ariane 5 火箭因浮点数转 16 位整数溢出触发异常导致坠毁）。

两条基本结论：
1. **有 Fault 不一定触发 Error**：需要足够完备的输入去覆盖对应路径和运行环境（跨平台大小端、依赖库版本、并发调度时序）。
2. **触发 Error 不一定看到 Failure**：需要有效的检查（断言、参考实现比对）；一旦抓到 Failure，就可以用二分法顺着执行轨迹定位状态从正确变错的第一条语句。

## 架构决定可测性

在谈具体测试技术之前，决定软件质量上限的第一因素是**语言选择与架构设计**：

- **用语言消除整类未定义行为**：Java 通过托管运行时消除了 C/C++ 的 `use-after-free` 等指针未定义行为；Safe Rust 通过编译期借用检查进一步消灭内存安全问题。
- **逻辑引擎与渲染 / 外部 I/O 分离**：如果把状态计算和 3D 渲染、硬编码物理混在一起（例如让 AI 一句话写 CS:GO），后期只能陷入“改代码 → 截图 → 肉眼看图 → 小修”的循环。先做无图形的确定性状态引擎（deterministic state transition，可直接单测和 replay），再做渲染投影层，就能用代码低成本完成绝大部分验证。
- **优先使用纯函数（Functional Design）**：减少对全局可变状态的隐式依赖，让函数行为只由输入决定，避免每次测试都构造复杂的全局状态。
- **为差分比对预留接口边界**：例如模拟器实验 NEMU 将 CPU 核与内存、外设按总线解耦后，即可与参考实现 QEMU 并行挂载，每执行一条指令就比对寄存器与 `EFLAGS`，让静默 Error 当场变成显式 Failure。
- **测试策略单一事实来源**：当项目规模变大时，测试脚本、`Justfile` 与 CI 配置容易互相漂移。可以把测试范围、层级、命令与触发阶段集中写在一张文档表（如 `docs/testing.md`）中，再由脚本编译生成 pre-commit 与 CI 检查流程。

## 软件测试

测试的目标是用有限的成本，尽可能暴露 `Fault → Error → Failure` 链条上的问题。按 Dijkstra 所言，**测试只能证明 Bug 存在，不能证明没有 Bug**，但因为正常代码具有泛化性，系统化的测试能持续建立对软件的信心。

### 常见测试分层与工程手段

- **分层金字塔（Unit / Integration / System Test）**：单元测试成本最低，应承担绝大部分逻辑验证；集成测试验证模块接口协作；系统测试（端到端）成本最高，用来确认整体链路可用，避免用昂贵的系统测试去抓单元测试就能发现的低级错误。
- **黑盒与白盒、覆盖率**：黑盒测试关注边界值（0、1、最大值、负数、空值）与等价类；白盒测试结合语句、分支、路径覆盖率找出从未执行过的死角（“未测代码永远是错的”）。
- **Mock / Stub**：用可控的假实现替代昂贵或不可控的外部依赖（如摄像头硬件、网络、系统时间），例如 Android 早期模拟器用 AVD 虚拟摄像头跑通拍照权限流程。
- **回归测试（Regression Test）**：代码修改后重跑相关历史用例，确保修一个问题时不破坏已有功能。

### 自动化增强手段

- **Differential Testing（差分测试）**：把同一份输入或状态同时送入被测程序和参考实现（Golden Version，如自研 CPU 对比 QEMU），直接比对内部状态或输出差异，专门抓那些不会 crash 的静默错误。
- **Fuzzing（模糊测试）**：把命令行参数、文件或网络包编码成字节流，以代码覆盖率为反馈不断做变异与交叉（如 Linux 内核的 Syzkaller、开源项目常用的 OSS-Fuzz），自动搜出人工想不到的异常输入。

当需要比测试更强的保证（例如证明并发协议不死锁、或代码满足特定数学性质）时，可以进一步引入 [形式化验证](../languages/formal-verification.md)。

## 遗留系统与文档边界

- **特征测试（Characterization Testing，Michael Feathers，2016-08-08，[原文](https://michaelfeathers.silvrback.com/characterization-testing)）**：改遗留系统前，先用测试锁住当前实际输出（含已被下游依赖的“缺陷”，如被 Excel 宏依赖的多余逗号），把旧系统当基准；改动触发失败后再与使用方确认是否允许变更。
- **文档只留代码推不出的信息**：调用链与数据依赖可按需由 Agent 从代码推导，不再另养易过期的静态文档；文档只维护仓库外隐蔽依赖和历史设计取舍理由。

## AI 验证闭环与软件演化

- **评审否决附失败用例**：多 Agent 评审易脱离目标环境发散，要求每张否决票附带目标环境可复现的失败用例。
- **复用规则须对照验证**：Skill 与长期记忆上线前，须在未见新任务上做带/不带规则的对照测试；优先沉淀可复现负载、可定位瓶颈、改错可回滚的实验环境，而非单次复盘条目。
- **自动化故障演练（Chaos Loop）**：给定验收条件与可回滚预发布环境，由 Agent 循环“制造故障 → 读监控 → 改代码 → 重部署”。Anthropic Claude Docs 上线前采用该方式，2026-09-16 发布首周创建超 460 万文档、20 亿请求仅 60 次服务端错误且无需回滚（Vivek Nair，2026-11-17，[工程博客](https://claude.dev/blog/chaos-loop-claude-docs-launch/)）。
- **基座稳定、上层按需生成**：除操作系统内核、验证器等需长期稳定接口的基座软件外，大量上层工具和编译适配趋向按需生成与快速替换，如 [InferGen](https://arxiv.org/abs/2612.18018)（Ting Sun 等，2026-12-11）可从 PyTorch 训练前向代码自动生成增量推理实现。

软件通过测试与演练后，跨环境分发、零停机升级与线上稳定性保障见 [软件发布与运维](software-release-and-ops.md)。
