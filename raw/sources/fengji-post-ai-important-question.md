<!--
source: https://mp.weixin.qq.com/s/Cx4glqRTxpIbUv6MiAA-9w
author: 冯骥（公众号「冯骥Yocar」）
published: 2026-11-27 17:21:09 +08:00
fetched: 2026-12-08
verified: 2026-12-09
method: curl HTML extraction of #js_content + direct image inspection + external web/HTTP verification
format: claim index and fact-check record, not a verbatim copy
-->

# 冯骥《后 AI 时代最重要的问题》阅读定位与核查记录

本记录用于为 [[wiki/syntheses/ai/post-ai-human-value-and-distribution|后 AI 时代人的价值与分配问题]] 提供回查依据，记录原文结构定位、关键配图信息与外部事实核验结果，不复制受版权保护的完整正文。

## 访问元信息

- **原文链接**：[后 AI 时代最重要的问题](https://mp.weixin.qq.com/s/Cx4glqRTxpIbUv6MiAA-9w)
- **发布账号与时间**：微信公众号「冯骥Yocar」，2026-11-27 17:21:09（东八区），正文约 8,000 字（含图注提取约 9,651 字符），文末附 AI 生成音频《我不得不把才华埋葬在昨天》（作词：冯骥；作曲、编曲、演唱：Suno；创意注明来自公众号「intlsy 的狗窝」同名文章）。
- **读取与复核**：2026-12-08 抓取微信公众号页面 HTML 并解析 `#js_content` 正文与内嵌配图；2026-12-09 复读完整文本并逐张查看关键配图（图 4、图 5、图 7），同时复核主要外部事实与官方政策链接。

## 原文结构与配图定位

文章由引言定题加 6 个编号小节构成（前 4 节做趋势诊断，后 2 节做产权论证与价值主张）：

- **引言 & 第 1 节**：界定“后 AI 时代”为 AI 在绝大多数领域超越绝大多数人类智力的时代，以同周三条消息引出总问题——《GTA6》刷新文娱首日零售纪录、黎曼猜想被 AI 证明与 P vs NP 小道消息、以及试玩 Claude Fable 5.2 生成的网页游戏（附配图 2 与仓库链接 `https://github.com/fengyiqicoder/awesome-fable-5.2`）。
- **第 2 节**：提出“AI 从四年前已通过类似顶级寄生生物的机制主导世界”假说（即时回报 → 竞争强制 → 议程设置 → 基础设施依赖），文内自注该假说为饭桌聊天起源并由 AI 协助缩写；配图 3 为作者朋友圈截图“AI 就是克苏鲁。”。
- **第 3 节**：反驳“历次工业革命总会创造足够多新岗位”的乐观观点，提出三条差异——脑力之后没有更高迁徙高地、模型吸收新技能快于人类 20 年培养周期、以及“智力首次脱离肉身，从劳动要素变为资本要素”。配图 4 引用 Robert C. Allen（2009）《Engels' pause》图 1；配图 5 引用 Ilya Sutskever 2023-10-07 推文排印：“if you value intelligence above all other human qualities, you're gonna have a bad time”。
- **第 4 节**：以《GTA6》与 Fable 5.2 为一体两面，分析文娱及全部屏幕脑力业的两极分化——顶部是旧时代超级 IP 垄断的“公共仪式”，底部是平台结合推荐算法与生成模型直接交付的“私人定制”，夹在中间的 99.99% 从业者利润被压缩且原创窗口被多模态上下文快速拆解。配图 6 为 Take-Two 2026-11-20 公告配图（《GTA6》首日零售额约 37.9 亿美元）；配图 7 对比三个游戏品类窗口（DotA Allstars / Warcraft III 模组 MOBA、PUBG PC 版 2017 战术竞技、Dota Auto Chess / Dota 2 模组 2019 自走棋）。
- **第 5 节**：指出放任市场将从“K 型分化”滑向“i 型分化”（配图 8，图注标明“AI 生成图片，仅供参考”）；以“修第一座水电站不能永久垄断整条大江”做类比，主张 AI 的底层能力来自五千年人类文明积累与互联网公众产出，因此具备公共品属性，每个普通人天然持有“文明原始股”。
- **第 6 节**：主张在“坚持按劳分配为主体”前提下，把 AI 替代人工创造的超额财富提取公共红利、“按人头平均分配”，区别于硅谷“黑暗启蒙”叙事里带施舍性质的 UBI（“狗粮 + 唆麻”）；引用《共产党宣言》（配图 9，1848 年德文初版封面）主张“不必向他人证明自己有用”的自由。

## 关键事实与政策实证核查

| 核查项 | 原文或讨论中的说法 | 核查结果与边界 | 依据来源 |
| --- | --- | --- | --- |
| 《GTA6》首日零售额 | 首日全球零售额约 37.9 亿美元，刷新娱乐产品首发纪录 | 属实。Take-Two 与 Rockstar Games 于 2026-11-20 公布 11 月 19 日发售首日全球零售额达 37.9 亿美元 | 公开报道与 Take-Two 公告摘引（2026-12-08 联网核验） |
| Claude Fable 5.2 与汇总仓库 | Fable 5.2 生成网页游戏完成度高，GitHub 有 `awesome-fable-5.2` 汇总 | 属实。Anthropic 2026 年 11 月发布 `claude-fable-5-2`，`https://github.com/fengyiqicoder/awesome-fable-5.2` 返回 HTTP 200；但“玩到忘记时间”属个人主观体验，不代表已替代主流商业游戏工业 | [awesome-fable-5.2](https://github.com/fengyiqicoder/awesome-fable-5.2) 与 2026-12-08 联网核验 |
| 黎曼猜想被 AI 证明 | 原文称“周五，黎曼猜想突然传出被 AI 证明的消息”，后文简写为“数学用 AI 解” | 确有其事，但压缩了人机协作细节。2026-11-20 数学家 Levent Alpöge 与 Anthropic 公布借助内部版 Claude 生成的 Lean 4 形式化证明（约 1,700 万行代码），2026-11-21 获 Lean FRO 与 Mathlib 声明确认内核编译与定义匹配；属顶级数学家主导的人机协作，人类数学界消化与千禧年大奖评审尚未完成 | 2026-12-08 与 2026-12-09 联网检索交叉核验 |
| P vs NP 小道消息 | 原文称“周日，前沿模型在 P vs NP 问题上有所斩获的小道消息开始传开” | P vs NP 并未攻破。同期（2026-11-23 前后）Anthropic 与 OpenAI 发布的是代数复杂性近亲 Valiant 猜想（`VP ≠ VNP`）的 Lean 4 证明，且明确声明未经人类数学家完整审阅；社媒传播将其放大成 P vs NP 松动 | 2026-12-09 联网检索交叉核验 |
| 恩格斯停顿（Allen 2009） | 第 3 节引用 Allen (2009) 图 1 说明产出增长未同步转化为工资增长 | 出处与左半图属实，但原文省略了右半图。直接查验原文配图 4（`Fig. 1. The two phases of the British industrial revolution`），约 1840 年红线左侧为 `<= Wage falling behind output growth`（1770–1840），右侧明确标示 `Wage rising with output =>`（1840–1910）；Allen 论文核心论证的是资本积累与分配演化的两阶段过程，而非工资永久停滞 | 直接读图核验原文配图 4 + Robert C. Allen (2009), *Explorations in Economic History* 联网摘要核验 |
| 游戏新品类被跟进窗口 | 配图 7 列出 DotA Allstars、PUBG（2017）、Dota Auto Chess（2019） | 行业史对象与年份核验无误，新品类从模组孵化到巨头推出竞品的周期确实显著缩短 | 直接读图核验原文配图 7 |
| 芬兰 UBI 实验（2017–2018） | 评注引入：2,000 人随机实验，提升主观幸福感但就业拉动微弱 | 属实。芬兰社会保险局（Kela）于 2017-01 至 2018-12 向随机抽取的 2,000 名 25–58 岁失业救济领取者每月无条件免税发放 560 欧元；终期评估显示心理健康与经济安全感改善，但参考期内平均就业天数仅比对照组多 6 天；且样本仅限失业者、未检验全民加税融资，第二年亦受 2018 年“激活模型”政策干扰 | [Finland's Basic Income Experiment 2017–2018](https://toolbox.finland.fi/life-society/finlands-basic-income-experiment-2017-2018/)（2026-12-09 验证 HTTP 200） |
| 法国数字服务税遭美国 301 反制 | 评注引入：单边对跨国科技公司征税触发大国贸易反制 | 属实。法国 2019 年 7 月开征 3% 数字服务税；USTR 2019-07-10 发起 301 调查，2019-12-02 认定歧视美国企业并威胁对约 24 亿美元法国商品加征最高 100% 关税，2020-07-10 正式公布对约 13 亿美元商品加征 25% 关税并暂缓执行；2021 年 10 月 OECD 双支柱政治妥协达成后，USTR 于 2021-11-18 正式终止该轮关税行动 | [USTR 2019-12-02 新闻稿](https://ustr.gov/about-us/policy-offices/press-office/press-releases/2019/december/conclusion-ustr%E2%80%99s-investigation)、[Federal Register 85 FR 43292](https://www.federalregister.gov/documents/2020/07/16/2020-15312/notice-of-action-in-the-section-301-investigation-of-frances-digital-services-tax)、[Federal Register 2021-25199](https://www.federalregister.gov/documents/2021/11/18/2021-25199/termination-of-actions-in-the-section-301-digital-services-tax-investigations-of-austria-france)（2026-12-09 均验证 HTTP 200） |

## 验证范围与未验证项

- **已验证**：原文完整文字（9,651 字符）、配图 4/5/7 画面文字、`awesome-fable-5.2` / `toolbox.finland.fi` / `ustr.gov` / `federalregister.gov` 链接可达性（HTTP 200），以及 2026 年 11 月数学形式化证明与《GTA6》首日销售额的公开报道交叉核对。
- **未直接打开或受限项**：芬兰社会事务与卫生部（STM）官网新闻稿及 Valto 报告原站对非浏览器 `curl` 返回 HTTP 403，本记录以官方汇总页 `toolbox.finland.fi` 为可达入口；未直接试听文末音频文件的完整歌词，也不将音频内容作为论证依据；未完整阅读 Allen（2009）全文回归表格，仅核对了论文核心两阶段结论与原文配图 4 本身。
