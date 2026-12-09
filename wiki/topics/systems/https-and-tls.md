---
title: HTTPS、TLS 1.3 与 SSL 证书
description: 系统拆解 X.509 证书结构、三级证书链本地零联网校验、TLS 1.3 一次来回握手与两套密钥分工、ECDHE 密钥协商原理、HTTPS 代理抓包机制及 Service Worker 证书报错排查
type: topic
category: systems
created: 2026-12-09
updated: 2026-12-09
timestamp: 2026-12-09
tags:
  - https
  - tls
  - certificate
  - security
  - network
source_refs:
  - https://www.rfc-editor.org/rfc/rfc8446
  - https://www.rfc-editor.org/rfc/rfc5280
  - https://www.rfc-editor.org/rfc/rfc9162
  - https://www.w3.org/TR/service-workers/
  - https://www.chromium.org/Home/chromium-security/root-ca-policy/
---

# HTTPS、TLS 1.3 与 SSL 证书

## 摘要

HTTPS（Hypertext Transfer Protocol Secure，安全超文本传输协议）本质上是**跑在 TLS（Transport Layer Security，传输层安全协议）加密通道之上的 HTTP**。它同时解决网络通信中的两个核心问题：**防偷听**（用双方协商出的对称会话密钥加密所有传输数据）与**防冒充**（用 CA 签发的数字证书与签名证明对方确实是目标域名对应的服务器，而不是中途拦截流量的中间人）（RFC 8446）。

日常口语里仍常把数字证书叫作「SSL 证书」，因为 TLS 的前身是 1990 年代 Netscape 推出的 SSL（Secure Sockets Layer）；如今旧版 SSL 与 TLS 1.0/1.1 均已废弃，公网主流协议是 **TLS 1.3（RFC 8446）** 和逐步退场的 **TLS 1.2**。

## SSL 证书到底是什么，为什么会报证书错误

SSL 证书（技术标准为 **X.509 公钥证书**，RFC 5280）可以理解成服务器在互联网上的**电子身份证**，由公认的权威机构 **CA（Certificate Authority，证书颁发机构）** 核验域名归属后盖章签发。它把「一个域名」和「一把公钥」绑定在一起，让浏览器能确认自己正在跟真正的服务器说话。

如果把一份二进制 X.509 证书里的核心内容转成类 JSON 结构来看，真正起作用的字段其实只有四个（外加有效期）：

```json
{
  "subject": {
    "common_name": "*.example.com",
    "subjectAltName": ["app.example.com", "*.example.com"]
  },
  "public_key": "网站公钥（公开，任何人都能看）",
  "not_before": "2026-01-01T00:00:00Z",
  "not_after": "2026-12-31T23:59:59Z",
  "issuer": "RapidSSL TLS RSA CA G1",
  "signature": "签发者用自己的私钥，对上面所有内容算出 SHA-256 摘要后生成的数字签名"
}
```

这里有一条底线不能记混：**私钥绝对不会写进证书**。证书本身是完全公开的文件，任何人连上 443 端口都能拿到；与 `public_key` 配对的**网站私钥**始终锁在服务器本地硬盘或硬件安全模块（HSM）里，绝不对外发送。

现实中浏览器、命令行工具或程序报「SSL 证书错误」，几乎都可以归入四类原因：

1. **证书过期或域名不匹配**：当前时间晚于 `not_after`，或者访问的域名不在证书的 `subjectAltName`（SAN，主体备用名称）列表里（例如证书只签给了 `www.example.com`，却用来服务 `api.example.com`）。
2. **客户端系统时间错乱**：设备时钟比真实时间快了一年或倒退回几年前，导致原本合法的证书落在有效时间窗口之外。
3. **中间人代理替换了自签证书，但系统未信任**：本机抓包工具（Charles、Whistle）、公司网络审计网关或测试环境代理拦截了流量，用自己签发的假证书替换了网站原证书，而客户端操作系统或容器的信任库里没有安装该代理的根证书。
4. **精简容器或老旧系统缺少根证书包**：例如精简版 Alpine / `scratch` Docker 镜像默认没有安装 `ca-certificates` 根证书包，或者十年前的老系统早已停止安全更新，内置根证书列表残缺或过期。

### 证书不是 HTTPS 发明的

数字证书的出现比 Web 和 HTTPS 更早，并不是为浏览器临时造出来的工具：

