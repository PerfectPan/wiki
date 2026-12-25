---
title: 生成式 UI 的社区演进与工程边界
description: 以可调参数的图表为例，说明 ChatGPT Intelligent UI 和社区实现如何在流式生成时保留用户输入，以及怎样把选择交给 agent。
type: synthesis
category: ai
created: 2026-10-08
updated: 2026-12-25
timestamp: 2026-12-25
tags:
  - generative-ui
  - intelligent-ui
  - mcp
  - a2ui
  - streaming
source_refs:
  - raw/sources/generative-ui-community-evolution.md
  - raw/sources/michael-liv-claude-generative-ui.md
  - https://apps.extensions.modelcontextprotocol.io/
  - https://a2ui.org/
  - https://json-render.dev/docs/catalog
  - https://github.com/vercel-labs/json-render/releases/tag/v0.21.0
  - https://openai.com/index/how-we-built-intelligent-ui/
  - https://github.com/xiaoosi/intelligent-ui
  - https://github.com/artiship/intelligent-ui
  - https://github.com/SunflowersLwtech/foldrender-iui
  - https://github.com/tanabe1478/libre-intelligent-ui
  - https://github.com/XiaoDuoYa/openblocks-ui
  - https://github.com/Disdjj/intelligent-ui-demo
  - https://github.com/thesysdev/open-intelligent-ui
  - https://github.com/CopilotKit/OpenIntelligentUI
---

# 生成式 UI 的社区演进与工程边界

## 当前理解

Michael Liv 原文最值得复用的机制是：先通过 `read_me` 给模型提供按任务组织的设计说明，再通过 `show_widget` 接收生成的代码。两个工具的输入、返回和模块组成见 [[wiki/topics/ai/pi-generative-ui|read_me 与 show_widget 工具设计]]。

生成式 UI（用户界面）已经从“生成一段能显示的 HTML”发展出多条工程路线：自由生成代码并放进受控运行环境；为工具界面统一宿主通信；把模型输出限制为应用认识的组件、数据和动作。它们解决不同问题，不能按一条替代关系排序。

