# Cockpit v2 — 交付记录

2026-11-24。代码仓库：https://github.com/chenxilu935-art/flow-desk ，已核验Private，默认main。

v1初始提交：fb641b6，标签cockpit-v1。本轮保留原历史，不执行reset/clean。该初始提交含未接入运行的cockpit草稿，v1视图和运行逻辑仍是已验收基线。稳定v2是后续独立提交。

## 运行与回退

继续使用原隔离Vault `tests/atlas-v1-vault` 及 `tests/atlas-v1-evidence/Open-Flow-Desk.cmd`，没有新建整套Vault备份。命令“打开 Flow Desk 驾驶舱”打开v2；底部“切换至v1”打开同插件内v1。v1读取同一Markdown；回退不会撤销已经确认的业务修改。

`python src/flow-desk/refresh_bundle.py` 从受审源码构建，仅写既有隔离插件的main.js/styles.css。v1视图/CSS从Git标签读取，故不必保留多份整库备份。拉取仓库须同时获取标签；本地实机测试依赖既有隔离Vault，仓库不包含该Vault或虚构业务数据。

## 实测结果

- Node纯服务测试：最多5航标、单焦点、移除、本人/类型限制、状态完成/撤销、15秒过期、dirty editor、同路径替换、竞态、偏好合并和跨日、09–21边界通过。
- 真实Obsidian 1.12.7：从行动加入航标、设焦点、取消确认不写（确认前仍todo）、确认后原Markdown为done、形成航迹、撤销后todo、原记录预览、v1回退通过。
- 原服务兼容：实机构造专用虚构Case与Task关系，完成后旧监听清理Case.personal_task；撤销恢复任务但不重建指针，符合明确边界。原新建撤销按钮仍将新测试项目送入可恢复Trash。
- 桌面与窄窗检查通过，无工作区横向溢出。截图、完成/撤销GIF和读回结果保留在本机tests/atlas-v1-evidence/cockpit-v2/，不上传运行证据或业务样例。
- 没有调用真实AI、没有写正式库、没有变更数据字段、没有增加习惯/计时/投入统计。

截图中的AA Cockpit v2 Test等是专用虚构验收记录；并非用户真实任务。失败的调试输出和残留测试记录按项目规则保留，不批量清理。

## 版本管理范围

提交源码、人工审阅的必要文档、生成视觉原件、纯测试与原生测试驱动、开发依赖声明。`.gitignore`使用顶层允许清单；排除全部Vault/evidence/profile、业务Markdown、邮件、凭据、Token、node_modules、编译缓存及日志。没有把Obsidian主库作为仓库。

## 已知限制与后续

- 无已确认时分字段，首版不提供在时间轴上排程任务；所有航标显式未指定时间。
- 历史来自本驾驶舱完成并读回仍为done的当日事项。重启保留当日航迹，但其他编辑器直接完成、改名、往日航迹可视化不自动补建；原记录一直保留。
- 完成Undo不持久化，重启和超时后失效；Case指针如需恢复仍需人工核对。
- 右侧详情为只读基础预览，编辑仍打开原生记录。项目/任务/联系人/回顾其他页沿用原有实现。
- 未做多进程并发写入压力测试、长期运行或生产部署。下一轮优先核对跨编辑器状态同步与指针恢复交互，不扩展业务模块。


## 任务选择入口修复（2026-11-30）

用户报告的两个“无响应”入口实际绑定了滚动到我的行动；空选择不会打开选择器，已有选择时焦点入口仅弹出已有航标菜单。任务名称打开详情正常，与本问题独立。此次只更改 view.js 交互，不修改 styles.css、底图、业务模型或业务服务。

两个入口复用 Obsidian 原生 FuzzySuggestModal，候选为全部本人有效todo，不限首页前三项。选择焦点时先通过原cockpit.select加入当日选择，再调用原focus；选择今日行动只调用原select。选择后主动刷新；已选标记、重复选择提示和五项上限保留。今日行动入口在已入选后继续可用，以便追加任务及核对已选状态；这属于本次入口修复，不引入新视觉样式。关闭View会同时关闭原生选择器。没有待办时给出明确空态，异常沿用plugin.report反馈。任务名称原有preview事件未改。

选择偏好继续由原服务保存到cockpitV2，不写Markdown或另建业务数据库。无明确时分的入选任务遵循既有待安排规则；已有明确时刻才定位航线上。本轮没有新增排程字段或修改跨日重置规则。

实机测试 tests/cockpit-v2/task_picker.py 通过：两个空入口、原生选择器可见、全部9个有效候选、取消不改变状态、焦点即时更新、今日入选、已选标记/去重、任务名打开详情、刷新和完整插件reload后恢复、已有任务切换焦点不重复入选、第6项拒绝且有反馈、失效path拒绝、空候选提示。捕获窗口error及unhandledrejection为0。149份Markdown逐字节不变，CSS及13份业务源未改，测试结束恢复原选择偏好。

截图、GIF与结果保留在 tests/atlas-v1-evidence/task-picker/，不上传Vault或运行profile。实现参考[Obsidian官方API](https://github.com/obsidianmd/obsidian-api/blob/master/obsidian.d.ts)的FuzzySuggestModal接口；未新增依赖或插件。
