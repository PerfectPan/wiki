---
title: 工作负载身份联邦与无密钥客户端认证
description: 后端服务与 CI 任务如何在不存放静态 client_secret 和本地私钥的前提下，利用平台签发的工作负载 JWT 经受众收敛与公钥验签换取外部平台短期访问令牌
type: synthesis
category: architecture
created: 2026-12-29
updated: 2026-12-29
timestamp: 2026-12-29
tags:
  - auth
  - oauth
  - jwt
  - oidc
  - zero-trust
source_refs:
  - https://www.rfc-editor.org/rfc/rfc7523
  - https://www.rfc-editor.org/rfc/rfc8693
  - https://www.rfc-editor.org/rfc/rfc9068
  - https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md
  - https://kubernetes.io/docs/tasks/configure-pod-container/configure-service-account/
  - https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation
  - https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRoleWithWebIdentity.html
  - https://cloud.google.com/iam/docs/workload-identity-federation
---
# 工作负载身份联邦与无密钥客户端认证

## 问题

假设容器集群里有一个计费后端服务 `billing-worker`，需要代表应用 `app_billing_prod` 调用外部开放平台的 OAuth API。如果继续沿用静态 `client_secret`，或在配置里塞入一把长期私钥自签 `private_key_jwt`，会面临三个结构性问题：

1. **凭据与运行环境解耦**：静态密码或导出的私钥一旦泄露到日志、仓库或环境变量中，攻击者在任意联网机器上都能冒充该应用换票。
2. **无法区分具体调用方服务**：多个内部服务共用同一个 `client_secret` 时，外部平台无法识别实际发起换票的是哪个服务，也难以审计或单独回收。
3. **人工轮转成本高**：定时更换密钥需要逐个同步修改配置并重启实例，漏改任何一个调用方都会引发线上故障。

问题在于：业务代码、环境变量和配置文件里**既不存放静态 `client_secret`，也不存放应用私钥**，该如何向外部平台证明“我确实是 `billing-worker`，且已被允许代表 `app_billing_prod`”？

## 简答

把身份签发权交给已有的基础设施控制面，形成四段式信任链：**宿主机/编排底座核验进程并签发短期工作负载 JWT → 通过投影或 Token Exchange 把 `aud` 收窄到目标外部平台并压短有效期 → 外部授权服务器拉取底座公开的 JWKS 公钥验签 → 查询预先登记的 `(iss, sub) -> client_id / Role` 绑定表后签发短期 `access_token`**。签名私钥始终留在基础设施控制面内，业务进程从头到尾不接触私钥或静态密码。

## 综合结论

### 与引导开户长效令牌的分工

两类机器身份方案分别适用于不同的运行宿主：

- **没有统一编排底座的无头节点**（如用户自备开发机、边缘设备、独立虚拟机）：依赖人工在控制台领取一次性引导码，节点带设备指纹完成自举开户并落盘长期专属令牌。详见 [[wiki/syntheses/architecture/machine-identity-and-agent-provisioning|机器身份与 Agent 节点自举授权范式]]。
- **已有可信编排底座的工作负载**（如 Kubernetes Pod、云上托管容器、GitHub Actions / GitLab CI Runner）：控制面本身掌握节点完整性、命名空间与进程归属，可以直接持续签发并轮转分钟级到小时级的工作负载 JWT，业务侧无需落盘任何长期凭据。

### 端到端无密钥换票四步链路

以下时序图以 `billing-worker` 访问外部 OAuth 授权服务器为例，展示可选的内部 Token Exchange 步骤与直连换票过程：

