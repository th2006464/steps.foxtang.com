# Steps

面向个人账号的 Zepp Life 手动步数提交工具。静态前端 + 同源 Pages Functions,单项目部署到 Cloudflare Pages。

界面与接口流程复刻自 [greymon226/Zepp-Life](https://github.com/greymon226/Zepp-Life)(MIT 无声明,此处保留署名),原项目为 GitHub Pages + 独立 Cloudflare Worker,本项目改为同源 Pages Functions,无需单独部署 Worker、无跨域问题。

## 功能

- 步数修改:预设按钮(3K / 8K / 25K / 50K / 随机)、滑块(1 ~ 98,800)、手动输入
- 多账号管理(添加 / 删除 / 重命名 / 切换),凭据仅保存在浏览器 localStorage
- 提交日志、最近 10 次提交记录、深色模式、成功彩纸动画
- 微信步数绑定图文教程(页面内「📖」按钮)

## 工作原理

```
浏览器(public/ 静态页)
  → POST /api/steps(functions/api/steps.js,同源)
    → ① AES-128-CBC 加密账密,POST api-user.zepp.com 拿 access token
    → ② POST account.huami.com/v2/client/login 拿 login_token + user_id
    → ③ GET app_tokens(三个备用域名回退)拿 app_token
    → ④ POST api-mifit*.huami.com/v1/data/band_data.json 提交当天步数
```

- 账号须为 Zepp Life 原生账号(绑定过小米运动设备),步数上限 98,800,超过会被服务器拒绝
- 短时间频繁提交可能触发 429 限流,接口内对登录一步有一次自动重试
- 提交伪造运动数据可能违反 Zepp 服务条款,账号风险自担,仅供个人学习研究

## 本地运行

```sh
npm ci
npm test
npm run check
npm run dev
```

打开 Wrangler 输出的本地地址。`public/` 提供静态页面,`functions/api/steps.js` 对应同源 `/api/steps`。测试通过注入 mock fetch 覆盖完整四步流程与错误分支,不会出网。

## 部署

使用 `steps.foxtang.com`。创建独立 Pages 项目后,使用 Pages 的 Git 集成,构建命令留空,输出目录设为 `public`(根目录 `wrangler.jsonc` 已包含相同配置,推送 `main` 即自动部署)。先验证预览,发布后如需回滚,可在 Pages 部署记录选择上一版成功的生产部署。

## 参考

- [greymon226/Zepp-Life](https://github.com/greymon226/Zepp-Life) — 前端 UI 与 Worker 流程来源
- 其上游标为 Zepp Life 内部 API,协议细节见原仓库 `docs/zepp-life-api.md`
