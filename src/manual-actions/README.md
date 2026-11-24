# Manual Actions — 隔离副本的本地动作扩展

状态：**已获用户明确授权，仅在 phase3b11-remediation-vault 启用这一个自编扩展。** 2026-11-08完成Obsidian 1.12.7实机12/12 PASS；另有161项纯规则、25项运行时内存模拟检查通过。没有下载第三方插件，没有部署到旧验收库或生产库。详见项目 docs/phase3/remediation/ 下三份修复报告。

目标是给既有五类手动创建加薄动作层：复用Task、Case、Project、Person、Organisation原模板及原生Obsidian API；仍读写相同Markdown字段，不重做模型、界面或数据库，不依赖AI。Inbox仍按原位转型/关联已有记录工作。所有源码、测试及失败证据保留，部署同意也不构成删除或清理授权。

## 源码与测试边界

- `main.js`：运行时适配；负责原生创建、Notice/Undo、受保护删除、状态事件和实际Case更新。
- `policy.js`：无Obsidian依赖的纯规则；负责路径/业务类型判定、准确指针解析、Undo前提及任务是否失效的判断。
- `../../tests/phase3b11-remediation-evidence/policy-tests.cjs`：仅用Node内置assert，不安装包，不创建/修改/删除Vault文件。

在项目根运行：

```powershell
& 'D:\Nodejs\node.exe' 'D:\CodexWork\Program-Office-Workbench\tests\phase3b11-remediation-evidence\policy-tests.cjs'
```

通过这些检查只说明纯函数符合给定规则，不能证明Notice按钮、Trash、文件系统竞争、原生事件时序或实际Case更新已经可用。相对路径检查不等于操作系统真实路径/链接隔离；运行时仍须核对准确隔离Vault与TFile身份，不能据此扩大授权根。

## 明确行为与保守退出

创建后的Undo只针对同一短期创建凭据、同一TFile对象、精确路径、内容hash与修订，且当前确认无入链。正文/属性后编辑、产生关联、改名/移动、类型变化、路径被另一文件复用或凭据过期，均应让Undo失效；不因内容后来改回原样就恢复旧凭据。Undo不是任意编辑回滚，不覆盖后续业务数据。

薄层的普通Delete设计为独立操作（已实机核验），目标为受控records/Inbox内六类业务记录，只出现一次明确确认；取消不删除也不清Case指针，删除失败同样不清。成功后走本地Trash，不永久删除或清空Trash。Templates、Views、Workbench、CURRENT/HANDOFF、系统/规则/文档等不能因为伪造record_type而获得本动作层的删除资格。扩展自己的守卫不代表Obsidian所有原生入口已经成为权限系统，必须在实机检查中说明覆盖范围。

任务done、删除成功或类型/状态失效时，应只清理仍精确指向该任务的Case.personal_task。原生metadata resolver优先；缓存缺失只接受明确路径/当前Case目录相对候选，不全库模糊匹配同basename；候选路径不证明文件存在。运行时须核对当前Case仍保留原指针，若用户已改为新任务就停止清理，保留该新指针。只改personal_task，不改case.status、responsible_party、next_actor、next_action或项目完成状态。owner变化本身不触发清指针，但属于后编辑，会使创建Undo失效。

## 为什么没有直接采用现成插件

GitHub只读复核快照：2026-11-07 01:46:47+08:00；README、manifest与package均已读取，没有clone或安装。

