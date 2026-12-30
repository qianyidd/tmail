# tmail — Cloudflare Workers + D1 临时邮箱

只收不发、免注册的临时邮箱服务，基于 **Cloudflare Workers (TypeScript) + D1 + Email Routing Catch-all**，**仅绑定 D1 一个资源**（无需 R2、无需 KV）。

## 主要特性

- **收信解析**：使用 `postal-mime` 解析 MIME，支持中文主题、GBK/UTF-8、base64 / quoted-printable、嵌套 multipart。
- **验证码提取**：自动识别中英文验证码，在列表与详情页高亮并支持一键复制。
- **安全渲染**：HTML 邮件经 `HTMLRewriter` 消毒并配合严格 CSP 在沙盒 `iframe` 内渲染，默认拦截远程图片；附件只记录文件名与大小，不存盘、不提供下载。
- **单管理员后台（`/admin`）**：前台不暴露任何后台入口。后台可实时修改网站名、副标题、自定义背景图（前端 canvas 压至 ≤1920px WebP 0.8 且 ≤1MB，服务端二次校验后存 D1，通过 `/background.webp?v=...` 带 ETag 长缓存输出）、背景不透明度、Turnstile 开关、自定义前缀开关、多域名启停/设默认、邮件保留时长/每地址最多封数/单封大小上限，修改立即生效无需重新部署。
- **防滥用**：接口按 IP（IPv6 按 `/64`）限流、后台登录防爆破、Turnstile 开启时仅在生成/设置地址时校验一次并记住 30 分钟、自定义前缀关闭时 API 同步拒绝并拦截 `admin`/`postmaster`/`abuse` 等保留词。
- **过期清理**：通过 Worker Cron Trigger 定时清理过期邮件与过期限流记录。

---

## 目录结构

```text
tmail/
├── package.json
├── tsconfig.json
├── wrangler.toml.example     # 配置示例（仅 D1 绑定 + Cron）
├── schema.sql                # D1 建表 SQL
├── scripts/
│   ├── build-assets.mjs      # 将前端 JS/CSS 打包为 src/generated/client-assets.ts
│   ├── parse-eml.mjs         # 使用 postal-mime 本地测试解析 .eml
│   └── send-eml.mjs          # 向本地 wrangler dev 投递 .eml 测试邮件
├── test/eml/                 # 测试邮件样例（中文 GBK 验证码 / HTML / 附件）
└── src/
    ├── index.ts              # Worker 入口（fetch / email / scheduled）
    ├── env.ts                # 环境变量与绑定类型
    ├── api.ts                # 前台与只读 API
    ├── admin.ts              # 管理员后台 API 与 /background.webp 输出
    ├── mail.ts               # Email Routing 收信与定时清理
    ├── settings.ts           # D1 settings / domains 读写
    ├── address.ts            # 随机前缀、自定义前缀校验、保留词
    ├── session.ts            # 管理员会话 Cookie 与 Turnstile 30 分钟通行 Cookie
    ├── turnstile.ts          # Turnstile 服务端校验
    ├── ratelimit.ts          # D1 + 内存限流
    ├── sanitize.ts           # HTMLRewriter 邮件消毒与沙盒 CSP
    ├── code.ts               # 验证码提取
    ├── views.ts              # 前台与后台 HTML 渲染
    ├── util.ts               # 工具函数（加密、Cookie、JSON、同源校验）
    └── client/
        ├── style.css         # 样式（荷塘绿、直角、深浅色、移动端适配）
        ├── app.js            # 前台交互逻辑
        └── admin.js          # 管理员后台逻辑（含背景图前端 canvas 压缩）
```

---

## 手动部署（Wrangler）

### 前置条件

- 一个 Cloudflare 账号，免费计划即可（Workers + D1 + Email Routing 都在免费额度内）
- 至少一个已经托管在该 Cloudflare 账号上的域名，用来收信（例如 `example.com`，收信地址就是 `xxx@example.com`）
- 本机装有 Node.js 18 或更高版本

### 1. 克隆仓库并安装依赖

```bash
git clone https://github.com/qianyidd/tmail.git
cd tmail
npm install
npx wrangler login
```

