# Steps

面向个人账号的 Zepp Life 手动步数提交工具。当前阶段为本地项目初始化。

## 本地运行

```sh
npm ci
npm test
npm run check
npm run dev
```

打开 Wrangler 输出的本地地址。Cloudflare Pages 从 `public/` 提供静态页面，根目录的 `functions/api/steps.js` 对应同源 `/api/steps`。

当前页面显示接入状态。`POST /api/steps` 返回 HTTP 503，测试验证入口不会读取请求体。真实接入待确认 Zepp Life 的授权写入接口及适用条款。当前无需凭据。

## 部署

计划使用 `steps.foxtang.com`。创建独立 Pages 项目后，可使用 Pages 的 Git 集成，构建命令留空，输出目录设为 `public`。先验证预览，发布后如需回滚，可在 Pages 部署记录选择上一版成功的生产部署。

## 参考

[greymon226/Zepp-Life](https://github.com/greymon226/Zepp-Life) 使用静态前端和 Cloudflare Worker。本项目沿用前端与服务端的职责划分，使用同源的 Pages Functions。参考仓库的 README 将其上游标为 Zepp Life 内部 API。该说明可供调研，真实接入仍需确认使用授权。
