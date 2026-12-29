# Wiki 规则

这个仓库是一个文件优先、兼容 Obsidian 的 wiki。agent 可以参与维护，但所有非微小改动都必须通过分支和 PR 进行审阅。

## 目标

- 保持知识库脱离单一应用后仍然可读。
- 让 agent 承担重复性的整理工作。
- 让长期知识变更始终通过 PR 获得可审阅的变更说明。

## 仓库结构

- `raw/sources/`：不可变的原始输入、迁移残留、素材文档、原始笔记
- `raw/assets/`：页面引用的图片和附件
- `prompts/`：提示词库，一条提示词一个文件，正文原样复制（格式与命令见 `prompts/README.md`）
- `wiki/topics/`：稳定主题页，同时容纳概念页和具体对象页
- `wiki/syntheses/`：多来源综合页，用来沉淀整合后的理解
- `wiki/comparisons/`：对比、选型、取舍页
- `index.md`：知识库总导航
- `SCHEMA.md`：页面类型和写作约定

## 工作流规则

1. 不使用 `drafts/` 和 `inbox/`。审阅统一通过分支和 PR 完成。
2. 不要做缺乏说明的大范围重写。所有改动都应保持聚焦和可审阅。
3. 把 `raw/` 视为追加式区域。除非用户明确要求，否则不要删除或重写原始资料。
4. 当 `wiki/` 下新增页面或对页面做了实质更新时，如果导航发生变化，也要同步更新 `index.md`。
5. 对有意义的知识变更，在 PR body 中写清楚摘要、受影响页面和来源指针；Git 提交与 PR 历史就是变更记录。
6. 优先按主题或决策问题拆成小 PR，不要做超大迁移 PR。

新增文件使用英文小写、连字符分隔的 kebab-case；存量文件保持原名。后缀、固定文件名例外与链接更新要求见 `SCHEMA.md` 的「文件命名」。
7. PR 标题和描述使用英文。标题采用 Conventional Commits；描述用英文说明摘要、受影响页面、来源和验证。中文文件路径或原始名称放在行内代码中，来源标题可保留在 Markdown 链接中，原文引用用引用块；这些例外不用于代替英文说明。Wiki 正文仍按写作规则使用中文。
8. PR 创建或修改后检查 `PR metadata` 结果；机器检查只识别格式和非拉丁文字，英文是否准确、自然仍需审阅。英文模板见 `.github/pull_request_template.md`。

## Frontmatter 校验

仓库提供 `bin/wiki check` 命令和 pre-commit hook 来校验 frontmatter 是否符合 SCHEMA 规范。

安装 pre-commit hook：

```bash
git config core.hooksPath .githooks
```

校验规则：

- **错误（阻断提交）**：缺少必填字段、type/category 枚举值非法、type 与目录不一致、category 与子目录不一致、日期格式错误、tags/source_refs 不是数组
- **警告（不阻断提交）**：缺少 description、resource 与 source_refs 不一致、timestamp 与 updated 不一致

也可以手动运行全量校验：

```bash
bin/wiki check              # 校验 wiki/ 下所有页面
bin/wiki check <path>       # 校验单个文件或目录
```

## 标准入口

工作流引导放在 `.agents/skills/` 目录下，`.claude/skills` 软链接到 `.agents/skills` 以便 Claude Code 识别。

`bin/wiki` 是工具 CLI，只负责执行操作，不输出引导：

- `bin/wiki ingest <source>`：抓取来源并存入 `raw/sources/`；直抓与 `--file` 预抓正文两条路径的选择见 `.agents/skills/ingest/SKILL.md`，参数细节见 `bin/README.md`
- `bin/wiki check [path]`：校验 Markdown 文件的 frontmatter 是否符合 SCHEMA 规范（`prompts/` 下的文件按提示词规则校验）
- `bin/wiki check-links [path] [--errors-only]`：校验站内链接、图片资源、`index.md` 覆盖率、本地 `source_refs` 以及 Topic 不得链向 Synthesis 的方向约束
- `bin/wiki prompts list|search|show|check`：提示词库的列表、搜索、打印原文与校验
- `bin/wiki check-jargon [path | --staged | --base <ref>]`：检查 Wiki 用词；写作规则见 `SCHEMA.md`，检查范围与例外写法见 `bin/README.md`。

Agent hook 返回用词问题时，修正本任务涉及的文字并复查；不要改写原始引用或无关的既有修改。Claude Code 与 Codex 的仓库级 hook 配置、启用条件见 `bin/README.md`。

工作流引导（skill）：

- `.agents/skills/ingest/SKILL.md`：新来源的整理流程
- `.agents/skills/query/SKILL.md`：知识问答
- `.agents/skills/research/SKILL.md`：深度调研和 Wiki 沉淀
- `.agents/skills/lint/SKILL.md`：巡检知识库
- `.agents/skills/migrate/SKILL.md`：Logseq 页面迁移

使用要求：

1. 在执行任意任务前，先阅读 `AGENTS.md`、`SCHEMA.md`，必要时补读 `index.md`。
2. 执行对应任务前，阅读 `.agents/skills/` 下的相关 skill。
3. agent 的写入仍然必须遵守 branch + PR 审阅规则。

## 迁移规则

1. 旧 Logseq 仓库中的 `pages/` 是主要迁移来源。
2. `journals/` 默认不迁移。只有当其中包含现有迁移页面未覆盖、且值得长期沉淀的内容时，才允许抽取。
3. 不要把 daily notes 作为 daily notes 迁入新库。
4. 尽量保留有价值的站内链接（迁移时转为相对路径 Markdown 链接）、代码块和图片引用。
5. 如果一个迁移笔记本质上只是链接堆、摘录堆或半成品，应先放入 `raw/sources/`，或者重写成合格的 wiki 页面后再合并。

