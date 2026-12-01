# 角编 H5 游戏基础工程

用 React、TypeScript 和 Vite 制作能在角编 WebView 中打开的 H5 小游戏。在自己的副本里可以修改玩法、公共模块和开发流程。使用 AI 时，直接描述要实现的效果即可。

## 本地预览

本地验证使用 Node.js 24.22.3。在工程目录运行：

```bash
npm ci
npm run dev
```

打开终端显示的地址，修改 `src/App.tsx` 即可替换占位首页。浏览器可验证页面和玩法，平台能力需要对应的宿主环境。打包运行 `npm run pack`，当前脚本使用 Windows PowerShell，交付文件为 `dist.zip`。

[新建玩法](docs/new-game.md) · [AI 开发约定](AGENTS.md) · [文档目录](docs/README.md)