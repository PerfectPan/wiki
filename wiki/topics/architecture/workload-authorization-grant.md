---
title: Workload Authorization Grant（WAG）
description: 拆解 WAG（IETF draft-carleton-workload-authz-grant）如何解决 AI Agent 共享 API Key 的三大痛点、五大角色与信任边界、RFC 7523 完整换票流程与 JWT 字段含义、Claude Tag / Managed Agents 与 GitHub Actions OIDC → AWS STS 真实案例，以及与真人 OAuth、服务账号的三代演进对比
type: topic
category: architecture
created: 2026-12-13
updated: 2026-12-13
timestamp: 2026-12-13
tags:
  - wag
  - oauth
  - jwt
  - agent
  - security
source_refs:
  - https://claude.com/resources/articles/workload-authorization-grant
  - https://datatracker.ietf.org/doc/draft-carleton-workload-authz-grant/
  - https://github.com/modelcontextprotocol/ext-auth/blob/main/specification/experimental/workload-identity-federation.mdx
  - https://claude.com/docs/claude-tag/admins/federated-access/overview
  - https://claude.com/docs/claude-tag/admins/federated-access/authorization-server
  - https://claude.com/docs/claude-tag/admins/federated-access/token-reference
  - https://www.rfc-editor.org/rfc/rfc7523
  - https://www.rfc-editor.org/rfc/rfc8707
---

# Workload Authorization Grant（WAG）

## 摘要

WAG（Workload Authorization Grant，工作负载授权许可，IETF 草案 `draft-carleton-workload-authz-grant`）是一套建在 [[wiki/topics/architecture/oauth|OAuth 2.0]] 和 **RFC 7523（JWT Authorization Grant）** 之上的开放标准，由 Anthropic、OpenAI、Okta、Defakto Security 与 Ping Identity 的工程师联合起草。

它解决一个非常具体的工程问题：**当后台自主运行的 AI Agent（或其他无人值守工作负载）要调用外部 API 或 MCP（Model Context Protocol）服务器时，怎么在既没有真人在场点「同意授权」、也不给成百上千个 Agent 逐个手工开账号或发静态密钥的前提下，让每个 Agent 拿到自己独立、短期、权限受限的 `access_token`。**

核心做法只有一句话：管理员不再逐个登记 Agent，而是**在目标系统的授权服务器（AS）上只登记一次 Agent 所在的承载平台（备案它的 `issuer` 和公钥 URL）**；之后每创建一个新 Agent，都由平台用私钥给它现签一张短期 [[wiki/topics/architecture/jwt|JWT]]，拿着这张 JWT 去 AS 换取短期 `access_token` 再调业务 API。

## 为什么共享 API Key 不行：三大痛点

当一个团队同时在 Slack 频道、代码仓库、监控告警、定时巡检里跑起几十个无人值守的 AI Agent 时，最省事的做法通常是申请一把共享 API Key 或建一个共享 Service Account，把同一把密钥塞进所有 Agent 的环境变量里。Anthropic 在 2026-12-08 发布的 WAG 说明文章与 IETF 草案（`draft-carleton-workload-authz-grant-02` §1）指出了这种做法的三个硬伤：

1. **分不清是哪个 Agent 干的（审计归因缺失）**：十几个不同业务里的 Agent 共用同一个凭证调用下游 API，日志里只看到同一个账号名，一旦出现异常删改或越权读取，无法追查是哪一个 Agent 触发的。
2. **权限越滚越大（权限过宽）**：为了省去给每个新 Agent 单独申请账号的运维成本，大家往往给这把共享密钥授予「覆盖所有团队需求」的合集权限。结果只需要查工单的 Agent 也顺带拥有了改配置或查生产日志的能力，单点被 Prompt 注入就会波及其他系统。
3. **撤销一个，连坐全部（撤销爆炸半径大）**：一旦某个 Agent 失控、下线或怀疑凭证泄露，无法只吊销这一个 Agent——必须轮换整把共享密钥，导致共用它的所有正常 Agent 同时断联并被迫重新配置。

![手绘对比图：上半栏展示传统共享 API Key / Service Account 模式下多个 Agent 共用同一把长期密钥带来的三大痛点（分不清是谁、权限过大、撤销连坐）；下半栏展示 WAG 模式下承载平台为每个 Agent 签发带独立 sub 的短期 JWT，由授权服务器验签后按策略颁发短期且无 refresh_token 的 access_token，实现精确归因、最小权限与独立撤销](../../../raw/assets/wag-shared-key-vs-wag.jpg)

反过来，如果让管理员为每一个动态创建和销毁的 Agent 手工注册一套独立的 OAuth `client_id` + `client_secret`，运维负担又会直接失控。WAG 正是为了跳出「要么共享一把钥匙、要么手工建几百个账号」的两难局面。