- **1978 年**：Loren Kohnfelder 在 MIT 毕业论文中首次提出「公钥证书（Public-Key Certificate）」的概念，用第三方签名把公钥和身份绑定起来。
- **1988 年**：国际电信联盟（ITU-T）发布 **X.509** 标准，最初用于 X.500 目录服务的身份认证，奠定了沿用至今的证书结构。
- **1994–1995 年**：Netscape 设计 SSL 并推出 HTTPS，把 X.509 证书大规模带入浏览器与公网通信。

今天同一套 X.509 与公钥签名体系也广泛用于 HTTPS 之外的场景：操作系统对 App 和安装包的代码签名（macOS 公证、Windows Authenticode）、服务网格与企业设备接入中的 **mTLS（双向 TLS 认证）**、银行 U 盾、电子签章以及 S/MIME 加密邮件。

## 为什么旧电脑能认识今天刚注册的新域名

这是一个很直观的疑问：一台几年前出厂的电脑，不可能提前把今天刚注册的新网站写进本地名单，为什么浏览器打开新站点照样亮出安全锁？

答案在于**操作系统和浏览器出厂预装的不是「网站名单」，而是全球约 150 家权威根 CA（Root CA）的公钥**。这些根证书的有效期往往长达 20–25 年，作为整条信任链条最顶端的起点（**信任锚**）存在本机硬盘里。

只要今天刚上线的新域名，拿着其中任何一家受信任的根 CA（或其逐级授权的中间 CA）签发的证书来见浏览器，旧电脑就能用本地早就存好的根公钥，通过数学验签顺着链条把这张新证书认出来。关于「私钥签名、公钥验签」为何不可伪造，见 [[wiki/topics/systems/asymmetric-cryptography|非对称加密与数字签名]]。

不过，超级老旧的设备或停止更新的系统依然会在两类情况下报错：

- **预装的根证书自身过期**：最具代表性的事件是 **2021 年 9 月 30 日 Let's Encrypt 的老根证书 `DST Root CA X3` 过期**。尽管 Let's Encrypt 早就切换到了自有的新根证书 `ISRG Root X1`，但大量从未收到系统更新的老旧 Android 手机、老版本 macOS 与嵌入式设备本地只有旧根证书，当天集体出现 HTTPS 校验失败。
- **新成立的根 CA 不在老系统名单中**：如果一台老电脑十年没更新系统，后来才通过审计进入主流信任列表的新根 CA，在它眼里就是陌生机构。

为了摆脱老旧操作系统不再推送根证书更新的拖累，现代主流浏览器纷纷开始维护独立于操作系统的根证书库：Chrome 推出了跨平台的 **Chrome Root Store**（随 Chrome 浏览器自身高频更新），Firefox 长期维护自己的 **Mozilla NSS** 根证书库。

## 三级证书链：从上往下签发，从下往上零联网校验

真实公网上的网站证书几乎都不是由根 CA 直接签发的，而是采用**三级结构：根证书（Root CA）→ 中间证书（Intermediate CA）→ 网站证书（Leaf Certificate）**。这样做是为了隔离风险——根 CA 的私钥常年离线封存在物理断网的硬件保险库中，只偶尔取出给中间 CA 签发授权；日常成千上万张网站证书的在线签发交给中间 CA 完成，即使某个中间 CA 出现安全事故，也只需吊销该中间 CA，不必替换全世界几十亿台设备里的根证书。

![手绘示意图：三级证书链的签发与本地零联网校验。左侧向下箭头展示根私钥给中间证盖章、中间私钥给网站证盖章，并强调私钥绝不写进证书；中间三张卡片展示根证书、中间证书与网站证书字段，右侧括号标注网站证与中间证由服务端一次打包发来；右侧向上箭头展示客户端查域名与有效期后依次用中间公钥和本机根公钥纯本地验签，耗时低于 1 毫秒且零网络请求，最后用网站公钥验证 CERT Verify](../../../raw/assets/https-certificate-chain.jpg)

### 签发：从上往下盖章

