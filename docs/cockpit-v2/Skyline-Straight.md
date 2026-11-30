# Skyline · 单条直线航线

2026-11-27。本轮只替换驾驶舱中部 Skyline，不更改导航、顶部时钟、今日焦点、底部信息区及其他页面。新局部参考图取代旧弯曲航迹；小旗子视为真实任务信标的占位，不生成无任务的装饰航标。

## 实现

- 09:00–21:00 唯一水平航线，主要刻度为 09、12、15、18、21 点；小型原创民航机鼻尖随本机真实时间移动，起止时间外停在端点。
- 选中且已有明确当日时刻的本人待办锚定在线上；任务名称打开原有详情，焦点、完成、移除沿用原交互。五项同刻使用不同标签层，避免互相遮挡。
- 日期型和没有时分的记录进入独立“待安排”。仅以只读方式识别既有 `due` 中含 Z 或时区偏移的完整 ISO datetime；不引入新字段、不从正文猜测时间、不将日期填成时刻。明确时间处于 09–21 以外的事项显示原时间并留在待安排。
- 完成动作仍须原确认弹窗与现有服务写入 Markdown；已完成节点留在线上，名称轻柔下沉，并随距离淡化，点击打开唯一主记录。经过时间不会自动完成任务。
- 当前视图仅在内存中观察完成时刻。旧记录没有完成时间字段，重开后显示“完成时刻未记录”，相对序列放在飞机后方，位置不代表历史事件时刻。没有把截止时间冒充完成时间，也没有持久化平行业务数据。
- 保留原有原创山脉背景；不增加波浪线、山形航路、坐标网格或航空仪表。默认场景高 180px，只有标签碰撞时增加高度。窄屏在 Skyline 内横滚，不把航线改为竖线。

当前测试库任务没有已确认的时分，实际界面因此主要显示待安排。定时与多个已完成事项的视觉构图见独立原型，其中明确标注为虚构演示，不写入测试库。

## 先原型，后接入

`src/flow-desk/skyline-prototype.html` 可直接离线打开；固定 15:40 的虚构演示支持点击信标、完成、重开和重置，没有 Vault、网络或存储访问。先离线渲染验证构图，再接入现有视图。生产 UI 和原型分别保留，不把示例时间带入真实数据。

内置浏览器连接不可用，原型使用离线 Chrome 渲染；实际插件截图与交互证据来自既有 Obsidian 1.12.7 实机回归连接。

## 验证

- `node src/flow-desk/skyline-layout.test.cjs`：明确时间、日期、模糊文字、其他日期、时段外、归属/状态过滤、未知历史、两端限制及无输入修改。
- `tests/cockpit-v2/skyline_straight.py`：真实添加、移除、完成前确认、Markdown todo→done→撤销 todo、历史打开原件、详情、减少动态、v1 回退，以及 1600/760/500px 无全页横向溢出。149 份 Markdown 在完成/撤销后恢复原字节；13 份业务源文件没有变更。
- 同脚本对比重建前后导航、时钟、焦点、三栏、底部的 DOM 与展示属性，排除自然变化的时钟秒数和测试写入导致的修改时间后保持一致。Skyline 高度变化导致其下方纵向位置移动属于局部布局结果。
- `tests/cockpit-v2/skyline_boundaries.py`：临时只读投影五项同刻信标，验证标签和工具互不重叠、21:00 按钮不被裁切、09:00/21:00 飞机完整显示；投影在 finally 中恢复，没有保存排程或首选项。
- 截图、局部 GIF、结果及保留的排障记录：`tests/atlas-v1-evidence/skyline-straight/`，不上传 Vault、证据或运行 profile。

继续使用 `tests/atlas-v1-vault` 和原启动器；v1 View、样式和 Git 标签完整保留。撤销仍不重建此前已清理的个案行动指针，这是原业务规则。没有安装插件、迁移业务库或修改生产配置。

## 开源参考核对

以下为 2026-11-27 GitHub 元数据快照；成本为本轮局部改造的判断，不是外部项目的承诺。