| 项目 | Stars / pushed_at（UTC） | 许可 / 栈 | 当前默认分支门槛 |
|---|---|---|---|
| [QuickAdd](https://github.com/chhoumann/quickadd) | 2,394 / 2026-11-03 09:14:26 | MIT / TypeScript、Svelte | 2.33.1，minAppVersion 1.13.0 |
| [Commander](https://github.com/jsmorabito/obsidian-commander) | 1,243 / 2026-10-16 01:09:01 | MIT / TypeScript、Preact、Tailwind | 0.7.0，minAppVersion 1.13.0 |
| [Metadata Menu](https://github.com/mdelobelle/metadatamenu) | 730 / 2026-02-11 09:45:59 | MIT / TypeScript、CodeMirror | 0.8.12，minAppVersion 1.4.16 |

元数据：[QuickAdd API](https://api.github.com/repos/chhoumann/quickadd)、[Commander API](https://api.github.com/repos/jsmorabito/obsidian-commander)、[Metadata Menu API](https://api.github.com/repos/mdelobelle/metadatamenu)。Star及版本会变化，默认分支门槛不代表全部历史发布。

QuickAdd偏创建编排，Commander偏命令入口，Metadata Menu偏字段编辑，均不能未经适配提供本项目完整的Undo、删除范围保护和Case指针维护。前两者当前门槛还高于本机1.12.7。**旧的禁止新增插件要求已被用户明确给予一次窄范围例外：仅新测试副本、仅本项目这个自编本地扩展；不允许借此安装其它插件或部署到生产。** 不为采用参考而安装插件、升级应用或修改正式模型。

## 12项实机检查（2026-11-08已完成）

以下12项已在实际Obsidian 1.12.7中完成；逐项操作、截图和持久化结果见修复验收报告。纯规则与运行时模拟检查另列，不代替这些结果。

| # | 用户原定实机项 | 必查子项 |
|---|---|---|
| 1 | Task创建Undo | 真Notice动作；编辑、改名、关联后保守失效 |
| 2 | Case创建Undo | 同上，目标身份准确 |
| 3 | Project创建Undo | 同上，复用原模板 |
| 4 | Person创建Undo | 同上，不影响其他档案 |
| 5 | Organisation创建Undo | 同上，不误动人/机构关系 |
| 6 | 撤销后刷新 | 实际列表和首页反映，不补画或硬编码 |
| 7 | 撤销后重启Obsidian | 重启后结果仍正确，不依赖旧内存状态 |
| 8 | 撤销后Trash恢复 | 准确目标与恢复内容，保留Trash证据 |
| 9 | 非业务删除保护 | 模板、配置、Views、首页、系统/规则/文档及伪类型都不得被本动作层误删 |
| 10 | 完成任务后pointer清 | done及status/type变化；不改Case其他字段；并发出现新指针不覆盖 |
| 11 | 删除当前任务pointer清 | 成功才清；取消/失败不清；准确匹配且并发新指针保留 |
| 12 | 原有删除回归 | 六类list/detail、确认/取消、引用提示、Inbox三转换保留；原13份Trash不变 |

用户已明确授权新副本内的虚构业务Undo/删除/恢复测试，以及仅此副本安装/启用这一个自编扩展。实际测试已经完成，没有逐项重复询问。这不涉及旧库、生产资料、其它插件或最终清理；证据见[修复验收报告](../../docs/phase3/remediation/Phase3B1.1-Remediation-Acceptance-Report.md)。


## 部署与实际边界

用户启用授权记录：tests/phase3b11-remediation-evidence/authorization.json。仅在指定新副本部署，运行时也锁定该绝对路径和Obsidian 1.12.7。保持普通Markdown与原12份模板，首页未改，原20个Bases查询语义保持；AllTasks.base有原生界面的等价格式规范化，见修复报告。

Obsidian插件加载器不提供本地相对require解析，因此build_extension.py将真实policy.js内联进部署main.js；源文件仍分别维护、分别单测。构建目标固定为本授权副本，须已存在批准的插件目录才能运行。没有构建依赖或第三方下载。

Undo窗口为新建后15秒。任何后续编辑（含未自动保存的输入）、改名、移动或后续关联使旧Undo失效；不尝试删除已改变的内容，普通删除仍需一次确认。撤销凭据不跨reload/restart复活。

删除保护覆盖已验证的FileManager.promptForDeletion/trashFile和Vault.trash/delete；不是操作系统权限系统，外部文件管理器或禁用扩展不受其保护。文件系统外部并发写入与崩溃中途多文件事务未作保证。队列失败会显示未完成，不会宣称全部整理成功，也不猜测修复历史指针。

任务todo/waiting/paused仍为活动状态；done、失效类型/状态和删除触发定向清理Case.personal_task。只删除该当前指针属性，保留case状态、责任、正文历史及task.related_case。不自动选新任务，恢复Trash也不自动重新挂接当前指针。

Trash恢复仍采用外部复制回原路径再由Obsidian重新加载，未新增原生Trash浏览器。本轮不永久删除或清空任何Trash副本，原13份Trash全数保留。