## 先把五个角色彻底分清

初次读 WAG 规范时，最容易混淆的是两件事：把 **Platform** 误当成某个具体的 Agent 业务，以及把 **AS（授权服务器）** 误当成任意一个业务系统接口。把五个角色各自干什么拆开，整套协议就立刻清晰了（对照 `draft-carleton-workload-authz-grant-02` §2、§4）：

![手绘架构图：展示 WAG 五大角色与信任边界。左侧为承载平台 Platform（内部包含多个带唯一 sub 标识的 Workload / Agent 实例，以及持有私钥并公开 issuer 与 JWKS 公钥的平台签发组件）；中间用虚线标明 Platform 与 AS 相互独立且可同组织也可跨组织，包含一次性的平台备案与运行时 POST /token 换票两条连线；右侧清晰拆分目标系统侧的 AS（授权服务器，负责验签、查本地策略、发短期 access_token）与 RS（资源服务器，只认标准 access_token，不接触 WAG 与平台公钥）](../../../raw/assets/wag-roles-and-trust-boundary.jpg)

| 角色 | 准确职责 | 常见误区澄清 | 现实对应例子 |
| --- | --- | --- | --- |
| **Platform（承载平台）** 与 **Workload Identity Provider（平台签发组件）** | 负责创建、运行、销毁 Agent 的底层托管平台；其中的签发组件持有平台私钥、公开 `issuer` 与 JWKS 公钥，为旗下 Agent 签发短期 WAG JWT | **不是 Agent 业务本身**。它相当于「托管宿舍并给住户发临时身份证明的园区管理处」，不管目标业务系统的权限判定 | Claude Managed Agents、Claude Tag、GitHub Actions 基础设施、Kubernetes 控制面 |
| **Workload / Agent（工作负载 / Agent 实例）** | 真正跑起来干活的单个运行实例（或由平台侧代理代表该实例发请求） | 一个 Platform 上同时跑着成百上千个不同的 Agent 实例，它们互不共享同一个 `sub` | 某个 Slack 频道里的 `@Claude`、某个代码仓库里的迁移助手、某条 CI Job |
| **Agent Identifier（Agent 标识符）** | 承载在 JWT `sub` 字段里的唯一字符串：不透明、不可变、同一平台内**永不复用**给其他 Agent | 它不是可读昵称（昵称另有 `nickname` 字段）。AS 必须按「`(Platform/Issuer, sub)` 组合」识别 Agent，绝不能只按裸 `sub` 识别（§4） | `agent/7f3d9as3`、`wimse://identity.anthropic.com/org/org_xxx/agent/cagt_yyy` |
| **AS（Authorization Server，授权服务器）** | 保护目标系统的「办证前台」：校验 WAG 签名与租户归属，按**自己本地的授权策略**决定给多少权限，签发短期 `access_token` | **不是任意一个业务 API**。小系统可以把 AS 和 RS 部署在同一服务进程里，但在协议职责上 AS 只管验签和发票，不管具体业务逻辑 | 企业自建 OAuth 2.0 AS、Okta、Defakto、AWS STS |
| **RS（Resource Server，资源服务器 / 目标 API）** | 真正存数据、提供接口或工具调用的业务后端（包括 MCP Server） | **RS 完全不需要认识 WAG，也不需要保存 Platform 公钥**——它照旧只校验 AS 签发的标准 `access_token`（及其受众 `aud` 是否是自己） | 内部工单 API、Datadog MCP Server、PostHog MCP Server、AWS S3 API |

### Platform 和 AS 的关系：两个独立角色，可同组织也可跨组织

只要记住一句分工就不会混：**Platform 负责证明「这个 Agent 是谁、属于哪个组织/角色」，AS 负责决定「它在我这套系统里能干什么」**。两者在部署边界上完全独立，现实中常见三种拓扑：

- **跨组织直连**：外部 SaaS 托管平台（如 Anthropic 的 Claude Tag / Claude Managed Agents，或 GitHub Actions）作为 Platform，直接对接客户企业自建的 OAuth AS，或对接第三方服务（如 AWS STS、Datadog / PostHog 的 MCP 授权服务）。
- **同组织内部对接**：企业自己搭建内部 Agent 托管平台（Platform），对接本公司统一身份与授权服务（AS），用来给内部各类业务 API 和内部 MCP 服务器统一发票。
- **通过企业 IdP 中转收敛**：当企业同时使用多个外部 Agent 平台、内部又有几十个 MCP 服务器时，可以让企业统一身份提供方（如 Defakto、Okta）充当中间 AS，下游每个 MCP 服务器只需信任自家 IdP，而不必逐个对接每一家外部 Agent 平台（Anthropic 2026-12-08 文章）。

## 完整换票流程与 JWT 字段拆解