`wrangler login` 会打开浏览器让你授权登录 Cloudflare 账号，按页面提示完成即可。

### 2. 创建 D1 数据库并初始化表结构

```bash
npx wrangler d1 create tmail
```

复制命令输出的 `database_id`，把 `wrangler.toml.example` 复制为 `wrangler.toml`，将 `REPLACE_WITH_YOUR_D1_DATABASE_ID` 替换为实际 ID（Windows PowerShell 用 `Copy-Item wrangler.toml.example wrangler.toml`）：

```bash
cp wrangler.toml.example wrangler.toml
```

执行建表 SQL（远程库）：

```bash
npm run db:init:remote
```

### 3. 部署 Worker

```bash
npm run deploy
```

部署成功后会输出一个 `https://tmail.<你的子域>.workers.dev` 地址，先打开确认页面能出来。此时还没有管理员密码，后台会提示未配置，下一步设置。

### 4. 设置管理员密码与会话密钥（Secrets）

管理员密码、会话签名密钥、Turnstile Secret 全部走 Cloudflare Worker Secrets，不要写进 `wrangler.toml`，也不要提交到 Git：

```bash
# 1) 设置管理员密码（至少 8 位，登录 /admin 用）
npx wrangler secret put ADMIN_PASSWORD

# 2) 设置会话签名密钥（至少 32 位随机字符，可用下面命令生成一段随机十六进制）
#    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npx wrangler secret put SESSION_SECRET
```

> 修改 `ADMIN_PASSWORD` 后，旧的管理员会话会自动失效。

### 5. 登录后台添加域名

1. 手动在浏览器访问 `https://tmail.<你的子域>.workers.dev/admin`（前台页面没有任何入口链接）。
2. 输入刚设置的 `ADMIN_PASSWORD` 登录。
3. 在「域名管理」中添加你的收信域名（可添加多个并设置默认域名）。
4. 顺便在后台把网站名、自定义前缀开关、背景图等按需改好，保存后立即生效，不用重新部署。

### 6. 绑定自己的域名（可选）

想用自己的域名打开网站（例如 `https://tmail.example.com`），在 Cloudflare 控制台进入 **Workers 和 Pages → tmail → 设置 → 域和路由 → 添加 → 自定义域**，填入域名保存即可，证书会自动签发。只用 workers.dev 地址也能正常收信，这一步可以跳过。

### 7. 配置 Email Routing 收信（必做）

部署完还不能收信，必须按下一节给每个收信域名开启 Email Routing 并把 Catch-all 指向本 Worker。

### 8. 验证

1. 打开网站，生成一个地址。
2. 用任意邮箱给这个地址发一封测试邮件。
3. 回到网站，10 秒内收件箱应出现这封信；验证码类邮件还会自动提取验证码并高亮。

收不到时先查：域名是否已在后台添加并启用、Email Routing 的 Catch-all 是否指向本 Worker、MX 记录是否已生效（新开 Email Routing 后 DNS 可能要等几分钟）。

### 更新部署

拉取新代码后重新执行 `npm install && npm run deploy` 即可。D1 里的邮件、设置和背景图不会被覆盖；如果新版本改了 `schema.sql`，再执行一次 `npm run db:init:remote`（建表语句带 `IF NOT EXISTS`，可重复执行）。

---

## 为每个域名配置 Email Routing（必做）

> **重要**：在后台「域名管理」里添加域名只是让 Worker 愿意接受发往该域名的邮件，**并不等于该域名已经能收信**。每一个收信域名都必须在 Cloudflare 控制台完成以下配置：

1. 进入 Cloudflare Dashboard → 选择对应域名 → **Email（电子邮件）→ Email Routing（电子邮件路由）**。
2. 如果是首次使用，按页面指引启用 Email Routing，让 Cloudflare 自动添加所需的 **MX / SPF / TXT** DNS 记录。
3. 切到 **Routing rules（路由规则）** 标签页。
4. 找到底部的 **Catch-all address（兜底地址）**：
   - 状态设为 **Enabled（已启用）**；
   - Action（操作）选择 **Send to a Worker（发送到 Worker）**；
   - Destination（目标）选择本项目部署的 Worker（例如 `tmail`）；
   - 点击 **Save（保存）**。