```mermaid
sequenceDiagram
  participant W as 业务进程（billing-worker）
  participant A as 宿主机 Agent / 编排底座
  participant S as 内部 Token Exchange 服务（可选）
  participant E as 外部授权服务器（auth.partner.example）
  participant J as 平台 OIDC JWKS 端点

  Note over A,W: 1. 底座核验节点与进程后挂载并轮转原始工作负载 JWT
  A->>W: 写入临时文件或提供本地 Workload API（默认内部 aud）

  alt 底座支持按目标 aud 直接签发
    A-->>W: 直接签发面向 auth.partner.example 的短期 JWT
  else 原始 JWT 仅含内部默认 aud
    W->>S: 2. RFC 8693 Token Exchange（传 subject_token 与目标 audience）
    S->>S: 验签并核对调用方身份，用底座私钥现签短期 JWT
    S-->>W: 返回 aud 收窄、分钟级有效的 client_assertion
  end

  W->>E: 3. POST /oauth/token（带 client_id 与 client_assertion）
  E->>J: 拉取公开 JWKS 公钥（按 kid 匹配并缓存）
  J-->>E: 返回签名公钥
  E->>E: 4. 验签 + 核对 aud/exp/jti + 查（iss, sub）到 client_id 绑定表
  E-->>W: 返回短期 access_token（常见为 RFC 9068 JWT 格式）
```

四个关键环节的设计依据如下：

1. **底座完成进程核验并注入初始身份**：在容器编排环境中，常见实现包括 Kubernetes Projected ServiceAccount Token（kubelet 按配置周期自动挂载并轮转 token 文件）与 CNCF SPIFFE/SPIRE Workload API（先做节点证明，再核验调用进程的命名空间、ServiceAccount、容器或进程元数据，签发 JWT-SVID）。在 CI 环境中，则由 Runner 控制面为当前任务按需提供短期 OIDC token。
2. **必须把 `aud` 收窄到目标外部平台**：底座默认注入的原始身份 JWT 通常带有内部默认受众（如 `mesh.infra.example.com`）。如果直接把这种宽受众票据发给外部平台，一旦某个内部接收方恶意转发或被入侵，就能拿这张票据去外部平台冒充调用方（跨服务重放）。收敛 `aud` 有两条标准路径：
   - **签发时直接指定目标受众**：在 Kubernetes 的 `serviceAccountToken.audience` 配置或 CI 平台的 OIDC 请求参数里直接写入目标外部平台标识，省去一次额外的网络换票。
   - **运行时通过 RFC 8693 Token Exchange 换发**：当同一个进程需要调用多个互不信任的外部平台，或底层 Agent 只提供默认内部票据时，进程把原始 JWT 作为 `subject_token`（并附带 `subject_token_type`）发给内部令牌交换服务（STS），指定目标 `audience`（或 `resource`），由 STS 使用其配置的非对称签名密钥（如 `ES256`）现签一份分钟级有效、受众单一的专用断言 JWT。
3. **外部授权服务器做三项独立校验**：授权服务器从断言 Header 读取 `kid`，并依据白名单内的 `iss` 去对应公开 `jwks_uri` 获取公钥（密码学原理见 [[wiki/topics/systems/asymmetric-cryptography|非对称加密与数字签名]] 与 [[wiki/topics/architecture/jwt|JWT]]），随后依次校验：① 签名合法且 `alg` 在允许列表内；② `aud` 精确匹配自身、`exp` 未过期（以及可选的 `jti` 未重复）；③ `(iss, sub)` 出现在该 `client_id`（或云角色）预先审批通过的联邦绑定记录里。因此，同集群里的另一个服务 `order-worker` 即使拿到同一套底座私钥签发的合法 JWT，只要没登记绑定关系，也无法为 `app_billing_prod` 换票。
4. **“无密钥”不等于“不用密码学”**：整条链路依然依赖非对称数字签名，区别在于业务应用不再持有长期共享密码或私钥。解析 JWT 的 Header/Payload 只需 Base64URL 解码，不涉及私钥；私钥只用来生成第三段签名，验签方只持有公开公钥，从而把“验证身份的权限”和“签发身份的权限”彻底分开。

### 全链路三张 Token 的结构对照

在启用了 Token Exchange 的完整链路中，一次换票依次流转三张不同用途的 JWT。下表列出它们的核心字段差异（域名与标识均为示例占位符）：