WAG 整个生命周期只有三个阶段：**一次性备案平台 → 平台按需签发短期 JWT → Agent 换短期 `access_token` 并调用 API**（`draft-carleton-workload-authz-grant-02` §3、§5、§6）。

```mermaid
sequenceDiagram
    participant Admin as AS 管理员
    participant Plat as Platform / WIP（持有平台私钥）
    participant Ag as Workload / Agent（持有唯一 sub）
    participant AS as 授权服务器（AS）
    participant RS as 资源服务器（RS / 目标 API）

    rect rgba(58, 124, 165, 0.12)
    Note over Admin,AS: 阶段 1：一次性 Platform Registration（整个平台只做 1 次，不登记具体 Agent）
    Admin->>AS: 备案平台 issuer URL + JWKS 公钥 URL + 多租户规则 + 本地权限策略
    end

    rect rgba(46, 139, 87, 0.12)
    Note over Plat,Ag: 阶段 2：按需创建 Agent 并签发短期 WAG JWT（不通知 AS 或 RS）
    Plat->>Ag: 创建实例，分配永久唯一的 Agent Identifier（sub）
    Plat->>Ag: 业务调用前用平台私钥现签短期 JWT（typ 为 oauth-wag+jwt）
    end

    rect rgba(212, 160, 23, 0.12)
    Note over Ag,RS: 阶段 3：RFC 7523 换票并调用（首次见到陌生 sub 也不拒绝）
    Ag->>AS: POST /token（grant_type=jwt-bearer + assertion=JWT + resource=RS，无 client_id）
    AS->>AS: 1. 核对 typ 与 iss/tenant 匹配唯一平台注册<br/>2. 用备案 JWKS 公钥验签，检查 aud/exp/jti<br/>3. 即使首次见到该 sub 也不拒绝，按本地策略算权限
    AS-->>Ag: 返回短期 access_token（受众绑定 resource，严禁签发 refresh_token）
    Ag->>RS: 请求业务接口（Authorization: Bearer access_token）
    RS->>RS: 按常规校验 access_token 与 aud
    RS-->>Ag: 返回业务数据
    end
```

### 阶段 1：一次性 Platform Registration（为什么不是客户端注册）

管理员只在 AS 里配置一次该平台（§6、§6.1）：

- 填入平台的 **`issuer` URL**（HTTPS 地址，不带查询参数和 fragment）。
- 配置获取平台公钥的方式：可以直接录入 JWK Set，但规范推荐使用 **JWKS URL** 或通过 `issuer` 发布的元数据（RFC 8414 / OIDC Discovery 的 `jwks_uri`）动态拉取，这样平台轮换签名密钥时管理员无需手工更新配置。
- 如果该平台的多家客户共享同一个 `issuer`（多租户 SaaS 平台），还必须登记区分本组织的字段（例如 `tenant` 或 `sub` 前缀，§6.3）。
- 设定本地授权策略：例如允许该平台下带某些声明（如 `roles`）的 Agent 获得哪些 scope，以及单平台可接纳的新 Agent 上限（§6.2、§10）。

规范明确强调：**这一步不是 OAuth 动态客户端注册（RFC 7591），不产出 `client_id` 或 `client_secret`，也完全不交换任何单个 Agent 的信息**（§2、§6）。

### 阶段 2 与阶段 3：真实 HTTP 换票报文

当 Agent 需要调用目标 API（例如 `https://api.example.com`）时，先从平台签发组件拿到一张刚签好的短期 WAG JWT，然后直接向 AS 的 token 端点发送标准的 **RFC 7523 `jwt-bearer`** 请求（`draft-carleton-workload-authz-grant-02` §5、MCP `ext-auth`）：

```http
POST /token HTTP/1.1
Host: as.example.com
Content-Type: application/x-www-form-urlencoded

grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer
&assertion=eyJ0eXAiOiJvYXV0aC13YWcrand0IiwiYWxnIjoiRVMyNTYiLCJraWQiOiJrZXktMjAyNi0xMCJ9...
&resource=https%3A%2F%2Fapi.example.com
```

这里有四条关键规则决定了 WAG 的安全特性（§5、§6.1）：