1. **根证书（如 DigiCert Global Root G2）**：链条最顶端的信任锚，由根 CA 用自己的根私钥给自己签名（自签名），随操作系统或浏览器出厂预装到用户硬盘里。
2. **中间证书（如 RapidSSL TLS RSA CA）**：根 CA 审核中间机构后，用**根私钥**对中间证书内容的 SHA-256 哈希指纹签名，把签名写进中间证书的 `signature` 字段。
3. **网站证书（如 `*.example.com`）**：中间 CA 确认申请者拥有该域名控制权后，用**中间私钥**对网站证书内容的 SHA-256 哈希指纹签名，生成最终部署到网站服务器上的证书。

### 校验：从下往上，纯本地零联网

客户端连上服务器、拿到证书后，校验方向正好反过来，而且**整个验链过程不需要发任何网络请求，纯靠本机 CPU 运算即可在 1 毫秒内完成**：

1. **核对基本条件**：检查网站证书的 `subjectAltName` 是否匹配当前访问的域名，当前本机系统时间是否落在 `not_before` 与 `not_after` 之间。
2. **用中间公钥验网站证书**：客户端不需要上网去查中间证书在哪——**服务器在握手时已经把「网站证书 + 中间证书」整套打包发了过来**。客户端直接取出中间证书里的 `public_key`，验证网站证书的 `signature`，确认网站证书确实是该中间 CA 签发且未被篡改。
3. **用本机根公钥验中间证书**：根据中间证书的 `issuer` 字段，在本机硬盘预装的根证书库里查出对应根 CA 的公钥，验证中间证书的 `signature`，确认该中间 CA 确实拿到了根 CA 的盖章授权。
4. **验 `CertificateVerify`（证明持有私钥）**：走完前三步，浏览器只确认了「这张证书里的**网站公钥**是真的」，但证书是公开的，黑客也能去官网抄一张真证书原样发给你。因此服务端还必须在握手里用**网站私钥**对当前握手记录做一次现场签名（`CertificateVerify`）；客户端用刚才已经信任的网站公钥验过这个签名，才能最终确信对面确实握着对应的网站私钥。

### 两个常见延伸问题

- **Nginx 漏配中间证书链（缺少 fullchain）**：运维部署 HTTPS 时，如果把单独的网站证书（`cert.pem`）而不是拼接了中间证书的完整链文件（`fullchain.pem`）配给 Nginx 的 `ssl_certificate`，服务端握手时就只发网站证书、漏发中间证书。部分桌面浏览器会尝试顺着证书里的 AIA（Authority Information Access）地址临时补拉中间证，或者命中本地缓存而侥幸打开页面；但 `curl`、`wget`、Node.js、移动端 App 或精简容器不会自动兜底，直接报证书链不完整错误（另见 [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]]）。
- **证书提前被吊销怎么知道？（OCSP Stapling 与吊销清单）**：验链本身零联网，但如果某网站私钥泄露、证书在到期前就被 CA 吊销了怎么办？早期浏览器会在握手时临时向 CA 的 OCSP（Online Certificate Status Protocol）服务器发一次 HTTP 查询，结果既拖慢建连速度、容易因 CA 节点波动卡死页面，还会把「用户正在访问哪个网站」泄露给 CA。现代主流做法有两个：一是 **OCSP Stapling（服务端装订）**，由网站服务器定期提前向 CA 拉取带 CA 签名的有效回执，握手时夹带在消息里发给客户端，客户端照样零额外联网；二是 Chrome 的 **CRLSets** 与 Firefox 的 **CRLite**，由浏览器厂商定期汇总高危吊销名单并压缩推送到客户端本地离线比对。

## TLS 1.3 一次来回握手与两套密钥的分工

用 `curl -vI https://app.example.com` 观察一次 TLS 1.3 连接时，终端会连续打印出十几行 `(OUT)` 和 `(IN)` 日志，很容易让人误以为客户端和服务端来来回回通信了五六趟：