| 项目 | Stars / 最近推送 UTC | 许可、技术 | 可用范围与改造成本 |
| --- | --- | --- | --- |
| [Tideline](https://github.com/Qua-Drant/Tideline) | 31 / 2026-11-25 | MIT、TypeScript、Obsidian | 最适合借鉴时间线与场景融合；航空场景与现有任务服务仍需定制。直接替换插件会引入不同产品结构，本轮仅借鉴交互，局部成本低于迁移。 |
| [TaskNotes](https://github.com/callumalpass/tasknotes) | 2291 / 2026-11-26 | MIT、TypeScript、Obsidian/Bases | 可独立使用任务与日历视图；接入当前记录与确认机制需适配，缺少本轮航空场景。部署需新增插件，整体替换成本高。 |
| [Day Planner](https://github.com/ivan-lednev/obsidian-day-planner) | 2743 / 2026-10-08 | MIT、TypeScript/Svelte、Obsidian | 可独立使用时间规划视图；需适配任务格式、重绘航空场景并约束计划交互，成本中高。新增插件和另一套任务解析会扩大兼容风险。 |

三个项目均不能直接满足“仅改现有 Skyline、零新插件、保留业务模型”。本轮沿用现有 ItemView 与业务服务，不复制第三方代码或素材。

## 局部底图调整（2026-11-27）

按用户反馈将 Skyline 的山脉与机场放到左侧，右侧留白。复用原素材，仅镜像局部装饰层、按高度完整呈现；原文件不变，文字、航线、飞机及信标不翻转。其他区域共享底图、顶部与底部布局保持原样。已检查1600/760px截图与横向溢出，装饰层不接收鼠标事件，149份Markdown内容未变。截图保留于 tests/atlas-v1-evidence/skyline-left/。

## 透明底与矩形边界修复（2026-11-27）

上一轮使用整块 paper 背景遮盖旧山景，造成明显矩形卡片痕迹；局部复用的原画也有不透明纸色。本次移除 Skyline 实色底，使用真正 RGBA 透明的 `design-assets/aviation-skyline-alpha-v4.png`。山机场保持左侧，素材本身已左置，不再翻转。原始 v3 素材完整保留。

新素材由内置 image_gen 对原画执行去底与位置调整，未用图像脚本擦底。模式：built-in edit，transparent_background=true。保存原件之外另复制到 D 盘项目。提示词如下：

> Edit target is the attached existing watercolor aviation landscape. Make a production UI transparent PNG cutout of ONLY the blue-gray snow mountains, soft trees, small airport and control tower. Preserve original restrained watercolor style, small airport, and mountain contours; do not add objects. Remove ALL warm cream paper, sky, clouds, ivory margins and solid background, replacing with real alpha transparency, not a checkerboard pattern. Natural feathered watercolor edges fading to full alpha zero on all canvas edges; no rectangular image border, no cream halo, no ground rectangle. Composition should be low panoramic landscape, concentrated on LEFT half with airport/control tower at far left and highest mountains at left, fading naturally towards empty transparent right. Keep mountain interiors and snow visible; semi-transparent delicate watercolor wash at outer edges. No text, no aircraft, no UI, no lines. This is a background-removal and repositioning edit, not a new dashboard illustration.

全宽共享旧背景在 Skyline 高度带用相交遮罩柔和挖空，包括页面左右留白，防止旧右山重叠或边缝；高度带之外恢复原遮罩。refresh 和 ResizeObserver 仅更新装饰层坐标，关闭视图时断开观察。不修改业务字段、状态写入或页面内容布局。

`tests/cockpit-v2/skyline_transparency.py` 实测：新图存在真实0–255 alpha，区域背景为透明，2054/1600/760px 无全页横向溢出，遮罩位置随宽度及场景增高更新，装饰不接收鼠标；149份Markdown内容不变。五项同刻边界回归也通过。实机截图与结果保存在 `tests/atlas-v1-evidence/skyline-transparent/`。

## 左侧大幅山景、内容不镜像（2026-11-30）

按用户提供的整图镜像样例，仅借鉴山景在左侧大幅展开的构图。装饰伪层上移并放大，继续使用原alpha素材；没有翻转标题、任务、操作、飞机或时间轴。唯一功能文件改动为styles.css中的一行背景尺寸/位置。2054/1600/760px透明和布局检查通过，149份Markdown未变；额外核验09/12/15/18/21左到右顺序及文字/飞机无镜像。当前实机截图和结果保留于tests/atlas-v1-evidence/skyline-large-left/。