截至 2026-10-08，Michael Liv 的复现项目确有后续版本，社区也有持续发布的规范和实现。但 MCP Apps 在原文之前就已正式发布；A2UI 和 json-render 的发展也不能归因于这篇文章。[Pi 发布记录](https://github.com/Michaelliv/pi-generative-ui/releases/tag/v0.3.0)、[MCP Apps 发布公告](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)、[A2UI 版本状态](https://a2ui.org/)、[json-render releases](https://github.com/vercel-labs/json-render/releases/tag/v0.21.0)

## 版本与进展

下表的版本状态以 [2026-10-08 的核查记录](../../../raw/sources/generative-ui-community-evolution.md)为准。

| 对象 | 时间或快照 | 能确认的变化 |
| --- | --- | --- |
| Claude 自生成视觉内容 | 2026-03-12 发布；公告补记 2026-04-22 加入 Cowork | 在对话中生成和修改图表。帮助文档还列出复制图片、下载 HTML/SVG、保存为 artifact 等保留方式；默认临时内容与持久产物仍有区别 |
| pi-generative-ui | 原文 2026-03-13；最新公开 release `v0.3.0`，2026-06-03 | 运行时拆分、跨平台、SVG 导出、外部脚本顺序加载；取消交互结果返回 agent，保留窗口内交互 |
| MCP Apps | 2026-01-26 规范列为 Stable；SDK 最新 release `v2.0.3`，2026-09-25 | 工具关联 `ui://` 资源，宿主通过 iframe 与消息协议承载界面。SDK 的 2.x 版本不能写成协议已发布“v2” |
| A2UI | 官网列 `v0.9.1` 为 Current，`v1.0` 为 Candidate；源码固定 `db43065` | `v0.9.1` 统一 MIME 类型并调整 surface ID 使用规则。`v1.0` 候选源码继续发展双向函数调用与组件目录组合，不能当成稳定接口 |
| json-render | 最新公开 release `v0.21.0`，2026-09-18；源码固定 `3ad3818` | 用 catalog 定义可用组件和动作，JSON 补丁流逐步构建界面；该版继续修复 React 流式渲染，并新增 TanStack Start renderer |

表中依据：[Claude 公告](https://claude.com/resources/articles/claude-builds-visuals)、[视觉内容帮助文档](https://support.claude.com/en/articles/13979539-custom-visuals-in-chat-and-cowork)、[Pi release](https://github.com/Michaelliv/pi-generative-ui/releases/tag/v0.3.0)、[MCP Apps release](https://github.com/modelcontextprotocol/ext-apps/releases/tag/v2.0.3)、[A2UI v1.0 状态](https://github.com/a2ui-project/a2ui/blob/db4306536438df46e4f0443b9c4ec0d5f1a42dc4/specification/v1_0/README.md#L1-L7)、[json-render release](https://github.com/vercel-labs/json-render/releases/tag/v0.21.0)。

## 从一张可调参数的图表看工程问题

假设用户先看成本分析图表，拖动滑块调整成本降幅，再把选定的降幅交给 agent 继续分析。用户在回答还没写完时就把滑块拖到了 20%。下一段回答到达后，怎样让滑块留在 20%，又怎样确认 agent 收到了这个值？

### 1. 先决定生成代码还是组件描述

Pi 复现由模型生成 HTML/SVG/JavaScript，宿主提供 WebView 和运行时。适合临时图解，视觉表达范围大，页面脚本与依赖也需要由运行环境管理。窗口和宿主集成由扩展维护者负责，计算在页面或 Node.js 中执行，模型仍由 Pi 调用；平台依赖和工具接口会影响迁移成本。[具体实现](../../topics/ai/pi-generative-ui.md)

A2UI 让 agent 发送组件与数据消息，应用提供 renderer（渲染器）和双方认识的 catalog（组件目录）。`createSurface`、`updateComponents`、`updateDataModel`、`deleteSurface` 分别管理界面、结构、状态和删除；协议不绑定某一种传输。这样应用能复用自己的组件，但必须维护目录、版本兼容、事件处理和数据保存。[v0.9.1 协议](https://github.com/a2ui-project/a2ui/blob/db4306536438df46e4f0443b9c4ec0d5f1a42dc4/specification/v0_9_1/docs/a2ui_protocol.md#L20-L115)

json-render 也让应用声明组件、动作和函数，但它是应用内生成与渲染框架，不等于 A2UI 的另一种名称。其 SpecStream 用 JSONL（一行一个 JSON 对象）承载 JSON Patch，编译器把补丁逐步合成界面描述，再由框架组件渲染。开发者控制 catalog、实现和动作处理器，模型供应商可以另选；迁移代价主要在自定义组件、描述格式和状态绑定。[catalog](https://github.com/vercel-labs/json-render/blob/3ad381881194e7011ad3ccd6d668033495a06c29/apps/web/app/%28main%29/docs/catalog/page.mdx#L4-L18)、[流式格式](https://github.com/vercel-labs/json-render/blob/3ad381881194e7011ad3ccd6d668033495a06c29/apps/web/app/%28main%29/docs/streaming/page.mdx#L4-L105)

这里的综合判断是：有明确产品组件和提交动作的图表，采用组件描述能减少模型生成任意代码的范围；特殊图解或模拟器仍可能需要自由 HTML。组件目录缩小的是表达范围，后端仍需检查用户身份和业务权限。

### 2. 流式预览与可信执行分别处理

Pi 的 DOM 差异更新解决“内容逐步出现且少闪烁”；MCP Apps 则规定服务端 UI 怎样进入不同宿主、怎样传递参数和调用工具。前者是具体渲染实现，后者是宿主集成规范，二者不能直接当作同层替代品。

MCP Apps 由工具服务声明 HTML 资源，宿主读取它，在隔离的 iframe 中渲染，并用 JSON-RPC 消息交换数据。规范还允许发送 `tool-input-partial` 展示进度，但明确禁止依靠部分参数执行关键操作。规范开放不意味着每个宿主都支持所有能力，仍要做能力协商和宿主适配。[资源与权限定义](https://github.com/modelcontextprotocol/ext-apps/blob/82221c0c8ce7661efa6771c9d461511b1650495f/specification/2026-01-26/apps.mdx#L263-L286)、[部分参数通知](https://github.com/modelcontextprotocol/ext-apps/blob/82221c0c8ce7661efa6771c9d461511b1650495f/specification/2026-01-26/apps.mdx#L1120-L1142)

三条路线的执行位置和消息通道如下：

![三条工程路线：Pi 生成代码，MCP Apps 负责宿主集成，A2UI 与 json-render 使用组件描述；业务后端以虚线标为应用设计建议。](../../../raw/assets/generative-ui-approaches.png)

图的 Pi 和 MCP Apps 部分来自各自实现或规范；组件描述部分把 A2UI 的校验循环、json-render 的 catalog 与本文建议的业务权限边界合在一起，是应用设计示意。[Pi RPC](https://github.com/Michaelliv/pi-generative-ui/blob/d1abf2cb38fbf54c4b91d06677c700193d495887/.pi/extensions/generative-ui/rpc.ts#L38-L69)、[MCP Apps sandbox](https://github.com/modelcontextprotocol/ext-apps/blob/82221c0c8ce7661efa6771c9d461511b1650495f/specification/2026-01-26/apps.mdx#L470-L487)、[A2UI 校验循环](https://github.com/a2ui-project/a2ui/blob/db4306536438df46e4f0443b9c4ec0d5f1a42dc4/specification/v0_9_1/docs/a2ui_protocol.md#L781-L816)

#### 回答还在生成，滑块为什么不会跳回默认值？

OpenAI 在 2026-12-18 发布的 [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/) 中，用滑块说明了 ChatGPT 如何在同一条回答的多次更新间保留用户输入。

1. **模型可以先写交互逻辑。** 回答混合了 Markdown、用 JSX 语法编排的内置组件和分段的 JavaScript。原文称这种格式为 `MDX-like`。模型可以在滑块出现前先写好它需要的少量代码，用户就能在后文生成时操作滑块。
2. **服务端边接收边编译。** 编译器把回答转成 JavaScript 程序。收到完整的 JSX 开始标签后，它先补上临时结束标签，让客户端在子内容写完前就能显示组件。遇到图片查询标签时，服务端并行启动搜索，结果就绪后再填回原位。
3. **客户端保留用户改过的值。** 程序在客户端沙箱中执行。新一段程序到达时，运行时保留同一组件的身份和本地状态，比较更新前后的界面，只把变化的部分发给渲染器。手机端用原生控件显示这些变化。

**以下四项是本文根据图表需求提出的验收建议。** 前三项观察同一条回答里的界面行为，最后一项要核对 agent 收到的数据。

| 检查项 | 怎样判断 |
| --- | --- |
| 能显示 | 回答尚未结束时，图表和滑块已经可见。 |
| 能操作 | 把滑块拖到 20%，图表立即按 20% 重算。 |
| 续写不重置 | 后续区块出现后，滑块仍在 20%，新出现的计算结果也采用这个值。 |
| 选择已提交给 agent | 点击“继续分析”后，在下一轮 agent 实际收到的消息或工具结果里，能查到用户选择的成本降幅为 20%。 |

#### 社区实现怎样处理流式交互

只有项目明确声明复现 OpenAI 博客所述架构时，本文才将它列为“对照博客独立复现”，其余归为“相近实现”。以下八个项目均依据文档和所链接版本的源码整理，未在本地运行，也未验证与 ChatGPT 内部协议的兼容性。

[xiaoosi/intelligent-ui](https://github.com/xiaoosi/intelligent-ui/blob/878e4e90d82f936b4686cd8a915c592b30cdffdb/README.zh-CN.md#L40-L62)（相近实现）用 Zod 描述组件属性、事件参数和宿主动作的输入输出。浏览器增量编译模型输出的标记，在 Web Worker 中用 QuickJS（WebAssembly 版）执行脚本。signals 管理响应式状态，React 负责渲染。

项目的[成本示例](https://github.com/xiaoosi/intelligent-ui/blob/878e4e90d82f936b4686cd8a915c592b30cdffdb/demo/main.tsx#L15-L37)把滑块放在前面，初始化脚本写在后面。对于[编译器能识别的简单赋值回调](https://github.com/xiaoosi/intelligent-ui/blob/878e4e90d82f936b4686cd8a915c592b30cdffdb/src/compiler.ts#L145-L176)，用户可以在脚本到达前拖动滑块。运行时把用户改过的状态[标为 `dirty`](https://github.com/xiaoosi/intelligent-ui/blob/878e4e90d82f936b4686cd8a915c592b30cdffdb/src/runtime/guest.ts#L63-L118)，稍后执行 `signal(0)` 时就跳过默认值。[滑块测试](https://github.com/xiaoosi/intelligent-ui/blob/878e4e90d82f936b4686cd8a915c592b30cdffdb/tests/browser/intelligent-ui.spec.ts#L3-L25)要求续写后原节点仍在、降幅仍为 20%，随后出现的卡片显示按这个降幅计算的利润 61,200 美元。

| 项目 | 与博客的关系 | 实现要点 |
| --- | --- | --- |
| [artiship/intelligent-ui](https://github.com/artiship/intelligent-ui/blob/6f27a57a6eb8b3103357adcc126ae7ce09f51f70/README.md#L1-L19) | 对照博客独立复现 | 编译时为图片查询[登记异步任务](https://github.com/artiship/intelligent-ui/blob/6f27a57a6eb8b3103357adcc126ae7ce09f51f70/packages/core/src/compile.ts#L89-L96)。[滑块测试](https://github.com/artiship/intelligent-ui/blob/6f27a57a6eb8b3103357adcc126ae7ce09f51f70/packages/runtime/test/state.test.ts#L11-L29)检查追加文字后是否保留用户改过的值。 |
| [foldrender-iui](https://github.com/SunflowersLwtech/foldrender-iui/blob/cd0938f77e5ee9dda889b2f565a4e5d5fe3e5e00/README.md#L1-L21) | 对照博客独立复现 | 把输入编成操作序列，按[标签和 `key` 匹配节点](https://github.com/SunflowersLwtech/foldrender-iui/blob/cd0938f77e5ee9dda889b2f565a4e5d5fe3e5e00/src/render/dom.js#L41-L70)，匹配时在原节点上更新属性和子节点。 |
| [Libre Intelligent UI](https://github.com/tanabe1478/libre-intelligent-ui/blob/c356cf5624d3f5afaf8ae9f2f91f02503b953e15/docs/research.md#L7-L14) | 相近实现（受博客启发） | 用 QuickJS 执行交互逻辑，除 React 外还提供 [Android 渲染器](https://github.com/tanabe1478/libre-intelligent-ui/blob/c356cf5624d3f5afaf8ae9f2f91f02503b953e15/android/src/org/libreui/LibreView.java#L111-L130)。它复用原生滑块 `SeekBar`，只在用户操作时回传值。 |
| [OpenBlocks UI](https://github.com/XiaoDuoYa/openblocks-ui/blob/c4baa22ff87bc156271da1227d0a9401bc6c47bc/README.md#L35) | 相近实现（[受博客启发](https://github.com/XiaoDuoYa/openblocks-ui/blob/c4baa22ff87bc156271da1227d0a9401bc6c47bc/README.md#L225)） | 每条回答使用独立的 QuickJS Worker。同一回答里的区块[按名称共享状态](https://github.com/XiaoDuoYa/openblocks-ui/blob/c4baa22ff87bc156271da1227d0a9401bc6c47bc/src/runtime/realm.js#L32-L45)，改值时通知用到它的区块。 |
| [Disdjj/intelligent-ui-demo](https://github.com/Disdjj/intelligent-ui-demo/blob/33297b8629c82fa5b7cc15dcd157ce90821463f3/README.md#L5-L9) | 相近实现 | 根据对 ChatGPT 的观察复刻交互。服务端[编译模型输出](https://github.com/Disdjj/intelligent-ui-demo/blob/33297b8629c82fa5b7cc15dcd157ce90821463f3/replica/server/compiler/index.js#L45-L57)，[iframe 内的 Worker](https://github.com/Disdjj/intelligent-ui-demo/blob/33297b8629c82fa5b7cc15dcd157ce90821463f3/replica/public/dil/sandbox.js#L1-L10)执行程序，把界面树交给宿主渲染。 |
| [Thesys Open Intelligent UI](https://github.com/thesysdev/open-intelligent-ui/blob/068982d3135664386641faab7f2c31feebb1969f/README.md#L19-L26) | 相近实现 | 模型流式输出 OpenUI Lang，应用在[组件库](https://github.com/thesysdev/open-intelligent-ui/blob/068982d3135664386641faab7f2c31feebb1969f/src/lib/library.ts#L1-L16)中加入图片搜索和地图，供模型与图表组合。 |
| [CopilotKit Open Intelligent UI](https://github.com/CopilotKit/OpenIntelligentUI/blob/6f93d01581ac97d46ef1ac8ebc078e36c50bd4cf/README.md#L166-L174) | 相近实现 | 沙箱内的交互只改变本地界面。用户点击“继续分析”这类按钮时，应用可以通过[宿主提供的 `sendPrompt`](https://github.com/CopilotKit/OpenIntelligentUI/blob/6f93d01581ac97d46ef1ac8ebc078e36c50bd4cf/docs/architecture.md#L45-L49)把选定值写入新一轮消息。 |

### 3. 明确用户操作是否进入下一轮 agent 工作

图表拖动后本地重算，可以完全由页面处理；要求 agent 继续分析时才需要新消息或工具调用。`pi-generative-ui v0.3.0` 主动取消业务回调，说明“减少 agent 等待”与“建立交互工作流”是不同目标。MCP Apps 则提供 View 到宿主的工具调用、消息和上下文更新，具体调用仍由宿主控制。[Pi 交互边界](https://github.com/Michaelliv/pi-generative-ui/blob/d1abf2cb38fbf54c4b91d06677c700193d495887/.pi/extensions/generative-ui/index.ts#L146-L165)、[MCP Apps 通信概览](https://apps.extensions.modelcontextprotocol.io/api/documents/overview.html#bidirectional-communication)

A2UI 稳定版已有动作事件，候选版又在扩展双向函数调用；不能把候选版消息直接套到稳定版。其官网摘要与当前候选源码存在命名差异，涉及调用时应固定规范版本和提交，而非从介绍页复制字段。[v0.9.1 action](https://github.com/a2ui-project/a2ui/blob/db4306536438df46e4f0443b9c4ec0d5f1a42dc4/specification/v0_9_1/docs/a2ui_protocol.md#L818-L832)、[v1.0 候选演进说明](https://github.com/a2ui-project/a2ui/blob/db4306536438df46e4f0443b9c4ec0d5f1a42dc4/specification/v1_0/docs/evolution_guide.md#L5-L19)

如果还要把 20% 存成下次分析的默认值，本文建议另查业务后端是否接受并保存了这次选择。应用应分开提示提交与保存的结果，避免用户把 agent 收到消息当成保存成功。

## 对应用开发的取舍

- 如果界面用于解释概念或数据，例如拖动滑块观察复利变化，可以让页面直接重算图表。开发重点是图表正常显示、加载失败时提示原因，以及关闭窗口和保存结果。需要把用户选择交给 agent 继续处理时，再增加相应的消息通道。Pi 的显示实现可作为参考，使用自由 HTML 还需处理脚本隔离和外部依赖。
- 对接多个支持 MCP Apps 的聊天宿主时，采用资源、消息和权限的公开规范，保留纯文本工具结果。服务端保管业务数据，宿主承担展示隔离和调用控制；适配成本取决于宿主支持范围，规范本身不提供统一数据存储。
- 已有产品组件和明确业务操作时，把目录与校验放在应用端。A2UI 偏向可跨传输与渲染器的消息协议，json-render 偏向应用内的描述生成与渲染；两者都要求应用维护组件实现、状态持久化和动作权限，不能仅靠提示词完成这些工作。

模型生成费用取决于具体模型和输出量，迁移成本取决于协议版本、组件实现与宿主集成。这些取舍需要结合应用需求判断。

## 相关页面

- [[wiki/topics/ai/pi-generative-ui|pi-generative-ui：read_me 与 show_widget 工具设计]]
- [[wiki/topics/ai/mcp|MCP]]
- [[wiki/syntheses/frontend/same-origin-iframe-sandbox-design|同源 iframe 沙箱设计]]
- [[wiki/syntheses/frontend/interactive-ui-accessibility-baseline|交互式 UI 的可访问性基线]]