## 分类规则

迁移后的页面统一使用英文分类。分类的目标是帮助导航和批量迁移，不是为了过度细分。

当前使用这一组一级分类：

- `frontend`：React、CSS、RSC、Web Components、状态管理、组件库、渲染层相关主题
- `design`：设计、UX、视觉语言、颜色科学、排版、印刷与编辑设计相关主题
- `ai`：LLM、GPT、MCP、Agent、RAG、Prompt、AI 工作流相关主题
- `languages`：TypeScript、JavaScript、Rust、Go、ClojureScript、ReScript、Zig 以及语言特性
- `systems`：操作系统、网络、编译器、运行时、文件系统、数据库等底层主题
- `algorithms`：数据结构、动态规划、图论、贪心、LeetCode、解题方法
- `architecture`：软件设计、设计模式、依赖注入、技术方案、系统设计
- `tooling`：广义工具类主题，包括开发工具、工程链路、编辑器、CLI、调试器、构建工具、文档格式、常用实用工具
- `product`：SaaS、知识工具、开发者工具产品、产品观察、UX 参考
- `career`：招聘、面试、自由职业、职业发展
- `life`：读书摘录、金句、理财、生活、非工作类长期笔记

使用方式：

1. 每个迁移后的页面只选一个主分类。
2. 次级主题不要再发明第二层分类，交给 `tags` 或页面链接表达。
3. 如果页面无法归入上述分类，优先判断它是否应留在 `raw/sources/`，不要随手塞进 `misc`。
4. 同一个页面类型下，按分类子目录存放，例如：
   - `wiki/topics/frontend/...`
   - `wiki/syntheses/ai/...`
   - `wiki/comparisons/product/...`

分类治理：

1. 这组一级分类当前默认冻结，迁移过程中不要随意新增。
2. 只有同时满足以下条件时，才允许新增一级分类：
   - 已经积累出一批稳定页面，而不是零散主题
   - 放进现有分类会长期别扭
   - 它代表长期领域，而不是短期热点或单一技术名词
3. 像 `react`、`rsc`、`mcp`、`typescript`、`security`、`web3` 这类更细粒度主题，优先通过 `tags` 表达，而不是立刻升为一级分类。

## Tag 规则

1. `tags` 用来表达横向主题、技术名词、上下文和交叉语义，不用来代替主分类。
2. 每个页面可以没有 `tags`，但推荐保留 1 到 5 个高价值 tag。
3. `tags` 优先使用英文、小写、短词，例如 `react`、`rsc`、`mcp`、`performance`。
4. 当一个页面同时和多个主题相关时，目录只保留一个主分类，其余语义通过 `tags` 和页面链接表达。
5. 如果某个 tag 长期出现并形成稳定页面簇，再考虑是否升级为新的一级分类。

## 轻改原则

迁移默认遵循“轻改而非重写”：

1. 优先保留原始内容的措辞、段落顺序、bullet 结构、代码块和图片引用。
2. 允许做的编辑包括：补 frontmatter、补标题、补来源指针、修复明显坏链、移动到正确页面类型和分类目录。
3. 只有在页面明显属于半成品、重复页或结构严重混乱时，才允许重写。
4. 如果一页内容有价值但还不适合直接进入 `wiki/`，优先放进 `raw/sources/`，不要为了迁移完成率强行洗稿。

## 写作规则

1. 使用兼容 Obsidian 的纯 Markdown。
2. 文档默认使用中文书写；必要时保留更清晰的英文技术术语。
3. 说人话，不要为了显得专业而堆砌抽象名词或生造黑话。解释机制时直接说明交付什么、调用哪个工具/代码、有什么具体限制，不要用套娃式的比喻或虚浮名词（如「补偿型脚手架」「协作原语增厚」「上下文接力」等）代替具体的工程事实。
4. 原始事实和综合结论要分开表达。
5. 任何非平凡结论都应附带来源指针。
6. 如果一个页面无法明确归入其他类型，默认放到 `wiki/topics/`。
7. **Topic 不得链向 Synthesis**：`wiki/topics/` 下的页面不得链接到 `wiki/syntheses/` 下的页面（正文、文末 `## 相关页面` 和 frontmatter `source_refs` 均适用）；Synthesis 链向 Topic 正常保留。理由是 Topic 作为“这是什么”的基础层应可独立阅读，综合性理解集中在 Synthesis 并由其链向 Topic，由 `bin/wiki check-links` 检查。
8. 收录类 / awesome 索引页（把一批同类对象收进一页做 curated list）统一遵守 `SCHEMA.md` 的「收录页约定」：`tags` 带 `catalog`、判据与索引分离、分级三档、条目只写一句话价值 + 指针。
9. 提示词原文存 `prompts/<id>.md`，格式、语言与新增流程见 `prompts/README.md`。维护提示词时先读该文件。

## 配图规则

新增配图或修改已有图时，先读 [.agents/skills/ingest/references/page-writing.md](.agents/skills/ingest/references/page-writing.md#配图选择与核对)。图形选择、生成核对和图片存放统一按这份规则执行。

## 页面职责

- `wiki/topics/`：回答“这是什么？”（基础层，保持独立可读，不得链向 `wiki/syntheses/`）
- `wiki/syntheses/`：回答“目前综合后的理解是什么？”（综合层，可链向 `wiki/topics/`）
- `wiki/comparisons/`：回答“该怎么选？取舍是什么？”