```text
*  CAfile: /etc/ssl/cert.pem                     # 1. 本机根证书库路径（信任锚）
* TLSv1.3 (OUT), TLS handshake, Client hello (1): # 2. [去程] 客户端发支持套件 + 客户端临时公钥(ECDHE)
* TLSv1.3 (IN),  TLS handshake, Server hello (2): # 3. [回程打包①] 服务端选定参数 + 服务端临时公钥 → 双方算出会话密钥
* TLSv1.3 (IN),  TLS handshake, Encrypted Extensions (8): # 4. [回程打包②] 从这里开始已经加密，传 ALPN 等扩展
* TLSv1.3 (IN),  TLS handshake, Certificate (11): # 5. [回程打包③] 服务端发来完整证书链（网站证 + 中间证）
* TLSv1.3 (IN),  TLS handshake, CERT verify (15): # 6. [回程打包④] 服务端用网站私钥对握手摘要做现场签名
* TLSv1.3 (IN),  TLS handshake, Finished (20):    # 7. [回程打包⑤] 服务端整场握手完整性校验码
* TLSv1.3 (OUT), TLS handshake, Finished (20):    # 8. [确认] 客户端本地验链+验签通过，发回 Finished 并紧跟加密 HTTP 请求
* SSL connection using TLSv1.3 / AEAD-AES256-GCM-SHA384   # 9. 正式通信采用 AES-256-GCM 对称加密
```

实际上，**TLS 1.3 整个握手只有 1 个网络来回（1-RTT，One Round-Trip Time）**（RFC 8446 §2）。日志里连续的 5 行 `(IN)` 并不是发了 5 趟网络包，而是服务端在收到 `Client hello` 后，把 `Server hello`、`Encrypted Extensions`、`Certificate`、`CERT verify`、`Finished` **打包在一起一次性发回来的**。客户端全部核验通过后，发回自己的 `Finished` 并且可以立刻在同一个网络包里紧跟着发出加密后的 HTTP 请求。

![手绘示意图：TLS 1.3 一次来回握手与三把钥匙分工。上半区展示客户端发 Client Hello 带临时公钥，服务端一次性打包发回 Server Hello、EncryptedExtensions、Certificate、CERT Verify 与 Finished，客户端本地验链验签后发回 Finished，随即进入 AES-256-GCM 对称加密通信；下半区用三张卡片对照证书长期公私钥、ECDHE 临时公私钥与对称会话密钥各自的生命周期与职责](../../../raw/assets/tls13-handshake-and-keys.jpg)

### 彻底分清三把钥匙（两对公私钥 + 一把会话密钥）

很多人学 HTTPS 时最大的困惑，是把「证书公私钥」「临时密钥」「会话密钥」搅成了一锅粥。其实只要先记住一个比喻就能理顺：**真正加密网页和 API 数据的，是一把像「加密压缩包密码」一样的对称会话密钥（如 AES-256-GCM）**。

HTTPS 采用的是**非对称 + 对称混合加密架构**：

- **非对称运算很慢**，CPU 开销比硬件加速的对称加密（AES-GCM / ChaCha20-Poly1305）高出几个数量级，所以工程上绝不用它来直接加密几兆字节的网页、图片或接口响应，只用它在握手瞬间办两件小事：**确认身份**和**商量密码**。
- **在现代 TLS 1.3 中，这两件事还被明确拆给了两对完全独立的非对称密钥**，各干各的，互不串岗：

| 密钥 | 类型 | 生命周期 | 谁持有 | 唯一职责 |
| --- | --- | --- | --- | --- |
| **网站证书公私钥**（RSA / ECDSA） | 非对称密钥对 | 数月到约 1 年（行业正逐步缩短上限） | 公钥写在证书里公开；私钥锁在服务器 | **只做身份认证**：私钥签 `CERT verify`，公钥供客户端验签。**在 TLS 1.3 中不加密任何业务数据，也不加密会话密钥** |
| **ECDHE 临时公私钥**（X25519 / P-256） | 非对称密钥对 | **单次连接现生成，握手完立即销毁** | 客户端和服务端**各自**生成一对，只交换临时公钥 | **只做密钥协商**：双方结合对方发来的临时公钥和自己的临时私钥，各自算出相同的共享秘密 |
| **对称会话密钥**（AES-256-GCM 等） | 单把对称密码 | 仅限当前 TCP/TLS 连接有效 | 客户端和服务端算出来**完全相同** | **真正加密通信**：像压缩包密码一样，高速加密后续全部 HTTP 请求头、Cookie 和响应体 |

> 为什么老教材常说「浏览器用证书里的公钥加密一个随机密码发给服务器」？那描述的是旧版 **TLS 1.2 RSA 密钥交换模式**，当时确实把证书公私钥兼用来传密码；但这种模式缺乏前向安全，**TLS 1.3（RFC 8446）已经把它彻底移除**。现代 TLS 1.3 里，证书公私钥纯粹只负责身份校验。

