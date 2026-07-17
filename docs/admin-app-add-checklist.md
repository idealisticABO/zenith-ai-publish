# Zenith AI · 管理面板「添加应用」改造 Checklist

> 来源：`client/src/pages/admin.jsx` + `routes/apps.js` + `services/workflow-parser.js`
> 用法：完成一项就把 `[ ]` 改成 `[x]`，必要时补一行说明。

## P0 · 安全 / 数据正确性（必须先做）

- [x] **路径越权校验**（2026-06-12）：新增 `resolveWorkflowPath()`，`parse-workflow` / `save-config` / `POST /apps` / `PUT /apps/:id` / `GET /:slug/config` 全部改用，越出 `uploads/workflows/` 直接拒绝。
- [x] **工作流上传体积/节点数限制**（2026-06-12）：`upload/workflow` 限制 5MB + 节点数 ≤ 1000。
- [x] **`runninghub_node_info` JSON 校验**（2026-06-12）：`createApp` / `updateApp` 提交前 JSON.parse，错误 toast + 中止。
- [x] **`save-config` 失败的提示**（2026-06-12）：失败时 toast error 并中止提交，不再静默继续。
- [x] **`exposedIds` 类型统一**（2026-06-12）：后端 `save-config` / POST / PUT 均 `exposed_nodes.map(String)`；parser 本身 `nodeId = String(rawNode.id)`；前端 `startEdit` 还原时 `String(c.nodeId)`。

## P1 · 减少静默 bug + 用户体验

- [x] **工作流改为「保存时再上传」**（2026-06-12）：选文件后走新接口 `POST /apps/parse-workflow-upload`（内存解析不落盘），提交时才 `uploadWorkflow()` 落盘；`createApp`/`updateApp` 用最终路径 `finalWfPath`/`editWfPath` 生成配置。
  - [x] 后端新增 `parse-workflow-upload`（multer memoryStorage，5MB + 1000 节点限制）。
- [x] **离开/刷新保护**（2026-06-12）：弹窗打开时挂 `beforeunload`，关闭时移除。
- [x] **`category` 默认字面量统一为常量**（2026-06-12）：`DEFAULT_CATEGORY`，4 处字面量全部替换。
- [ ] **回车提交支持**：添加/编辑应用弹窗改 `<form onSubmit>`（待做，改动面大需整体重排弹窗 DOM）。
- [x] **toast 文案兜底**（2026-06-12）：`api()` 入口加 `humanizeError`，网络错误/JSON 异常/超时统一翻译成中文，全站生效。
- [x] **节点列表 loading 状态**（2026-06-12）：`startEdit` 解析期间复用 `parsingWf` 状态，失败改为 warning toast。

## P2 · 可调试性 / 可见性

- [x] **节点项展示 `#{nodeId} · {classType}`**（2026-06-12）：nodeId 加 `#` 前缀，行尾追加 classType 小字。
- [x] **节点统计摘要**（2026-06-12）：列表顶部显示「总节点 X · 可暴露 Y · 已选 Z」。
- [x] **「全选可用 / 全部取消」三态**（2026-06-12）：`all|partial|none`，partial 时按钮显示「全选可用（已选部分）」。
- [x] **节点列表高度**（2026-06-12）：`maxHeight: clamp(280px, 60vh, 600px)`。
- [x] **`workflow_config` 加 `version` 字段**（2026-06-12）：`buildWorkflowConfig` 输出 `version:'v1'`，`appdetail.jsx` 加载时检测未知版本 console.warn。
- [x] **（额外）ComfyUI 创建时解析失败改为 400 拒绝**（2026-06-12）：非法路径/文件不存在/JSON 坏都直接拒绝创建，不再静默建出空控件应用（已用 API 实测）。

## P3 · 重构 / 一致性

- [x] **抽 `buildConfigFromFile`**（2026-06-12）：POST/PUT 共享逻辑抽成函数（路径校验+存在性+解析+exposed 选择，失败 throw）；POST 拒绝创建，PUT 保留原 config 只记日志。
- [x] **`slug` 冲突时再加后缀**（2026-06-12）：`uniqueSlug()` 先用 `slugify(name)`，冲突再 `-2`/`-3`（实测 slugtest / slugtest-2），不再拼 Date.now()。
- [x] **`delApp` 清理资源**（2026-06-12）：删 tasks + runninghub_tasks；工作流 JSON / 封面文件仅在无其他应用引用时才删（实测共享文件正确保留）。
- [x] **`apps` 表加索引**（2026-06-12）：`idx_apps_published_sort`（is_published+sort_order+created_at）、`idx_apps_app_type`、`idx_apps_category`，启动迁移自动建。
- [x] **`usage_count` 决策**（2026-06-12）：保留。ComfyUI 提交已维护；补上 RunningHub `create` 成功后同样 +1，两体系一致。
- [ ] **`comfyui_servers` 引入 `user_id` 字段**（维持 backlog，未动）。

## P4 · 可访问性 / 视觉细节

- [x] **节点 checkbox 用 `<label>` 包裹**（2026-06-12）：原来已是 label 包裹；无头浏览器实测点击文字区域可切换勾选。
- [x] **封面/视频/工作流体积提示**（2026-06-12）：三个拖拽区分别标注「≤ 10MB / ≤ 50MB / ≤ 5MB」，且前端选文件时超限直接 toast 拒绝，不再等后端 413。
- [x] **上传进度**（2026-06-12）：新增 `apiUpload()`（XHR + onprogress），封面/视频/工作流三个上传改用；提交按钮显示「上传中 N%」。
- [x] **解析失败重试**（2026-06-12）：解析失败保留文件引用，拖拽区内显示错误原因 + 「重试解析」按钮；清除/重选/关闭弹窗时重置错误状态。

## 跟踪建议

- 每完成一项 commit 一次，提交信息：`Checklist: <item>`。
- P0 项落地后立刻 build + 重启 + 让用户硬刷验证，再继续下一档。
- 改动较大的项（工作流上传时机、`resolveWorkflowConfig` 抽离）单独开分支，验证后再合主线。