| 阶段 | Token 类型 | 签发方 `iss` | 主体 `sub` | 受众 `aud` | 典型有效期 | 用途 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 原始工作负载 JWT（如 SPIFFE JWT-SVID） | `https://oidc.infra.example.com` | `spiffe://trust.example.com/ns/prod/sa/billing-worker` | `mesh.infra.example.com` | 小时级（自动轮转） | 证明进程归属哪个服务，用于内部校验或再交换 |
| 2 | 断言 JWT（`client_assertion`） | `https://oidc.infra.example.com` | `spiffe://trust.example.com/ns/prod/sa/billing-worker` | `https://auth.partner.example/oauth/token` | 分钟级（如 ≤5 分钟） | 按基于 RFC 7523 `client_assertion` 格式的联邦扩展证明换票请求受平台背书 |
| 3 | 外部访问令牌（如 RFC 9068 `at+jwt`） | `https://auth.partner.example` | 应用或用户身份标识 | `https://api.partner.example` | 小时级（如 1–2 小时） | 调用外部业务 OpenAPI 时的 Bearer 凭证 |

解码后的纯示意 Payload 对照如下（真实场景中三段式 JWT 的签名段由签发方私钥计算，禁止写入日志或代码仓库）：

```json
// 1. 原始工作负载 JWT Payload（SPIFFE JWT-SVID 示意）
{
  "iss": "https://oidc.infra.example.com",
  "sub": "spiffe://trust.example.com/ns/prod/sa/billing-worker",
  "aud": ["mesh.infra.example.com"],
  "iat": 1767000000,
  "exp": 1767003600
}

// 2. 经 RFC 8693 收窄受众后的 client_assertion Payload（示意）
{
  "iss": "https://oidc.infra.example.com",
  "sub": "spiffe://trust.example.com/ns/prod/sa/billing-worker",
  "aud": "https://auth.partner.example/oauth/token",
  "iat": 1767000000,
  "exp": 1767000300,
  "jti": "9f8c2b1a-4e3d-4c7a-8b1e-5d2a7f901234"
}

// 3. 外部平台返回的访问令牌 Payload（RFC 9068 at+jwt 示意）
{
  "iss": "https://auth.partner.example",
  "aud": "https://api.partner.example",
  "client_id": "app_billing_prod",
  "sub": "app_billing_prod",
  "scope": "billing:read invoices:write",
  "iat": 1767000001,
  "exp": 1767007201,
  "jti": "tok_74539201abcdef"
}
```

如果外部平台采用基于 RFC 7523 `client_assertion` 格式的工作负载联邦扩展（如放宽了 `sub == client_id` 约束的 `private_key_jwt` 变体），客户端在 `POST /oauth/token` 中提交 `client_id`、`client_assertion_type` 与第 2 张 JWT（详见 [[wiki/topics/architecture/oauth|OAuth]]）。另一些云平台则通过外部 STS 端点交换临时云凭据（如 RFC 8693 Token Exchange 或 `AssumeRoleWithWebIdentity`），原理同样是“JWKS 公钥验签 + 受众校验 + `(iss, sub)` 绑定映射”。

### 公开工业界实现对照

| 实现 | 原始工作负载身份 | 交换/认证协议 | 目标端绑定对象 | 典型应用场景 |
| --- | --- | --- | --- | --- |
| **Microsoft Entra Workload Identity Federation** | 外部 OIDC JWT（如 K8s SA Token、GitHub Actions OIDC） | 基于 RFC 7523 `client_assertion` 格式的联邦扩展（直接作 `client_assertion`） | 应用注册下的 Federated Identity Credential（`issuer`、`subject`、`audiences`） | 跨云或 CI 调用 Microsoft Graph / Azure API |
| **AWS IRSA（IAM Roles for Service Accounts）/ IAM OIDC Federation** | K8s Projected SA Token 或外部 OIDC JWT | `sts:AssumeRoleWithWebIdentity`（传入 `WebIdentityToken` 与 `RoleArn`） | IAM Role 信任策略中的 `aud` 与 `sub` 条件 | EKS Pod 或 CI 任务换取短期 AWS STS 凭据 |
| **GCP Workload Identity Federation** | 外部 OIDC JWT / AWS 签名身份 / SPIFFE JWT | RFC 8693 STS Token Exchange | Workload Identity Pool Provider 与 IAM Principal 绑定 | 跨云或自建集群访问 Google Cloud API |
| **npm Trusted Publishers** | GitHub Actions / GitLab CI 签发的短期 OIDC token | 平台 OIDC 换取短期发布凭据 | npm 包配置中绑定的仓库与工作流标识 | CI 无长期 npm token 自动发包，见 [[wiki/topics/tooling/npm-trusted-publishers|npm Trusted Publishers]] |