## 会话密钥怎么「传过去」：RSA 挂锁 vs ECDHE 零传输

知道了最终通信靠的是两端相同的对称会话密钥，下一个最容易卡壳的问题就是：**客户端和服务器一开始隔着不安全的公网，这把相同的「压缩包密码」到底是怎么送到对方手里的？**

![手绘对比图：上半栏展示旧版 TLS 1.2 RSA 密钥交换，客户端生成随机密码 K 后用服务器公钥上锁寄出，服务器用私钥开锁拿到 K，缺陷是未来私钥泄露会导致历史抓包全被解密；下半栏展示 TLS 1.3 ECDHE 密钥协商，以公开底数 5、除数 23 为例，客户端藏秘密 6 发 8、服务器藏秘密 15 发 19，各自算出共同密码 2，密码本身从未在网上传输且秘密用完即毁](../../../raw/assets/tls-key-exchange-rsa-vs-ecdhe.jpg)

### 老办法（旧版 TLS 1.2 RSA）：用单向挂锁寄密码箱

在早期的 RSA 密钥交换模式里，流程确实是「传密码」：客户端本地生成一个随机密码 `K`（Pre-Master Secret），拿服务器证书里的公开公钥像单向挂锁一样把它锁进密文箱子发给服务器，服务器用自己的证书私钥开锁取出 `K`。

这个做法虽然直观，却有一个致命的长期隐患——**没有前向安全（Forward Secrecy）**：攻击者即使今天解不开密文，也可以把经过光纤的加密流量全部录下来存进硬盘；哪怕三年后服务器证书私钥因为漏洞、员工离职或设备报废泄露了，攻击者就能拿着这把长期私钥把过去三年录下的所有历史流量全部解密（「秋后算账」）。

### 新办法（TLS 1.3 ECDHE）：密码本身零传输，两边各自算出来

TLS 1.3 强制使用基于 **ECDHE（Elliptic Curve Diffie-Hellman Ephemeral，临时椭圆曲线迪菲-赫尔曼）** 的密钥协商（RFC 8446 §4.2.8）。核心思想颠覆直觉：**最终的会话密钥从头到尾没有在网络上发送过哪怕 1 个字节，而是双方在公开信道的眼皮底下各自算出了同一个数**。

真实生产环境用的是大数椭圆曲线（如 X25519），背后的代数结构可以用一组心算就能验算的小数字 **Diffie-Hellman 示例**彻底看懂：

1. **公开约定两个参数**（明文广播，窃听者全程看见）：底数 `g = 5`，模数（除数）`p = 23`。
2. **客户端行动**：在心里藏一个秘密数字 `a = 6`（绝不发给任何人），计算公开值 `5^6 mod 23 = 15625 mod 23 = 8`，把 `8` 随 `Client hello` 明文发给服务器。
3. **服务器行动**：在心里藏一个秘密数字 `b = 15`（绝不发给任何人），计算公开值 `5^15 mod 23 = 19`，把 `19` 随 `Server hello` 明文发给客户端。
4. **两边各自合算最终密码**：
   - 客户端拿收到的 `19` 结合自己的秘密 `6` 计算：`19^6 mod 23 = 2`；
   - 服务器拿收到的 `8` 结合自己的秘密 `15` 计算：`8^15 mod 23 = 2`。

为什么一定相等？因为背后只是初等幂运算的交换律：

`(5^15)^6 mod 23 = 5^(15 × 6) mod 23 = (5^6)^15 mod 23 = 2`

回看网络上飞过的全部数据包：窃听者只看到了 `5`、`23`、`8`、`19`，**共同密码 `2` 从未在网上出现过一个字节**。把模数换成几百位的大数或椭圆曲线群后，已知公开结果反推秘密数字（离散对数难题 / ECDLP）在现有算力下不可行。

更重要的是，握手一结束，客户端的临时秘密 `6` 和服务器的临时秘密 `15` 立刻从内存销毁（这就是 `Ephemeral` 临时性的含义）。以后即使网站的长期证书私钥不幸泄露，攻击者也完全解不开之前录下来的任何历史流量——因为长期证书私钥只签过一次 `CERT verify`，从未加密过会话密钥，这就是**前向安全（Forward Secrecy）**。

