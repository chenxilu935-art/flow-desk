# Cockpit v2 — Aviation Field Notes

2026-11-24。本轮改变驾驶舱呈现与交互，六页面职责、业务状态词表和 Markdown schema 不变。

参考 [Tideline](https://github.com/Qua-Drant/Tideline)，只读源码核对至 `2808d6d356f6ef880ee230ed2617f3a50bdbcda9`：

- `src/pages/today.ts`、`src/main.ts`：统一真实时钟驱动小船位置；借鉴时间和业务完成状态的分离。Flow Desk 用09–21而非其06–24。
- `src/data/day.ts`：今日是现有主记录的查询；空白日与全部完成分开。
- `src/data/complete.ts`：各页共用完成入口。Flow Desk 保留自身串行队列和确认，而非复制其状态模型。
- `src/draw/proto/paper-projects.ts`：项目航线对应实际状态与任务；场景为正文让路。

视觉：暖纸、蓝灰细线、深墨正文、少量铜棕焦点；居中大时钟与小飞机；不再使用大面积风景banner。原7张生成素材保留在design-assets，v1回退仍使用测试库内原素材，v2不强行使用与比例不符的大飞机图。

导航保留驾驶舱、工作、Inbox、联系人、星图、工作回顾。驾驶舱中部是Skyline和Incoming/My Actions/Waiting，下部是项目、最近工作及回顾入口。窄窗逐级减少列数，不把个人待办与等待他人合并。

Skyline的09–21轴只编码真实当前时间。当前模型只有截止日期，没有可靠的具体时刻字段，因此本版所有手选航标均位于独立“未指定时间”条；不添加计划时间、不猜测具体时刻。当前焦点最多一个，仅手动切换。允许0–5航标，建议3–5，不为了满足数量生成任务。

完成写回仅本人todo任务：确认→旧plugin.enqueue→最新文件身份/内容/状态与编辑器检查→原生processFrontMatter只改status→读回核验。未完成的事不随时间自动完成。航迹只保存对同一Markdown的路径引用及当前日UI选择，不复制正文；重新打开历史仍读原记录。

完成撤销在15秒内校验相同文件与完成后内容哈希；后续编辑、替换、超时等均拒绝覆盖。撤销只恢复Task.status，不擅自复原已由旧服务清理的Case.personal_task，界面明确提示核对。旧新建撤销与Trash守卫保留原实现。

选中、焦点及今日航迹是插件data.json内cockpitV2偏好，不是业务数据库；与旧pendingPointers合并保存。新日清空当日UI选择，不改任务。历史主记录仍由原列表/日志可查。该偏好按路径引用：改名后的自动跟随尚未实现，避免误连同名文件。

右侧预览展示责任方、行动归属、下一执行人、等待对象、截止及正文；MarkdownRenderer渲染原文，打开主记录继续使用原生编辑器。