5. 如果你有多个临时邮箱域名，对**每一个域名**重复第 1–4 步，并在 `/admin` 后台的「域名管理」中全部添加并启用。

---

## 配置 Cloudflare Turnstile（可选）

如果不开启 Turnstile，前台完全不会加载 Turnstile 脚本。如需启用：

1. 进入 Cloudflare Dashboard → **Turnstile** → **Add widget（添加小组件）**。
2. 填写小组件名称，在 **Domains（域名）** 中添加前台访问域名（本地测试可加 `localhost`），Widget Mode 建议选 **Managed**。
3. 创建后会获得 **Site Key** 和 **Secret Key**：
   - **Secret Key** 通过命令行写入 Worker 环境变量（后台不保存、不回显）：
     ```bash
     npx wrangler secret put TURNSTILE_SECRET_KEY
     ```
   - **Site Key** 登录 `/admin` 后填入「Turnstile Site Key」输入框，并勾选「开启 Cloudflare Turnstile 人机验证」保存。
4. 若开启了开关但缺少任意一个 Key，后台会明确提示配置错误，前台会按“未开启”放行，不会被锁死。

---

## 只读 API（便于脚本取验证码）

所有邮箱地址会自动转小写，接口仅支持读取与按地址查询：

- **查询邮件列表**：
  ```http
  GET /api/mailbox/<address>?limit=20
  ```
- **获取最新一封邮件**（可选 `?since=<毫秒时间戳>`，无更新时 `message` 为 `null`）：
  ```http
  GET /api/mailbox/<address>/latest
  ```
  返回示例：
  ```json
  {
    "ok": true,
    "address": "abc123def456@example.com",
    "message": {
      "id": "...",
      "subject": "【示例服务】登录验证码：482916",
      "code": "482916",
      "text": "...",
      "attachments": [],
      "receivedAt": 1767063600000
    }
  }
  ```
- **获取指定邮件详情**：
  ```http
  GET /api/mailbox/<address>/<id>
  ```

---

## 本地开发与 `.eml` 测试

1. 在项目根目录新建 `.dev.vars`（已在 `.gitignore` 中忽略）：
   ```ini
   ADMIN_PASSWORD=your-dev-password
   SESSION_SECRET=0123456789abcdef0123456789abcdef
   ```
2. 初始化本地 D1：
   ```bash
   npm run db:init:local
   ```
3. 启动本地开发服务：
   ```bash
   npm run dev
   ```
4. 验证 `test/eml/` 中的 3 个测试邮件样例能否被 `postal-mime` 正确解析：
   ```bash
   npm run test:parse
   ```
5. 启动 `npm run dev` 并在 `/admin` 添加并启用 `example.com` 后，可直接向本地 Worker 投递样例邮件：
   ```bash
   node scripts/send-eml.mjs test/eml/01-zh-code-gbk.eml demo@example.com
   node scripts/send-eml.mjs test/eml/02-html-nested.eml demo@example.com
   node scripts/send-eml.mjs test/eml/03-with-attachments.eml demo@example.com
   ```

---

## 安全与隐私说明

- 临时邮箱地址本身就是钥匙：任何知道地址的人都能查看该地址的邮件。随机地址为 12 位（约 62 bit 熵），自定义前缀请勿用于重要账号。
- `admin`、`postmaster`、`abuse` 等保留地址既不能作为自定义前缀，也不会接收邮件，避免被用于域名验证类滥用。
- 邮件正文只在 D1 中保留设定时长（默认 24 小时），到期由 Cron 自动清理；附件不存储、不提供下载。
- 管理员密码与会话密钥只通过 Worker Secrets 注入，不写入代码仓库；修改管理员密码后旧会话自动失效。

## 说明

本项目为个人自用项目，由 AI（Claude）按站长给定的规格编写，站长负责需求、测试与部署。欢迎提 Issue 和 PR。

## License

[MIT](LICENSE)