> 注：真实 TLS 1.3 中，双方算出的共同结果（Shared Secret）还会经过 **HKDF** 密钥派生函数，结合本次握手的完整上下文摘要，派生出客户端写密钥、服务端写密钥等多把具体会话密钥（RFC 8446 §7.1）。

## 攻防三连问：黑客为什么冒充不了？

理解握手和证书链后，往往会冒出三个非常尖锐的攻防追问：

### 1. 老办法里服务器公钥是公开的，用公开的钥匙锁出来的难道不是明文？

不是。非对称加密的公钥就像一把**按下去就能锁上、但只有私钥才能打开的单向挂锁**——虽然人人手里都有公钥，但知道「怎么锁」并不能反推出「怎么开」。如果中间人截获了客户端发出的密文箱子，他既解不开原密码，又因为没有服务器私钥而无法偷看内容；即使他干脆把箱子掉包成自己用公钥锁的新密码发给服务器，两端最终持有的会话密钥就会不一致，紧接着在核对 `Finished` 握手校验消息时立刻报错并断开连接。

### 2. 黑客能不能找合法 CA 给自己签一张真证书（配黑客自己的公钥）来冒充目标网站？

两条路都会被堵死：

- **拿着自己域名（如 `evil.com`）的合法证书冒充 `app.example.com`**：虽然这张证书能顺利通过根 CA 的数学验签，但在浏览器校验的第 1 步——核对证书的 `subjectAltName`（SAN）是否匹配用户访问的域名 `app.example.com` 时，直接校验失败并拦截。
- **直接向 CA 申请签发 `app.example.com` 的证书**：CA 不会凭申请者口头自报就发证，必须通过 **DCV（Domain Control Validation，域名控制权验证）**——典型做法是要求申请者在 `app.example.com/.well-known/acme-challenge/` 下放入指定随机文件（HTTP-01），或在 `app.example.com` 的权威 DNS 里添加指定 TXT 记录（DNS-01）。只要黑客没有攻破目标网站的服务器或 DNS 解析权，就拿不到任何合法 CA 签发的 `app.example.com` 证书。

### 3. 那这套体系真的牢不可破吗？现实中仅有的两条破防路

密码学没有魔法，攻破证书信任链在现实中基本只有两条路：

1. **攻破用户终端**：诱导用户或借由设备管理权限，把攻击者自己的假根证书安装进受害者的操作系统信任库。企业审计软件和抓包代理本质上走的正是这条路（区别在于由用户或管理员主动授权）。
2. **攻破信任链上游（CA 机构自身被黑或违规签发）**：最著名的真实案例是 **2011 年荷兰权威 CA 机构 DigiNotar 遭入侵**——攻击者潜入其签发系统，直接用受信任的 CA 私钥为 `*.google.com` 等数百个域名签出了货真价实的假证书，用于大规模中间人监听。事件曝光后，主流浏览器和操作系统厂商紧急吊销并将 DigiNotar 彻底逐出根证书名单。

为了堵住「个别 CA 偷偷给别人域名签假证却没人知道」的漏洞，行业引入了 **CT（Certificate Transparency，证书透明度，RFC 9162）**：受信任 CA 每签出一张公开网站证书，必须把证书写入公开可审计、只追加不可篡改的 CT 公共日志，并在证书或握手中附带 SCT（Signed Certificate Timestamp）回执；Chrome、Safari 等现代浏览器会强制校验 SCT，缺失直接拒连。这样一来，任何异常签发都会在几分钟内被域名所有者的 CT 监控捕获告警。

## 信任锚、HTTPS 代理与 Service Worker 证书报错排查

把整套机制剥到最底层，只剩下一句本质：**密码学只能传递信任，不能凭空制造信任**。签名可以把「你信任的根 CA」无损传递给中间 CA，再传递给网站证书，但链条最顶端总得有一个不靠网络验证、直接物理预装在本机里的起点——操作系统和浏览器自带的根证书库（信任锚）。

![手绘示意图：上半栏展示 Charles 或 Whistle 等本机抓包代理在用户手动信任代理根证书后，把浏览器到服务器的 1 条 HTTPS 通道劈成 2 段，中间以明文查看与改写流量；下半栏左侧解释黑客因缺少管理员权限装不进受害者根证书库会被浏览器红屏拦截，以及高敏 App 采用证书锁定的额外防线；下半栏右侧解释自动化测试容器开启忽略证书错误参数时，普通页面与监控上报能放行，但 Chromium 对持久化后台代理 Service Worker 仍强制校验信任链并抛出 SecurityError](../../../raw/assets/https-proxy-and-sw-boundary.jpg)