## 使用限制

1. **强依赖基础设施底座与公开可达的 JWKS**：只有部署在已启用工作负载身份（如 K8s OIDC Discovery 或 SPIRE）且外部平台能拉取对应 JWKS 公钥的运行环境才能直接接入。个人开发机没有宿主机工作负载证明，本地联调通常需要改由开发者个人 SSO 临时申请测试环境凭据；完全脱离可信编排底座的独立脚本或第三方 SaaS 无法使用这套模式，只能退回双密钥平滑轮转等静态密钥治理方案。
2. **遗留非 OIDC 运行时需要出站认证代理过渡**：部分老集群仅签发私有格式票据，外部授权服务器无法通过标准 OIDC JWKS 验签。常见过渡方案是在调用方 SDK 中识别该运行环境，把换票请求转交给受信任的内部出站认证代理（Egress Auth Proxy）：代理核验遗留票据后，改用代理自身的标准 OIDC 身份签发 `client_assertion` 转发给外部平台。
3. **`aud` 格式、时钟偏差与短期缓存边界**：`aud` 校验通常采用精确字符串匹配，多写或少写协议前缀（`https://`）或路径尾斜杠都会直接触发 `invalid_client`。分钟级断言对机器系统时间敏感，宿主机需要保持 NTP 同步以防时钟漂移导致误拒。此外，`client_assertion` 应在每次换票或刷新时现取现用，不要作为长效凭据缓存复用；如果授权服务器启用了 `jti` 防重放，缓存复用同一断言还会被直接拒绝。
4. **JWT 格式 `access_token` 带来体积增长与解析假设变化**：现代 OAuth 端点按 RFC 9068 返回的三段式 JWT `access_token` 往往携带 `scope` 列表与声明信息，长度远高于几十字节的随机 opaque token（通常数百字节至数 KB，携带较多权限或声明时可达 1KB–4KB）。调用方应从标准响应字段 `access_token` 读取，避免按固定前缀或短长度做校验与截断，并在网关 Header、缓存键与存储字段上预留充足容量（通常建议 ≥4KB）。
5. **只消除换票阶段的长效密钥，不解决业务 `access_token` 被复制重放**：若最终颁发的第 3 张 `access_token` 仍是普通 Bearer 凭证，它在有效期内一旦泄露到日志或抓包中，仍可被异地原样重放。需要防范凭证脱离调用方设备被滥用时，应叠加短有效期、mTLS 或 [[wiki/topics/architecture/dpop|DPoP]] 发送方绑定机制。

## 相关页面

- [[wiki/topics/architecture/oauth|OAuth]]：客户端认证方式对照、`private_key_jwt`（RFC 7523）请求参数与校验规则。
- [[wiki/topics/architecture/jwt|JWT]]：三段式 JWS 结构、Base64URL 明文解码与常见签名攻击防御。
- [[wiki/topics/architecture/dpop|DPoP]]：在取得 `access_token` 之后，进一步将业务请求绑定到客户端私钥的发送方约束机制。
- [[wiki/topics/systems/asymmetric-cryptography|非对称加密与数字签名]]：为何跨系统验签必须采用私钥签名与公钥验签。
- [[wiki/topics/tooling/npm-trusted-publishers|npm Trusted Publishers]]：CI OIDC 无长期 token 发布在软件包供应链中的具体应用。
- [[wiki/syntheses/architecture/machine-identity-and-agent-provisioning|机器身份与 Agent 节点自举授权范式]]：无统一编排底座的无头节点如何通过临时引导码开户建立机器身份。
