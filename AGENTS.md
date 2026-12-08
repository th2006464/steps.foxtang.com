# AGENTS.md — AI 维护者指南

本仓库由 AI 代理协作维护。改动前先读 [README.md](README.md)(架构与实现细节)和 [docs/zepp-life-api.md](docs/zepp-life-api.md)(协议)。这里是操作层面的规则。

## 仓库约定(改动前必读)

1. **架构不变式**
   - 静态前端在 `public/`,服务端只有 `functions/api/steps.js` 一个 Pages Function(路由 `/api/steps`),无构建步骤、无前端框架、无外部依赖(仅 devDependencies wrangler)。
   - 不要引入 React/Vue/构建工具;不要把 Zepp 调用逻辑移到前端(凭据与 AES key 只出现在服务端)。
   - `functions/api/steps.js` 必须保持 `onRequest({ request, fetchImpl = fetch })` 签名(`fetchImpl` 注入是测试不出网的前提)。

2. **HTML ↔ JS 耦合**:`public/index.html` 的元素 ID 和 `public/static/js/app.js` 的 `getElementById` 是成对约定的;tab 按钮类名是 `.tab-item`。改结构两边同步,改完浏览器实测。

3. **设计令牌**:样式只允许使用 `style.css` 顶部的 CSS 变量(`--tint`、`--fill`、`--label-2` 等),禁止硬编码色值;深色模式靠 `html[data-theme="dark"]` 覆盖变量实现,新增样式需同时适配两种模式。详见 README「UI 设计规范」。

4. **常量防线**:步数上限 98,800 在前后端各有一份(`app.js` 的 input max / 手动输入 clamp;`steps.js` 的 `STEP_MAX`),改动需同步。

## 验证清单(每次改动必须全过)

```sh
node --check functions/api/steps.js   # 或 npm run check
node --check public/static/js/app.js
npm test                              # 后端测试,必须全绿且不出网
npm run dev                           # 浏览器实测:三个 tab、亮/深色、假账号提交
```

UI 改动至少肉眼验证:浅色+深色、手机宽度(≤400px)与桌面宽度、日志 tab 滚动。

## 提交与部署

- 提交信息用中文,格式 `feat|fix|docs|refactor|chore: 摘要`,正文列关键变更。
- **`git push` 只更新仓库,不更新线上**。Pages 是 Direct Upload 模式,部署命令与所需 token 由仓库所有者提供,token 绝不写入文件或提交历史。
- 部署后用 `curl -X POST https://steps.foxtang.com/api/steps -H 'content-type: application/json' -d '{"user":"x","password":"y","steps":1}'` 冒烟(预期返回登录失败 JSON,说明链路通)。

## 已知边界

- Zepp 接口 429 限流:服务端只在登录一步重试 1 次,其余直接报错,不要加重试风暴。
- `DATA_JSON_TPL` 是逐字节校验过的模板,改动它之前先理解 `docs/zepp-life-api.md` 的 data_json 结构。
- 账号/密码仅存浏览器 localStorage 是产品决策,不要加服务端存储。