### 为什么 Charles / Whistle 能解开 HTTPS 抓包？

本机抓包工具并没有破解 AES 或 ECDHE，而是把原本「浏览器 ↔ 目标服务器」的 **1 条加密通道劈成了 2 段**：

1. **先注入信任锚**：配置抓包时，用户用管理员权限把 Charles / Whistle 自己生成的根证书手动装进操作系统信任库并设为「始终信任」。
2. **段 ①（浏览器 ↔ 代理）**：当浏览器访问 `https://app.example.com` 时，代理截下连接，用自己的代理根私钥现场动态签发一张域名写着 `app.example.com` 的自签证书递给浏览器。浏览器顺着验链查到了刚装进本机的代理根证书，验收通过，与代理建立第一段加密连接。
3. **段 ②（代理 ↔ 目标服务器）**：代理再以普通客户端身份去连真正的 `app.example.com`，走真实公网 CA 证书建立第二段加密连接。
4. **中转明文**：数据在代理进程的内存里从段 ① 解密成明文（供开发者查看、断点、改包），再重新加密通过段 ② 发给真实服务器。

**黑客为什么照搬这套做法会被浏览器红屏挡住？** 因为黑客在公共 Wi-Fi 或路由器里只能截流量，没有受害者电脑的管理员权限，往操作系统里塞不进自己的假根证书。黑客一发假证书，浏览器往上连不到任何信任锚，直接弹出红屏拦截；如果网站启用了 **HSTS（HTTP Strict Transport Security）**，浏览器甚至连「高级 → 继续前往」的逃生按钮都不会提供。

对于银行、支付或高安全敏感原生 App，即使设备机主自己装了代理根证书也不允许抓包，常见防线是 **证书锁定（Certificate Pinning / Public Key Pinning）**——在 App 代码里直接写死自家服务器公钥的 SHA-256 指纹。连接时除了走系统验链，还会比对公钥指纹，发现被代理换了钥匙就立刻断开。（注：Web 浏览器早年曾推出过 HTTP 层的 HPKP，但因运维配置失误极易把自家站点长期锁死，现已被主流浏览器移除；目前主要谨慎用于原生 App，且通常会内置多把备用 Pin 以防证书轮换引发故障。）

### 实战延伸：普通页面能打开、监控能上报，为什么偏偏 Service Worker 报 `SecurityError`？

在前端线上稳定性治理中，经常会遇到一条非常迷惑的报错：

```text
SecurityError: Failed to register a ServiceWorker: An SSL certificate error occurred when fetching the script.
```

诡异之处在于：报错出现时，同一个访问里的**普通网页已经顺利加载出来了，前端监控 SDK 也把这条报错通过 HTTPS 上报回来了**，唯独 Service Worker 注册死在 SSL 证书错误上。

最常见的根因出现在**自动化测试 / 拨测容器或带代理的受控浏览器环境**里：

- 容器出口经过了一层企业代理或测试拦截代理，代理替换了自签证书，但容器镜像里没有安装这枚代理的根证书；
- 测试脚本为了先让页面跑起来，往往会给无头浏览器加上忽略证书错误的全局开关（如 Chromium 的 `--ignore-certificate-errors` 或 Playwright 的 `ignoreHTTPSErrors: true`）；
- 这类开关会放行普通文档导航和普通 XHR/`fetch` 请求，因此页面能打开、监控上报接口也能发出去；
- 但 **Service Worker 是可以跨页面持久驻留后台、拦截同源下所有后续请求的后台代理脚本**，一旦在不可信网络中被中间人注入恶意脚本，污染会长期残留在客户端。因此 Chromium 与 W3C 规范对 Service Worker 注册执行更严格的安全校验（W3C Service Workers §4.5）：只要证书链无法连上受信任的根证书，即使普通页面被忽略错误开关放行，拉取和注册 Service Worker 依然会直接拒绝并抛出 `SecurityError`（除非显式使用 `--ignore-certificate-errors-spki-list` 等针对特定公钥指纹的测试参数）。

排查这类线上报错时，应遵循两个判断原则：

