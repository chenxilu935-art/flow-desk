# Flight Plan · 独立周计划试用版

2026-12-10。本轮提供隔离环境中可实际操作的周计划试用版；单元与原生交互核对见下文。当前不代表用户视觉验收或生产部署通过。

Flight Plan 是独立周计划入口，继续链接现有任务主记录。计划使用获准增加的 `planned_date` 与可选 `planned_time`；`due` 继续表达原截止语义，原关联字段不变。不把待他人事项变成个人待办，不放宽 AI 写入权限。计划新增、修改和拖放应经过变更预览与用户确认。

实施前已比较三项 GitHub 项目：Tideline（36 Stars，MIT，TypeScript/DOM/SVG）、TaskNotes（2321 Stars，MIT，TypeScript/Bases）、Day Planner（2753 Stars，MIT，TypeScript/Svelte/Vite），采样日期为2026-12-10。结论是复用现有 Flow Desk，主要借鉴 Tideline 未排期加七天的组织方式；候选独立部署较容易，但完整接入当前字段、责任过滤及确认机制成本较高，本轮不安装它们。

Tideline 固定参考提交 `5200eb1031bd508e7ca4dde404a9dc477b3b267d`。其[周板](https://github.com/Qua-Drant/Tideline/blob/5200eb1031bd508e7ca4dde404a9dc477b3b267d/src/pages/thought.ts)按模型 `date` 分组；拖放只改日期，不改时刻。其日期写回 `scheduled`，可选时刻另写 `time`，并由桥接层自动持久化。Flow Desk 仅借鉴交互组织，不照搬数据键名、自动写入、习惯、投入或目标模块。[TaskNotes](https://github.com/callumalpass/tasknotes)、[Day Planner](https://github.com/ivan-lednev/obsidian-day-planner) 为另外两项一手参考。详细采样和源码只读副本位于本地 `.tmp/flight-plan/references/`。

## 隔离构建

`python src/flow-desk/refresh_bundle.py --vault flight-plan-trial-vault` 只构建已有的 `tests/flight-plan-trial-vault`。它来自隔离 Atlas 测试库，不是生产资料。Flight Plan 模块与独立 CSS 只在此构建中内联，在 Flow Desk 安装并暴露详情入口后安装；不改旧 v1。

构建器只接受 `atlas-v1-vault`（默认）与 `flight-plan-trial-vault` 两个选择。默认构建不读取或加载新增的 Flight Plan 模块；本轮试用不运行默认构建，也不更新旧 Atlas 副本。试用手工服务与 AI 层的 Vault 白名单均指向试用库；独立运行目录、运行日志父目录和构建回执使用 `tests/flight-plan-evidence/`，不借用旧 Atlas 的回执或运行目录。不修改白名单判断或 AI 审批规则本身。

构建只更新目标插件的编译结果及必要版本化素材，不改 Markdown、Bases、插件配置或记录。新试用资料、过程证据与旧阶段产物全部保留；登记不构成清理授权。

首轮试用构建已执行并通过产物JavaScript语法检查。构建前后核对373个受保护文件一致，包含两隔离库的Markdown、Bases、JSON配置，以及旧Atlas的插件bundle、CSS与构建回执。生成物只包含试用库的服务白名单，AI运行目录指向`flight-plan-evidence/runtime-cwd`，新规划存储模块已内联。该次检查只证明构建与边界；后续单元与原生输入检查见下文，用户视觉验收仍独立进行。过程核对保留于`.tmp/flight-plan/references/builder-checks.json`。

## 如何体验

试用库为 `D:\CodexWork\Program-Office-Workbench\tests\flight-plan-trial-vault`。可使用本地[启动入口](../../tests/flight-plan-evidence/Open-Flight-Plan.cmd)，或在Obsidian中打开该库。点击左侧功能带的日历图标“Flow Desk · Flight Plan”，也可在命令面板搜索“打开 Flow Desk Flight Plan”。这是独立周计划视图，原Flow Desk驾驶舱及原生文件侧栏仍可使用。

左侧“未安排”池展示没有计划日期的合资格个人待办；周板展示周一至周日，支持前一周、后一周与回到“本周”。周一由本机日期计算，切换周不改任务数据。任务名称可打开现有详情及原Markdown主记录，不复制任务正文或建立平行数据库。

将任务从未安排池拖到某一天、在日期之间移动，或拖回池，都会先显示变更预览。也可以打开安排日期窗口选择执行日期及可选时间，点击“预览安排”，核对原安排、新安排与原截止日期后，再“确认安排”。取消预览不写文件。跨天移动保留已有可选时间；明确清空时间只移除 `planned_time`；取消排程移除 `planned_date` 与 `planned_time`。

规划只允许明确属于本人的待办任务。`planned_date` 为 `YYYY-MM-DD`，`planned_time` 为可选 `HH:mm`，不能脱离日期单独存在；`due`、其他前言属性、关联和Markdown正文保留。发现过期预览、未保存编辑、读写期间版本或对象变化时拒绝提交，不覆盖后续编辑。普通无前言来源Markdown在周计划读取时跳过，避免被误报为有问题的任务；变更预览和提交仍使用原有严格校验，不放宽来源文件写入权限。

## 原生输入与当前验证

本地正式证据位于 `tests/flight-plan-evidence/`：[结果](../../tests/flight-plan-evidence/result.json)、[桌面](../../tests/flight-plan-evidence/08-final-1600.png)、[760px窄屏](../../tests/flight-plan-evidence/09-final-760.png)、[520px窄屏](../../tests/flight-plan-evidence/10-final-520.png)、[布局检查](../../tests/flight-plan-evidence/layout-check.json)、[变更预览](../../tests/flight-plan-evidence/02-preview.png)、[交互记录](../../tests/flight-plan-evidence/interaction.gif)。四条 `FP Trial` 样例均明确标记为隔离演示并继续保留，不是真实学生事务。

主智能体已完成两次实际鼠标拖动检查：鼠标按下、连续移动、释放后，由原生页面产生可信的 `dragstart`、`dragover`、`drop`、`dragend`；一次从池拖入日期，一次从日期拖回池。结果同时确认周切换与池过滤、可选时间和清空、取消预览无写入、过期预览拒绝、现有详情和Markdown打开、刷新与完整插件重载，窗口JavaScript异常列表为空。

本轮核对155份原Markdown及13份业务源保持不变；对演示任务的变更另核对截止日期、其他前言属性和正文保留。规划存储单元测试 **12/12通过**，覆盖真实日期/跨年跨周、计划字段校验、预览不写、并发与过期拒绝、编辑保护、提交后再校验、卸载清理，以及跳过普通无前言来源文件且严格变更校验不变等边界。1600px桌面、760px与520px窄屏及预览已实际查看；桌面正式图已清除临时提示和工具提示遮挡。三个尺寸均显示七天，页面根容器横向滚动宽度不超过可见宽度，计划属性问题列表为空。窄屏周板在自身区域横向滚动；520px时未安排池排列在周板上方。周列等高，未安排池可在自身区域滚动，不以界面脚本调用代替实际鼠标拖动的证据。

普通无前言来源文件的过滤只发生在周计划读取阶段；原变更预览与提交的严格校验保持。修正后的试用构建和重新载入已执行；最终原生读回结果使用上述同名证据文件，构建哈希见 `tests/flight-plan-evidence/build-result.json`。本节记录隔离输入与保护检查，不据此宣称用户已接受新页面的视觉效果。正式运行资料、只读参考、过程脚本、缓存与日志已纳入本机保留登记，不上传Git、不删除旧产物。
