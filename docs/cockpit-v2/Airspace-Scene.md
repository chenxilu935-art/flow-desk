# Skyline · 统一航空场景

2026-12-01，基于 f135e9b。此轮替换 Skyline 局部绘制，不修改六页架构、顶部时钟、焦点、详情、三栏或下方项目/最近工作。视觉效果由实机截图复核，等待用户验收；功能测试通过不等于用户视觉验收。

## 设计与先原型流程

先制作 `src/flow-desk/skyline-airspace-prototype.html`，用离线 Chrome 实际渲染并检查 `tests/atlas-v1-evidence/skyline-airspace/prototype.png` 后才接入 ItemView。原型固定15:40，明确标注虚构；其三项无时任务、一项17:30任务、两项已完成均不访问 Vault。原型和正式界面共用 `skyline-scene.js`。

统一 SVG 的基本坐标为1200×440，历史较多时只向下增加画布高度。唯一主航线为09:00–21:00的水平直线，飞机按真实本机时间移动，时段外停在端点。既有透明alpha远山在同一个SVG中，纸色来自页面，不再有局部实色底板、第二条轴或波浪线。

未定时任务在上方无刻度空域以导航菱形显示，位置为离散的空间槽位，不读取/生成时间百分比，无垂直线投影到时间轴。空域只有“待安排”一个标签与开放角标；没有卡片和任务文字列表。定时任务仍按已存在的明确时刻锚在主航线，名称/工具根据邻近占位避让。

完成后，节点在同一SVG航线下方成为航迹，内层caption轻柔下移并淡入；时钟更新复用飞机与历史节点，不重播动画。撤销复用原任务状态和空域槽位。未知完成时间只在辅助信息中说明，不显示推测时间或重复解释段落。菱形、名称、焦点/完成/移除、历史均有可键盘操作的目标，操作走原有详情与业务服务。窄屏在场景内横滚，保留至少28px触点。

“选择今日行动”原入口移到本区域标题栏，继续调用 f135e9b 原生选择器，不增加新任务写入流程。最多五项活动航标，完成历史不占活动名额。没有新增Markdown字段、持久化副本或插件；旧v1仍保留。

## 参考研究

固定参考 Tideline commit `f89d6f22d3c4812cce6962d247c9ee93f6a9bcd0`，MIT；仅研究坐标组织，未集成或复制海洋渲染代码、样例业务或额外功能。