1. **先看影响面，绝不按错误文案全局屏蔽**：如果报错在全网多地区、多普通用户设备、多类浏览器上同时出现，说明很可能是线上站点证书过期、CDN 边缘节点漏配中间证书链或证书切换事故，属于真实线上故障，绝不能用全局过滤报错文案掩盖。
2. **集中于单一代理或测试容器时，修复信任库并按来源隔离**：如果报错只集中在特定自动化测试集群或代理出口，根治办法是把代理根证书正式写入容器信任库（如 Linux 下的 `update-ca-certificates`）；若监控告警侧需要降噪，也应按测试环境或拨测流量来源隔离，而不是按报错文案盲目屏蔽。

### 常用本机与线上核查命令

- **macOS 钥匙串访问（Keychain Access）**：左侧区分「系统根证书（System Roots，只读的操作系统内置信任锚）」与「系统（System，管理员手动装入的公司或抓包代理根证书，排查 Charles / Whistle / 企业代理证书时看这里）」。
- **Linux / macOS 系统根证书文件路径**：macOS 常见 `/etc/ssl/cert.pem`；Debian / Ubuntu 常见 `/etc/ssl/certs/ca-certificates.crt`；Alpine 精简容器若缺少根证书需安装 `ca-certificates` 包并更新证书库。
- **Chrome 证书管理器**：地址栏打开 `chrome://certificate-manager`，可区分查看 Chrome Root Store 内置根证书与本机手动导入的证书。
- **查看完整握手与服务端实际下发的证书链**：

```bash
# 查看 TLS 1.3 握手各阶段与生效加密套件
curl -vI https://app.example.com

# 展开服务端下发的完整证书链（核对是否漏发中间证书）
openssl s_client -connect app.example.com:443 -servername app.example.com -showcerts </dev/null
```

## 工程限制与常见误区

1. **HTTPS 只保传输链路，不替代应用层鉴权与防窃取**：TLS 保护的是数据包在网络传输过程中不被窃听和篡改，无法防止浏览器内的 XSS 窃取凭证、后端日志泄露 token，或木马把 token 复制到异地重放（后一类问题需要 [[wiki/topics/architecture/dpop|DPoP]] 或 mTLS 解决）。
2. **证书有效期内仍可能大面积握手失败**：除了服务端漏配中间证书链（缺少 fullchain），老旧客户端缺失新根证书、系统时钟偏差、以及代理环境未注入根证书都会导致客户端拒连。
3. **首次 TLS 建连耗时不可忽视**：虽然 TLS 1.3 已将握手从 TLS 1.2 的 2-RTT 压缩到 1-RTT（配合会话复用 0-RTT 更短，但 0-RTT 数据存在重放风险，RFC 8446 §8），新实例冷启动或新建长连接时仍要叠加 TCP 三次握手与 TLS 握手耗时，短超时 RPC 需区分建连超时与请求超时（另见 [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]]）。

## 来源与相关页面

- RFC 8446（The Transport Layer Security (TLS) Protocol Version 1.3）：https://www.rfc-editor.org/rfc/rfc8446
- RFC 5280（Internet X.509 Public Key Infrastructure Certificate and CRL Profile）：https://www.rfc-editor.org/rfc/rfc5280
- RFC 9162（Certificate Transparency Version 2.0）：https://www.rfc-editor.org/rfc/rfc9162
- W3C Service Workers Specification：https://www.w3.org/TR/service-workers/
- Chromium Root CA Policy（Chrome Root Store）：https://www.chromium.org/Home/chromium-security/root-ca-policy/
- Let's Encrypt DST Root CA X3 Expiration (September 2021)：https://letsencrypt.org/docs/dst-root-ca-x3-expiration-september-2021/
- `raw/assets/https-certificate-chain.jpg`、`raw/assets/tls13-handshake-and-keys.jpg`、`raw/assets/tls-key-exchange-rsa-vs-ecdhe.jpg`、`raw/assets/https-proxy-and-sw-boundary.jpg`：按本页内容绘制的手绘风格示意图
- [[wiki/topics/systems/asymmetric-cryptography|非对称加密与数字签名]]
- [[wiki/topics/systems/computer-network|Computer Network]]
- [[wiki/topics/architecture/software-release-and-ops|软件发布与运维]]
- [[wiki/topics/architecture/dpop|DPoP]]
