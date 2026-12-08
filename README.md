# Steps

面向个人账号的 Zepp Life 手动步数提交工具,线上地址 **<https://steps.foxtang.com>**。

- **前端**:`public/` 原生 HTML/CSS/JS,Apple HIG 风格设计(见下方「UI 设计规范」)
- **后端**:`functions/api/steps.js` 同源 Cloudflare Pages Function,封装 Zepp Life(华米)内部 API 的完整登录与提交流程
- **测试**:`tests/steps.test.js`,node:test + mock fetch,不出网
- **部署**:Cloudflare Pages 项目 `steps-foxtang-com`(Direct Upload 模式,自定义域已绑定)

> 本项目复刻自 [greymon226/Zepp-Life](https://github.com/greymon226/Zepp-Life)(原项目为 GitHub Pages + 独立 Cloudflare Worker),改为单 Pages 项目 + 同源 Pages Functions 架构。UI 于 v2 重设计为 Apple 风格。

## 目录

```
.
├── public/                     # 静态前端(Pages 输出目录)
│   ├── index.html              # 单页应用,三个 tab(步数/账号/日志)
│   ├── static/
│   │   ├── css/style.css       # 全部样式,Apple HIG 设计令牌(CSS 变量)
│   │   └── js/app.js           # 全部交互逻辑(无框架、无依赖)
│   └── tutorial/               # 微信步数绑定教程(Markdown + 图片)
├── functions/
│   └── api/
│       └── steps.js            # POST /api/steps 的服务端实现(核心)
├── tests/
│   └── steps.test.js           # 后端测试(mock fetch 注入)
├── docs/
│   └── zepp-life-api.md        # Zepp Life 内部 API 协议详解(四步流程)
├── AGENTS.md                   # 给 AI 维护者的操作指南
├── wrangler.jsonc              # Pages 配置(输出目录 public)
└── package.json                # scripts: dev / test / check
```

## 工作原理(端到端)

```
浏览器(public/index.html + app.js)
  │  账号凭据只存浏览器 localStorage,不上传任何存储
  │  POST /api/steps  {user, password, steps}
  ▼
functions/api/steps.js(Pages Function,同源)
  │  ① AES-128-CBC 加密账号密码(key/IV 硬编码,与 Zepp 客户端一致)
  │     POST https://api-user.zepp.com/v2/registrations/tokens
  │     → 303 重定向,从 Location 提取 access token(429 限流自动重试 1 次)
  │  ② POST https://account.huami.com/v2/client/login(手机/邮箱两套参数)
  │     → login_token + user_id
  │  ③ GET  https://account.{huami,huami-us,huami-cn}.com/v1/client/app_tokens
  │     → app_token(三个备用域名顺序回退)
  │  ④ POST https://api-mifit{,-us,-cn}.huami.com/v1/data/band_data.json
  │     → 提交当天运动数据(DATA_JSON_TPL 模板替换日期+步数)
  ▼
返回 {success, message, log}  — log 是逐步执行日志,前端「日志」tab 展示
```

协议细节(请求头、参数、加密方式、data_json 结构)见 [docs/zepp-life-api.md](docs/zepp-life-api.md)。

### 关键常量与约束

| 项 | 值 | 说明 |
|---|---|---|
| 步数范围 | 1 ~ 98,800 | 服务端与前端双重校验,超限被 Zepp 拒绝 |
| AES Key/IV | `xeNtBVqzDc6tuNTh` / `MAAAYAAAAAAAAABg` | 固定值,见 `functions/api/steps.js` 顶部 |
| 账号要求 | Zepp Life 原生账号且绑定过小米运动设备 | 否则第①步返回 401 |
| `DATA_JSON_TPL` | 一整天的 URL 编码运动数据模板 | 提交时替换 `2021-08-07`→当天、`ttl\":N`→目标步数 |

## 服务端实现要点(functions/api/steps.js)

- **导出**:`onRequest({ request, fetchImpl = fetch })`(Pages Functions 约定签名)。`fetchImpl` 参数仅用于测试注入,生产不传。
- **另一个导出**:`handleUpdate(user, password, steps, { fetchImpl })`,四步流程主体,返回 `{success, message, log}`。
- **响应约定**:所有响应 JSON + `Cache-Control: no-store`;非 POST → 405;JSON 解析失败/缺账号密码/步数越界 → 400;流程结果(含业务失败)→ 200;未捕获异常 → 500。
- **超时**:每个出站请求 8~15s,`AbortController` 实现,超时抛中文错误信息。
- **手机/邮箱分流**:`user` 含 `@` 走邮箱参数集,否则走手机参数集(`isPhone` 判断)。
- **回退顺序**:③ 用 `account.{,‑us,‑cn}.huami.com`,④ 用 `api-mifit{,-us,-cn}.huami.com`,全部失败才报错。

## 前端实现要点(public/static/js/app.js)

- **零依赖**,所有状态在浏览器:`stepwong_accounts`(账号数组)、`stepwong_history`(最近 10 条)、`stepwong_theme`(手动主题选择)。
- **API 调用**:`fetch('/api/steps')` 同源,常量 `API_URL` 在文件顶部。
- **HTML 结构耦合**:所有 `getElementById` 的 ID(`stepDisplay`/`stepNumber`/`accountSelect`/`logContent`/`tab-<name>` 等)和动态 class(`.tab-item`、`.result-banner.error`、`.log-line.{info,success,error,line}`、`.modal-card` 等)在 index.html 与 app.js 之间约定,改结构需两边同步。
- **深色模式**:默认跟随 `prefers-color-scheme`;手动切换后写 localStorage 覆盖。CSS 由 `html[data-theme="dark"]` 驱动。
- **教程加载**:fetch `tutorial/Zepp修改微信步数教学.md`,用内置 `simpleMarkdown()` 渲染,图片路径 `images/` 重写为 `tutorial/images/`。

## UI 设计规范(Apple HIG 风格,v2)

设计参考 [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)(经由 [dickwu/apple-design-skill](https://github.com/dickwu/apple-design-skill) 整理)。改样式时**保持令牌体系**,不要硬编码颜色:

| 令牌 | 浅色 | 深色 | 用途 |
|---|---|---|---|
| `--bg` | `#f2f2f7` | `#000000` | 页面背景(systemGroupedBackground) |
| `--card` | `#ffffff` | `#1c1c1e` | 卡片(secondarySystemGroupedBackground) |
| `--label / --label-2 / --label-3` | 黑 / 60% / 30% | 白 / 60% / 30% | 主/次/三级文字 |
| `--separator` | 29% 灰 | 60% 灰 | 列表发丝分割线(0.5px) |
| `--tint` | `#007aff` | `#0a84ff` | 强调色(systemBlue),主按钮/链接/选中态 |
| `--green / --red` | `#34c759` / `#ff3b30` | `#30d158` / `#ff453a` | 成功/危险 |
| `--fill / --fill-2` | 12% / 18% 灰 | 24% / 32% 灰 | 控件填充底(预设按钮、输入框) |

其他约定:

- **字体**:`--font`(SF Pro 栈 + PingFang SC);大数字用 `--font-rounded`(SF Rounded);日志用 `--font-mono`。字号阶梯对齐 iOS:Body 17 / 标题 17 semibold / 节标题 13 / 辅助 12-11。
- **圆角**:卡片 16px(`--radius-card`),控件 10px(`--radius-ctrl`),主按钮 14px。
- **组件语义**:每视图最多一个 Prominent 主按钮(蓝色实底「开始刷步」);次要操作用 Tinted 风格(`.btn-tinted`);列表用 inset-grouped 卡片 + 发丝线;顶栏/底部标签栏半透明模糊(`backdrop-filter`);弹窗用 iOS Alert(重命名)/底部 Sheet(教程)样式。
- **交互**:最小点击区域 44×44px;所有按钮有 `:active` 按压态(scale 0.92~0.98);动效短暂(0.12~0.28s ease-out);`prefers-reduced-motion` 时全部关闭。
- **图标**:全部为内联 SVG(SF Symbols 风格线性图标,`stroke-width` 1.8~2.4),不引入图标字体或图片。
- **对比度**:文字对比度 ≥ 4.5:1;不用颜色单独传达状态(成功/失败横幅同时有颜色+文案)。

## 本地开发

```sh
npm ci
npm test        # 后端测试(mock fetch,不出网)
npm run check   # 语法检查 functions/api/steps.js
npm run dev     # wrangler pages dev,默认 http://127.0.0.1:8788
```

本地起服务后,用假账号 POST `/api/steps` 可以真实走到 Zepp 登录接口并返回「账号或密码错误」,用于冒烟验证链路。

### 测试说明

`tests/steps.test.js` 通过 `onRequest({ request, fetchImpl })` 注入 mock fetch:

- 校验分支(405/400)断言**零出站请求**
- 成功路径断言四步调用顺序、加密请求体是 `Uint8Array`、提交体含 `userid`/当天日期/`ttl%5C%22%3A<步数>`
- 失败分支覆盖:登录 401、app_token 全域名失败、非 JSON 请求体

新增后端行为时,先在 `createMockFetch` 里加对应端点分支,再写断言。

## 部署与更新

**Pages 项目 `steps-foxtang-com` 是 Direct Upload 模式(未连 Git),`git push` 不会自动部署。** 更新线上:

```sh
git pull && \
CLOUDFLARE_API_TOKEN=<token> CLOUDFLARE_ACCOUNT_ID=<account-id> \
npx wrangler pages deploy --project-name steps-foxtang-com --branch main
```

(token 由仓库所有者临时提供,不要写入任何文件。)

- 自定义域 `steps.foxtang.com` 已绑定(DNS: CNAME → `steps-foxtang-com.pages.dev`,proxied)
- 回滚:Cloudflare Dashboard → Pages → deployments → 回退到任一历史版本
- 回滚仅回滚静态资源与 Functions,不影响 Git 仓库

## 版本记录

| 版本 | 日期 | 内容 |
|---|---|---|
| v1 | 2026-12-08 | 复刻 greymon226/Zepp-Life:同源 Pages Function + Claymorphism UI,7 项测试上线 |
| v2 | 2026-12-08 | UI 重设计为 Apple HIG 风格;补全文档(README/docs/AGENTS.md);删除未用图片资源 |

## 免责声明

- 提交伪造运动数据可能违反 Zepp 服务条款,账号风险自担,仅供个人学习研究
- 账号密码仅存在浏览器 localStorage,经本项目的 Pages Function 直连 Zepp 官方接口,无任何第三方存储;但公共设备上请勿保存账号

## 参考

- [greymon226/Zepp-Life](https://github.com/greymon226/Zepp-Life) — 前端 UI 与 Worker 流程的最初来源
- [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) — v2 UI 设计依据(经由 [dickwu/apple-design-skill](https://github.com/dickwu/apple-design-skill) 查阅)
- [Cloudflare Pages Functions 文档](https://developers.cloudflare.com/pages/functions/)
