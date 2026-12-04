# 角编 H5 通用制作

本目录供接入角编能力的 H5 开发者和宿主维护人员查阅。创作者完成发布后，把游戏名称发给运营同学即可。运营侧安排后续角编关联和验证。详见[创作者交接流程](../packaging.md)。

各项能力需要目标宿主支持。下表列出 H5 端的调用方式和验证步骤。

| 文件 | 内容 |
|------|------|
| [workflow.md](workflow.md) | 桥接实现与宿主维护流程 |
| [rules.md](rules.md) | 硬规则、缺能力停手、凭据边界 |
| [bridge.md](bridge.md) | 运输、catalog、WebView |
| [lifecycle.md](lifecycle.md) | **周期协议**：拉起成功、运行、离开、二次 jump、异常 |
| [query.md](query.md) | 还原 query 契约：底包键、还原键、禁止项 |
| [overlays.md](overlays.md) | 叠层 Ask：关 Web → 角编开客态/3D → `restoreH5` 回页 |
| [game-point.md](game-point.md) | 通用埋点：`H5GamePoint_Ask`，有地址上的游戏 Id 时传 `h5game_id` |
| [game-save.md](game-save.md) | 通用存档：整档 Get/Set，不要传 `userId`，有地址上的游戏 Id 时传 `h5GameId` |
| [debug.md](debug.md) | 宿主维护人员联调（DevBridge / Android / iOS） |

**本仓开新玩法（Git 分支）：** 见 [../new-game.md](../new-game.md)。  
基础工程包含运输层与通用规则。多个玩法可以分支管理。