1. **不需要 `client_id` / `client_secret`**：AS 禁止要求为每个 Agent 单独注册 OAuth 客户端；信任来自平台私钥签名与平台备案记录。
2. **首次见面不拒绝（Just-in-Time 接纳）**：哪怕 AS 数据库里从来没见过这个 `sub`，只要签名来自已备案的平台、通过租户检查且符合本地策略，AS 就直接颁发 `access_token`。
3. **`resource` 参数把 token 锁死到目标 RS（RFC 8707）**：建议（MCP 扩展中为强制）在换票时带上 `resource`，AS 据此限制颁发的 `access_token` 受众（`aud`），防止一个接口的 token 被拿去调用另一个接口（详见 [[wiki/topics/architecture/oauth#Resource Indicators：把 token 绑到一个 API（RFC 8707）|OAuth：RFC 8707]]）。
4. **必须不发 `refresh_token`（`MUST NOT`），且 `access_token` 保持短期**：AS 严禁为 WAG 签发 `refresh_token`，且颁发的 `access_token` 有效期不应显著超过断言本身（§5）。票过期后由 Agent 重新向平台申请一张新 JWT 再换票即可——这样一旦平台停掉某个 Agent，或 AS 在策略里封禁单个 `sub`，旧票很快自然过期且无法悄悄续期。

此外，支持 WAG 的 AS 应在 RFC 8414 发现元数据中同时声明 `grant_types_supported` 包含 `urn:ietf:params:oauth:grant-type:jwt-bearer` 与 `authorization_grant_profiles_supported` 包含 `urn:ietf:params:oauth:grant-profile:wag`（`-02` §8），以便客户端区分 WAG 与其他 RFC 7523 断言用法。

### WAG JWT 结构与核心字段详解

把上面请求里的 `assertion` 解码，是一张标准非对称签名的 [[wiki/topics/architecture/jwt|JWT]]（示例改自 `draft-carleton-workload-authz-grant-02` §5.1）：

```json
// Header
{
  "typ": "oauth-wag+jwt",
  "alg": "ES256",
  "kid": "key-2026-10"
}

// Payload
{
  "iss": "https://acme.agents.platform.example",
  "sub": "agent/7f3d9as3",
  "aud": "https://as.example.com",
  "exp": 1785271980,
  "iat": 1785271680,
  "jti": "7d0f5a2b-93c8-4f0e-9c33-1b6a0e6d5f10",
  "tenant": "org_01J9EXAMPLE",
  "roles": ["databases-team"],
  "scope": "tickets:read comments:write",
  "nickname": "Database Migration helper"
}
```

| 位置 | 字段 | 必填 | 含义与安全约束 |
| --- | --- | --- | --- |
| Header | `typ` | 必填（`-02`） | 必须为 `oauth-wag+jwt`，遵循 RFC 8725 §3.11 防止同一签发方签出的其他类型 JWT 被冒充为 WAG |
| Header | `alg` / `kid` | 必填 | 非对称签名算法（如 `ES256`）与密钥编号；AS 只能用已备案 JWKS 中对应的公钥验签，**绝不能信任 JWT 自带的公钥或密钥 URL**（RFC 8725 §3.8、§3.10） |
| Payload | **`iss`** | 必填 | 平台签发方标识（HTTPS URL）。AS 用精确字符串匹配（RFC 7523 §3）查找对应的平台备案记录 |
| Payload | **`sub`** | 必填 | **Agent Identifier**，该 Agent 在平台内唯一、不可变、永不复用的不透明 ID；区分大小写，用于审计日志与单 Agent 封禁 |
| Payload | **`aud`** | 必填 | 目标 **AS** 的标识（AS 的 `issuer` URL，规范允许 AS 也兼容接受自己的 token endpoint URL）。防止给 A 授权服务器签的断言被截获后重放给 B 授权服务器 |
| Payload | **`exp`** | 必填 | 过期时间戳（Unix 秒），应设得很短（例如几分钟到 10 分钟），把断言万一泄露后的可用窗口压到最小 |
| Payload | `iat` / `jti` | 必填 | 签发时间（`iat`）与断言唯一编号（`jti`）；AS 可按 `(Platform, jti)` 做短期去重以实现单次使用防重放 |
| Payload | `tenant` | 多租户推荐 | 当多个客户组织共用同一 `iss` 时用来唯一区分租户（§6.3）；AS 必须把 `iss` 与租户校验绑定在一起 |
| Payload | `scope` / 自定义声明（如 `roles`） | 可选 | 平台声明的请求范围或角色属性；**最终给什么权限完全由 AS 本地策略决定**，AS 可以只授予其中子集（§5.1、§6.2） |
| Payload | `nickname` | 可选（`-02`） | 给人看的友好显示名（建议 ≤64 字符）。**严禁用于鉴权判定或作为唯一标识**，因为平台可随时改名、重名甚至模仿他人（§5.1、§10） |

> 容易搞错的一点：`aud` 写的是 **AS（换票前台）**，而 `POST /token` 表单里的 `resource`（RFC 8707）写的是 **RS（目标业务 API / MCP 服务器）**。前者限定「这张 WAG JWT 能拿去哪家 AS 换票」，后者限定「AS 换出来的 `access_token` 能拿去调哪个业务 API」。

## 真实文档化落地案例

WAG 不是停留在纸面上的设想，既有 AI Agent 平台的官方 beta 落地，也直接继承了云计算行业成熟多年的同类机制。

### 案例 1：Claude Tag / Claude Managed Agents 接企业 OAuth AS 与 MCP 服务器

2026-12-08，Anthropic 公开宣布在 **Claude Tag（公测）** 和 **Claude Managed Agents（私测，覆盖托管与自托管部署）** 中落地 WAG 支持，并联合生态伙伴推进实践（Anthropic WAG 文章与 Claude Tag `Federated agent access` 官方文档）：

- **Claude Tag 接企业自建 OAuth AS（官方配置实录）**：
  - 在 Slack 频道中，`@Claude` 以**频道级独立 Agent 身份**运行（而不是借用某个员工的个人账号；一对一私聊仍走个人账号，不适用联邦连接）。
  - 企业管理员在后台 **Federated agent access → Authorization servers** 填入企业 AS 的 Token endpoint 与 Issuer URL，并在自己 AS 侧完成一次性配置：
    - `iss`：`https://identity.anthropic.com/agents`
    - OIDC 发现文档：`https://identity.anthropic.com/agents/.well-known/openid-configuration`
    - `jwks_uri`：`https://identity.anthropic.com/agents/jwks.json`（仅允许 `ES256`）
    - `sub` 格式（遵循 IETF WIMSE 标识符格式）：`wimse://identity.anthropic.com/org/<orgId>/agent/<agentId>`（其中组织 ID 以 `org_` 开头，Agent ID 以 `cagt_` 开头）
    - `tenant`：当前企业组织 ID，与 `sub` 前缀对应
    - 断言有效期：10 分钟（允许最多 60 秒时钟偏差）
  - 运行时，真正发起 `POST /token` 换票和附带 `Authorization: Bearer` 头的是沙箱外部的 **Agent Proxy**——Claude 沙箱内部既拿不到企业长期密钥，也不直接执行换票流程。
  - **官方文档重点强调的租户检查（Subject Check）**：因为全球所有 Claude Tag 客户的 `iss` 都是 `https://identity.anthropic.com/agents`，所以只验签名和 `iss` 只能证明「这是 Anthropic 签的」，不能证明「这是我们公司自己的 Agent」。企业 AS **必须**校验 `sub` 匹配本组织的精确 Agent 列表或以本组织前缀 `wimse://identity.anthropic.com/org/<orgId>/agent/` 开头（或联合绑定 `iss` 与 `tenant`）。
- **Claude Managed Agents 与 MCP 生态**：
  - Claude Managed Agents 从凭证库动态签发 WAG，使长周期运行的 Agent 无需在配置里存静态 API Key 即可调用外部 MCP 服务器。
  - **MCP 官方扩展**：`modelcontextprotocol/ext-auth` 仓库已将基于 WAG 的 `workload-identity-federation.mdx` 列为实验性扩展，要求 MCP Client 使用 `typ: "oauth-wag+jwt"`、在 `POST /token` 中必填 `resource`（目标 MCP 服务器 URI），并由 AS 在元数据中声明 `urn:ietf:params:oauth:grant-profile:wag`。
  - **公开披露的生态接入方**：**Datadog** 与 **PostHog** 已在其 MCP 服务器中支持 WAG（Datadog 基于 Claude Managed Agents 构建的 Agent 通过 WAG 登录自家 MCP 服务器）；**CVS Health** 已将 Claude Managed Agents 通过 WAG 接入企业内部 MCP 服务器的参考架构；**Defakto**（已支持）与 **Okta**（建设中）作为企业级 IdP 层负责在多平台与多 MCP 服务器之间中转信任。

### 案例 2：老牌同类机制 Workload Identity Federation（GitHub Actions OIDC → AWS / GCP / Azure）

如果觉得 WAG 听起来似曾相识，那是对的——**WAG 的核心机制与云计算领域早已广泛落地的 Workload Identity Federation（WIF，工作负载身份联邦）完全同构**，区别在于 WAG 用标准 OAuth 2.0（RFC 7523 + RFC 8707）把这套模式统一到了通用 API 和 AI Agent / MCP 生态。

最经典的工业界例子是 **GitHub Actions OIDC 对接 AWS STS `AssumeRoleWithWebIdentity`**（替代在 GitHub Secrets 里存长期 `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`）：

1. **一次性备案平台**：管理员在 AWS IAM 创建一个 OIDC Identity Provider，指向 GitHub 的 Issuer `https://token.actions.githubusercontent.com`；再在目标 IAM Role 的 Trust Policy 中写死条件：
   - `aud` 必须等于 `sts.amazonaws.com`
   - `sub` 必须匹配指定仓库和分支，例如 `repo:my-org/my-repo:ref:refs/heads/main`（防止 GitHub 上任意其他仓库假冒换票）
2. **运行时按需换票**：Workflow 在 YAML 里声明 `permissions: id-token: write`，运行到部署步骤时向 GitHub OIDC Provider 领一张短期 JWT，再调用 AWS STS 的 `AssumeRoleWithWebIdentity` 接口，用这张 JWT 换取临时的 AWS 会话凭证（AccessKeyId + SecretAccessKey + SessionToken），再去操作 S3 / ECR / EKS。

同一套做法在另外两大云厂商和包管理生态也完全成立：

- **Google Cloud（GCP）**：创建 **Workload Identity Pool & OIDC Provider**（绑定 Issuer 和 Attribute Mapping / Condition，如校验 `assertion.repository`），让 GitHub Actions JWT 经 Google STS 换取短期令牌并模拟受限 Service Account。
- **Microsoft Azure**：在 Microsoft Entra ID 的 App Registration 或 User-Assigned Managed Identity 上配置 **Federated Identity Credential**（Issuer 为 `https://token.actions.githubusercontent.com`，`aud` 为 `api://AzureADTokenExchange`，绑定指定仓库/分支/环境），免去长期 Client Secret。
- **包发布场景**：[[wiki/topics/tooling/npm-trusted-publishers|npm Trusted Publishers]] 同样基于 GitHub Actions 等 CI 平台的 OIDC 短期 JWT 换取临时发包权限，不再在 CI 里存放长期 npm Token。

### 真实系统 × WAG 角色对照表

把几个真实系统横着摆在一起，就能一眼看清它们背后是同一张图纸：

| WAG 规范角色 | Claude Tag 接企业 OAuth AS | MCP `ext-auth` WIF 扩展 | GitHub Actions → AWS STS | GitHub Actions → GCP / Azure |
| --- | --- | --- | --- | --- |
| **Platform / WIP（签发方）** | Anthropic 平台（`iss: https://identity.anthropic.com/agents`） | Workload Identity Provider（如 K8s / SPIFFE / Agent 平台签发器） | GitHub Actions OIDC Provider（`https://token.actions.githubusercontent.com`） | GitHub Actions OIDC Provider（`https://token.actions.githubusercontent.com`） |
| **Workload / Agent** | 某个 Slack 频道的 `@Claude`（由 Agent Proxy 代为换票） | 作为工作负载运行的 MCP Client | 正在执行的某个 GitHub Actions Workflow Job | 正在执行的某个 GitHub Actions Workflow Job |
| **Agent Identifier（`sub`）** | `wimse://identity.anthropic.com/org/<orgId>/agent/<agentId>` | 唯一不透明工作负载 ID（如 `wl_7f3d9a53c1`） | `repo:<org>/<repo>:ref:refs/heads/main`（或环境/PR） | 同左，映射到 GCP `google.subject` 或 Azure Federated Credential 的 `subject` |
| **一次性备案内容** | 在企业 AS 备案 Anthropic `iss` + JWKS + 本组织 `sub` 前缀 / `tenant` | 在 AS 备案 WIP `iss` + JWKS + 本地策略 | AWS IAM OIDC Provider + Role Trust Policy（限定 `aud` 与 `sub`） | GCP Workload Identity Pool & Provider / Azure Federated Identity Credential |
| **AS（验签发票前台）** | 企业自建 OAuth 2.0 AS（或 Okta / Defakto） | 保护 MCP Server 的 OAuth 2.0 AS | AWS STS（`AssumeRoleWithWebIdentity`） | Google Cloud STS / Microsoft Entra ID Token Endpoint |
| **换票 `aud` 与目标限制** | `aud` = 企业 AS Issuer 或 token endpoint；`resource` = 目标 API | `aud` = AS Issuer；必填 `resource` = MCP Server URI | `aud` = `sts.amazonaws.com`；目标权限由 IAM Role 绑定 | GCP = Provider 完整资源名；Azure = `api://AzureADTokenExchange` |
| **RS（目标 API）** | 企业内部业务 API | MCP Server | AWS 业务服务（S3、ECR、ECS 等） | GCP API / Azure Resource Manager |

## 三代授权演进：之前怎么做？飞书 / Lark 是不是这样？

很多第一次接触 WAG 的同学都会追问：**「在 WAG 之前，大家都是怎么给机器人或 Agent 授权的？是不是拿真人的方式授权？平时用的飞书 / Lark 是不是也是这样？」**

把过去十几年的 API 与机器人授权放在一起看，正好分成三代。以大家熟悉的**飞书 / Lark 开放平台**（`open.feishu.cn` 公开文档）为例，它同时覆盖了第一代和第二代两种公开令牌模型：

![手绘三代演进对比图：从左到右展示三张卡片。第一代真人委派 OAuth（代表飞书 user_access_token，真人在场登录同意拿个人 Token，适合个人助手但无法无人值守且受员工离职影响）；第二代服务账号 / 静态密钥（代表 API Key 与飞书 tenant_access_token，靠长期 app_id + secret 换应用 Token，能后台运行但多 Agent 共用一把钥匙难归因难单撤）；第三代 WAG / 工作负载联邦（代表 Claude Tag WAG 与 GitHub OIDC → AWS，用平台短期 JWT 现换短期 access_token，兼顾无人值守、零长期静态密钥与单 Agent 独立审计撤销）](../../../raw/assets/wag-three-generations-auth.jpg)

1. **第一代：真人委派 OAuth（以人的身份授权）**
   - **怎么做**：用户真人在场通过浏览器登录并点击「同意授权」（OAuth 授权码 + PKCE 或设备码 RFC 8628），拿到代表该自然人的 token。飞书开放平台的 **`user_access_token`**、以及目前面向个人助手的 [[wiki/topics/ai/mcp-authorization|MCP 授权流程]] 都属于这一代。
   - **为什么还不够**：个人场景完全合理（Agent 帮张三读张三自己的云文档，理应用张三权限）。但一旦变成**团队共享频道里的 Agent**、**凌晨三点的无人值守巡检**或 **CI/CD 流水线**，没有具体自然人在场点授权；如果硬借某个员工的个人 token 顶替，还会出现「员工离职整个服务集体中断」「Agent 顺带继承了该员工全部私人数据权限」的经典反模式（另见 [[wiki/syntheses/architecture/machine-identity-and-agent-provisioning|机器身份与 Agent 节点自举授权范式]]）。
2. **第二代：服务账号 / 应用静态密钥（应用级共享身份）**
   - **怎么做**：在开放平台或云控制台预先建一个应用 / Service Account，发一对长期静态凭据（API Key、OAuth Client Credentials 的 `client_id` + `client_secret`，或飞书开放平台用 `app_id` + `app_secret` 换取的 **`tenant_access_token`** / **`app_access_token`**），后台程序无需用户登录即可直接调接口。
   - **飞书是不是这样？** 是的。飞书公开体系里，代表具体个人操作走第一代 `user_access_token`，不需要用户登录、代表应用或机器人自身在租户内操作走第二代 `tenant_access_token`（`app_access_token` 用于应用级平台操作及换票）。
   - **为什么到多 Agent 时代捉襟见肘**：如果整个团队只有一两个固定微服务或单一机器人，第二代足够好用。但如果一个 Agent 平台上动态跑着几十上百个不同用途的 Agent，共用一套 `app_id` + `app_secret` 或 API Key 就会踩中开头的三大痛点（分不清是谁、权限过大、撤销连坐）；为每个临时 Agent 都手工在开放平台新建一个应用，运维成本又完全扛不住。
3. **第三代：WAG / Workload Identity Federation（平台背书的独立工作负载身份）**
   - **怎么做**：彻底消除跨系统存放的静态长期密钥，由承载平台为每个 Agent 签发带唯一 `sub` 的短期非对称 JWT，运行时直接向目标 AS 换取短期、受众绑定、无 `refresh_token` 的 `access_token`。
   - **核心跃迁**：同时拿到第二代的「无人值守、脱离自然人生命周期」与第一代级别的「细粒度归因和独立权限控制」，同时不需要管理员逐个登记 Agent。

### 三代授权机制对照表

| 对比维度 | 第一代：真人委派 OAuth | 第二代：服务账号 / 静态密钥 | 第三代：WAG / 工作负载联邦 |
| --- | --- | --- | --- |
| **身份主体** | 具体自然人（User） | 整个应用 / 共享服务账号（App / Service Account） | 单个独立工作负载 / Agent（`Platform + sub`） |
| **凭据形态** | 短期 `access_token` + `refresh_token`（经人工登录或扫码换得） | 长期静态 API Key 或 `client_id`/`app_id` + `secret`（再换应用 token） | 平台短期非对称 JWT（无长期静态密钥）→ 换短期 `access_token`（**无 `refresh_token`**） |
| **授权方** | 自然人用户本人在场点击同意 | 管理员在控制台预注册应用并配置静态权限 | AS 管理员一次性备案平台信任 + 本地策略自动按声明判定 |
| **能否区分单个 Agent** | 只能区分到自然人，无法区分同一人名下或团队内多个后台 Agent | **不能**（共用同一密钥的 Agent 在日志里完全混在一起；除非逐个手工建应用） | **能**（每个 Agent 有不可变、永不复用的 `sub`，天然可审计） |
| **撤销粒度** | 按人或按某次用户授权撤销（人离职会连带中断自动化任务） | 按整把密钥 / 整个应用撤销（停一个失控 Agent 必须全量轮换密钥） | **按单个 Agent（`sub`）或单个角色规则精确封禁**，也可在平台侧停止签发，互不影响 |
| **典型代表** | 飞书 `user_access_token`、个人版 MCP OAuth 授权码流程 | 静态 API Key、OAuth Client Credentials、飞书 `tenant_access_token` / `app_access_token` | Claude Tag / Managed Agents WAG、MCP WIF 扩展、GitHub Actions OIDC → AWS STS / GCP / Azure |
| **最适合的场景** | 一对一个人助手，明确需要以当前用户身份访问个人数据 | 数量少且长期稳定的传统后端服务或单一机器人 | 多租户、高频动态创建销毁的自主 AI Agent、团队级 Bot、CI/CD 流水线 |

> 注：三代不是简单「谁淘汰谁」，而是分工清晰——**一对一个人助手**依然应该用第一代真人 OAuth（让 Agent 严格继承当前用户的权限边界）；**后台团队级 / 无人值守多 Agent** 场景才是第三代 WAG 替代第二代共享密钥的主战场。

## 工程限制与安全边界

在评估或自建支持 WAG 的授权服务器时，需要注意六个来自 IETF 草案（`draft-carleton-workload-authz-grant-02` §9、§10）和 Claude Tag 文档的具体工程边界：

1. **只覆盖「工作负载代表自己行事」，不解决「代表人类用户委派（On-Behalf-Of）」**：草案 Abstract 明确限定 WAG 只处理 Agent 以自身身份访问资源；如果业务需要同时表达「张三授权 Agent A 仅以张三名义执行某动作」，需与 OAuth Token Exchange（RFC 8693）等委派机制组合使用。
2. **多租户共享 `iss` 时漏校验租户字段是致命漏洞**：若多家客户共用同一个 `issuer`（例如 Claude Tag 的 `https://identity.anthropic.com/agents` 或 GitHub Actions 的 `https://token.actions.githubusercontent.com`），AS 只验签名和 `iss` 而不校验 `tenant` 或 `sub` 前缀，会导致**任何其他组织的 Agent 都能合法换到本组织的 `access_token`**（`-02` §6.3、§10）。
3. **当前草案的 WAG JWT 仍是 Bearer 断言，且 `jti` 防重放尚未强制**：如果 WAG JWT 在网络日志或代理中被截获，在短有效期内仍可能被第三方拿去换票。草案 §9 将发送方绑定（如结合 [[wiki/topics/architecture/dpop|DPoP]] 或 mTLS）以及是否强制要求 AS 按 `jti` 拒绝重放仍列为 Open Issues。
4. **首次见面即接纳可能引发 AS 状态膨胀**：因为新 Agent 无需在 AS 预注册，失控的 Platform 若批量创建成千上万个 `sub`，会在 AS 侧产生大量记录；AS 应按平台备案维度设置新 Agent 数量上限与速率限制（`-02` §10）。
5. **严禁拿 `nickname` 做鉴权或身份主键**：`nickname` 是平台可自由填写的展示名，不唯一、可随时修改，甚至可用相似字符仿冒他人，只能用于日志或界面展示（`-02` §5.1、§10）。
6. **标准与生态仍在早期演进期**：`draft-carleton-workload-authz-grant-02`（2026-11-02 发布，2027-05-06 到期）仍属于 IETF 个人探索性草案，尚未成为工作组正式 RFC；MCP `ext-auth` 中的 `workload-identity-federation` 也处于 `experimental` 阶段。部分产品实现与最新草案之间可能存在过渡差异（例如是否携带 `typ: "oauth-wag+jwt"`、`aud` 是单字符串还是单元素数组），对接时须以目标平台当前版本的 token 参考文档为准。

## 相关页面

- [[wiki/topics/architecture/oauth|OAuth]]：OAuth 2.0 角色、授权码流程、RFC 8707 Resource Indicators 与发现元数据基础
- [[wiki/topics/architecture/jwt|JWT]]：JWT 结构、非对称签名校验规则与 RFC 8725 常见攻击防御
- [[wiki/topics/architecture/dpop|DPoP]]：与 WAG 互补的应用层发送方绑定机制（RFC 9449），解决 Bearer 令牌被复制盗用的问题
- [[wiki/topics/systems/asymmetric-cryptography|非对称加密与数字签名]]：平台私钥签名与 AS 用 JWKS 公钥验签的密码学原理
- [[wiki/topics/ai/mcp-authorization|MCP 授权流程]]：面向人类用户的 MCP OAuth 授权码 + PKCE 流程，与 WAG 的无人值守模式互补
- [[wiki/syntheses/architecture/machine-identity-and-agent-provisioning|机器身份与 Agent 节点自举授权范式]]：无头节点与机器身份如何脱离自然人生命周期
- [[wiki/topics/tooling/npm-trusted-publishers|npm Trusted Publishers]]：基于 CI OIDC 短期 JWT 替代长期静态 npm Token 的同类工作负载联邦实践
