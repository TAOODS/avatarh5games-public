# 角编 H5 游戏基础工程

用 React、TypeScript 和 Vite 制作能在角编 WebView 中打开的 H5 小游戏。在自己的副本里可以修改玩法、公共模块和开发流程。使用 AI 时，直接描述要实现的效果即可。

[角色编辑器 H5 游戏制作与关联指南](AI-GAME.md)涵盖新游戏制作、已有游戏转换和发布后的运营交接。要用 AI 完成制作，可下载这份 Markdown 文件，在 AI 编程工具中打开游戏工作目录，再将文件添加到对话。

## 开始制作

1. [下载工程源码 ZIP](https://github.com/TAOODS/avatarh5games-public/archive/refs/heads/main.zip)，完整解压，用编程工具打开含 `package.json` 的文件夹。
2. 安装 Node.js（已验证 24.22.3），在工程目录运行 `npm ci`。从 `src/App.tsx` 开始制作游戏。
3. 制作完成后运行 `npm test`，按[打包与发布流程](docs/packaging.md)生成 `dist.zip`，在创作者中心上传并发布游戏。
4. 确认游戏已发布后，把创作者中心显示的**游戏名称**发给运营同学。后续角编关联、入口配置和验证由运营侧安排。

[新建玩法](docs/new-game.md) · [AI 开发约定](AGENTS.md) · [文档目录](docs/README.md)
