# 微信公众号服务端（WeChat Server）

用于微信公众号登录验证码签发、Access Token 托管、自定义菜单管理及回调安全审计的 Go 服务端，内置基于 Vite + React 18 + Tailwind CSS 的现代化管理控制台。

当前版本：`v0.2.1`

## 核心功能

- **微信登录验证**：用户向公众号发送「验证码」或点击 `USER_VERIFICATION` 菜单项，均会获得 `crypto/rand` 生成的 6 位一次性验证码（支持单 OpenID 30 秒防刷冷却）。
- **Access Token 自动托管**：提前 5 分钟自动刷新，记录微信返回错误码且不覆盖未过期的有效 Token；后台修改 `AppID` / `AppSecret` 后立即触发刷新，并在控制台首页实时展示有效状态与剩余时间。
- **双模式微信回调安全校验**：
  - `GET /api/wechat` 与 `POST /api/wechat` 统一强制校验微信 SHA1 签名（常量时间比较）及 ±5 分钟防重放时间戳窗口，空 Token 直接拒绝；
  - 完整支持微信公众号 **明文模式** 与 **安全模式（AES-256-CBC 自动加解密、`msg_signature` 校验与 AppID 校验）**；
  - 支持配置公众号原始 ID（`ToUserName`，形如 `gh_...`）校验接收方，并强制校验发送者 `FromUserName` 符合微信 OpenID 格式规范。
- **完善的回调审计日志**：数据库表 `wechat_audit_logs` + 结构化系统日志 + 控制台「回调审计日志」页面，完整记录每次回调及外部换取 OpenID 的来源 IP、User-Agent、Query 参数、加密模式、验签结果、OpenID、原始 XML 与 AES 解密明文（不落盘验证码明文），支持多条件筛选、详情弹窗与一键清理。
- **现代化管理控制台**：
  - 全站路由强制登录，未登录统一跳转独立登录页 `/login`，启动时自动校验真实后端会话并在 `401` 失效时自动回退登录；
  - 超级管理员登录后首页 `/` 默认直接展示微信后台配置，**所有配置项（含 Token / AppSecret / EncodingAESKey / SMTP 凭证 / GitHub Secret）默认明文显示**，支持一键复制、32 位随机 Token 生成及显式「保存配置 / 撤销修改」；
  - 公众号菜单编辑器内置实时 JSON 语法校验、一键格式化与同步至微信；
  - 内置防限流版本更新检查（服务端 10 分钟缓存 + GitHub Releases 重定向降级）。
- **存储灵活**：默认使用 SQLite，支持配置 MySQL（`SQL_DSN`）和 Redis（`REDIS_CONN_STRING`，用于会话、验证码与防刷冷却）。

## 快速部署（二进制）

从 [Releases](https://github.com/HunterWangwei/wechat-server/releases) 下载对应平台的可执行文件：

```bash
chmod +x wechat-server
mkdir -p logs
./wechat-server --port 3000 --log-dir ./logs
```

访问 `http://服务器IP:3000`。首次默认超级管理员账号为 `root`，密码为 `123456`，**请登录后立即修改密码**。

## Docker 部署

推荐直接拉取 GitHub Container Registry 预构建镜像：

```bash
docker run -d --name wechat-server --restart always \
  -p 3000:3000 \
  -v "$(pwd)/data:/data" \
  ghcr.io/hunterwangwei/wechat-server:v0.2.1
```

或从本地源码构建镜像：

```bash
docker build -t wechat-server .
docker run -d --name wechat-server --restart always \
  -p 3000:3000 \
  -v "$(pwd)/data:/data" \
  wechat-server
```

## 从源码构建

前端使用 Vite 构建并输出至 `web/build`，随后在 Go 编译阶段通过 `//go:embed web/build` 嵌入二进制文件：

```bash
# 1. 构建前端
cd web
npm install
REACT_APP_VERSION=v0.2.1 npm run build

# 2. 构建后端
cd ..
go mod download
go build -ldflags "-s -w -X 'wechat-server/common.Version=v0.2.1'" -o wechat-server
```

## 微信公众号配置

在微信公众号后台「设置与开发 → 基本配置 → 服务器配置」中填写：

- **服务器地址（URL）**：`https://你的域名/api/wechat`（可在控制台顶部一键复制）
- **令牌（Token）**：与本服务控制台「令牌（Token）」保持一致（可使用控制台一键生成 32 位随机 Token）
- **消息加解密密钥（EncodingAESKey）**：在公众号后台生成后填写至本服务控制台（明文模式可留空，安全模式必填）
- **消息加解密方式**：支持 **明文模式** 与 **安全模式（推荐）**，服务端会根据 `encrypt_type=aes` 自动识别并加解密

在控制台额外推荐配置：

- **公众号原始 ID（`WeChatOwnerID`）**：填写公众号的原始 ID（形如 `gh_xxxxxxxxxxxx`，对应回调 XML 中的 `ToUserName`；**注意不要填写个人 OpenID**）。填写后将拒绝发往非本公众号的回调请求；留空则不校验接收方。

默认自定义菜单 JSON：

```json
{
  "button": [
    {
      "type": "click",
      "name": "登录验证",
      "key": "USER_VERIFICATION"
    }
  ]
}
```

## 环境变量

| 变量名 | 说明 |
|---|---|
| `PORT` | 监听端口（默认 `3000`） |
| `REDIS_CONN_STRING` | 启用 Redis（用于会话、验证码与防刷冷却），例如 `redis://default:password@127.0.0.1:6379` |
| `SESSION_SECRET` | 固定会话密钥（多实例或重启保持登录态建议配置） |
| `SQL_DSN` | 使用 MySQL 替代 SQLite，例如 `root:123456@tcp(127.0.0.1:3306)/wechat_server` |
| `SQLITE_PATH` | 自定义 SQLite 数据库路径（默认 `wechat-server.db`） |
| `GITHUB_TOKEN` | 可选，用于提高服务端检查 GitHub 更新时的 API 速率配额 |

## 外部集成 API

以下接口供外部业务系统（如 New API）调用，需在请求头中携带 `Authorization: <访问令牌>`（在控制台「个人与令牌」页面生成）：

- `GET /api/wechat/access_token`：获取当前缓存的微信公众号 `access_token` 及剩余有效秒数。
- `GET /api/wechat/user?code=<code>`：通过 6 位验证码一次性换取对应用户的微信 OpenID（同时写入回调审计日志）。

## 更新日志

详见 [CHANGELOG.md](CHANGELOG.md)。