- [today.ts scenery()](https://github.com/Qua-Drant/Tideline/blob/f89d6f22d3c4812cce6962d247c9ee93f6a9bcd0/src/pages/today.ts#L252-L275)：同一SheetBox定义宽度、地平线和当前主体。
- [labels() 与 obstacles()](https://github.com/Qua-Drant/Tideline/blob/f89d6f22d3c4812cce6962d247c9ee93f6a9bcd0/src/pages/today.ts#L167-L241)：邻近标签避让及文字避景，避免实色卡片覆盖。
- [view.ts](https://github.com/Qua-Drant/Tideline/blob/f89d6f22d3c4812cce6962d247c9ee93f6a9bcd0/src/view.ts#L356-L415)：统一viewBox与复用场景节点。

只读证据和许可证保留于本地 `tests/atlas-v1-evidence/skyline-airspace/references/`。现有三个相关开源项目的技术/许可/迁移判断见 `Skyline-Straight.md`；此轮不更换技术底座。

## 实际数据演示与验证

继续使用 `tests/atlas-v1-vault`。六个 `FD Airspace Demo` 记录通过原createRecord创建，source明确标注fictional，只设置模板已有owner、next_action、due等字段；两项由原完成确认流程变为done，三项无时待办加一项当天17:30待办保持todo，供用户体验。所有六项保留，不删除；测试前偏好和原记录哈希有凭据。演示素材和Markdown不会上传GitHub。

`tests/cockpit-v2/airspace_scene.py` 实测通过：三项真正空域信标、一项定时锚点、两项历史；完成前确认、完成/撤销、焦点及槽位恢复、刷新和全插件重载、原生选择器入口、详情和历史打开、1600/760/500px无全页横向溢出和标签重叠、0窗口JS异常。原149份Markdown与13份业务源逐字节不变。新fixture是明确授权的隔离演示资料，不宣称业务库没有新增文件。

补充检查：760/500px每项焦点/完成/移除目标均可在区域内滚动到达，不小于28px；09:00前整机可见。集成前后周围区域DOM及展示属性一致（排除自然变动的时钟）。新增fixture导致首页真实数量和最近工作摘要变化，属于数据查询结果而非其他区域设计变更。

`node --test src/flow-desk/skyline-scene.test.cjs` 七项通过：20次换入/撤销槽位稳定、每秒更新保留节点、五个同刻信标标签/工具避让、历史动态增高、键盘/异步错误处理、未知时间及减少动态效果，以及从原信标坐标落到线下的真实退场动线。原时间投影测试也通过。

本地证据：`tests/atlas-v1-evidence/skyline-airspace/native/` 内的 `cockpit-complete.png`、`skyline-final.png`、`complete-undo.gif`、多宽度截图与result.json/controls.json；这是运行中的Obsidian截屏，不是生成的界面海报。

## 范围与限制

纯渲染模块只消费原skylineLayout数据；build脚本内联新模块，不改变源记录读取/写入服务。活动五项上限、唯一焦点、完成确认、15秒撤销和跨日重置规则沿用原实现。没有完成时间的历史重开后仍不推测时刻；无时任务的固定空域位置不代表排程。当前截图在09:00前，飞机自然停在起点；原型15:40仅用于展示构图。

新SVG替换了旧HTML时间轴/待安排列表/历史区域，因此部分历史版本截图脚本的旧DOM定位不再适用，保留旧脚本供对应版本回退；本轮使用上列新场景回归，不声称所有历史脚本均适配新DOM。生产主库未部署，用户视觉验收待进行。

## 2026-12-02 · 紧凑构图验收与定时标签修复

用户已验收上一轮紧凑构图，并授权修复定时标签后将两轮改动一并提交稳定版本。上述12月1日的“等待用户视觉验收”属于当时阶段记录；本节更新的是已通过的紧凑布局与本次局部标签修复。Git提交由主智能体完成，本节不预先宣称已提交或推送。

紧凑布局保留单一水平轴（逻辑坐标y=158）、VOR式信标、三项待安排和线下历史；本组实测viewBox为`0 0 1200 253`。同宽1254px下，区域实测高度为313.041687px，约313.04px；此前排除撤销提示条后的旧版高度为508.4583435px。构图中的远山、飞机、焦点环及历史语义继续保留，不新增素材资产。

本次只修定时任务名称与时刻的排版及飞机经过时的局部避让：实际样例“下午沟通确认（演示）”完整显示，与17:30时刻分开；较长名称使用可容纳的显示方式，同时在SVG `title`及`aria-label`中保留全文。时钟tick需要避让时只调整定时标签，不抬高主轴、不重新排布待安排和历史，也不重建整个场景。长名称和飞机位置的测试投影只作用于界面，不回写Vault。

本轮验证结果：

- `node --test src/flow-desk/skyline-scene.test.cjs` **13/13通过**；原`task_picker.py`的原生全流程通过，全部155份Markdown保持不变。
- 1600、760、500px原生窗口中，上述10字符样例名称完整，名称与17:30的实际包围盒不相交；每个尺寸下定时信标的3个操作触点均可到达。
- 实际名称与长名称投影分别在飞机0%、60%、84%、100%位置检查，名称/时刻及标签/飞机均不重叠；长名称的SVG `title`和辅助标签保留全文。
- 飞机从初始0%移动至84%的原生检查通过：仅定时标签避让；场景、飞机、待安排及定时节点的对象身份和viewBox均保持。
- 与用户已验收的紧凑基线逐项对照，viewBox、主轴、3个待安排信标、历史、背景图及飞机图形的outerHTML完全相同。此次标签修复没有改变已验收构图的这些组成部分。

正式本地证据保留于`tests/atlas-v1-evidence/skyline-timed-label/`：[桌面效果](../../tests/atlas-v1-evidence/skyline-timed-label/skyline-desktop.png)、[最终检查](../../tests/atlas-v1-evidence/skyline-timed-label/final-checks.json)、[多名称与飞机位置检查](../../tests/atlas-v1-evidence/skyline-timed-label/native-width-cases.json)、[验收基线](../../tests/atlas-v1-evidence/skyline-timed-label/accepted-baseline.json)，以及`width-1600.png`、`width-760.png`、`width-500.png`。这些是原生Obsidian证据，不是生成的界面图。

通过范围限于上述实际案例与自动检查，不保证所有任意长度、任意密度都绝不重叠。固定主轴下若极密集任务没有可用标签空间，保留既有布局退路，不为局部修复改变整个场景。业务数据结构、写入确认和撤销机制不变。旧阶段产物、`.tmp/skyline-timed-label/`过程资料及本轮正式证据全部保留；登记只追加，不构成清理授权。
