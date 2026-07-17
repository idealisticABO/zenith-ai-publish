# 🔥 Zenith AI — AI 创作平台（Publish 版）

基于 ComfyUI 的 AI 图像与视频生成平台。本仓库为 **publish 版**，已包含构建好的前端产物（`client/dist/`），开箱即可部署运行，无需重新构建前端。

> 版本 1.0.0 ｜ 入口 `server.js` ｜ 默认端口 `3456`
> 📄 License: Apache-2.0（见 [LICENSE](./LICENSE)）

---

## ✨ 功能

| 模块 | 功能 |
|------|------|
| 🖼️ AI 图像生成 | 上传 ComfyUI 工作流，自动解析节点生成动态表单，提交生图任务并实时轮询进度 |
| 🏃 RunningHub | 支持 RunningHub 云端工作流，填写 Workflow ID 即可调用 |
| ⚡ 首页 AI 生图 | 集成 Gemini / ChatGPT，无需工作流即可在首页快速出图 |
| ✏️ 提示词优化 | 接入 SiliconFlow，一键润色/扩写提示词 |
| 🖥️ 多服务器 | 配置多个 ComfyUI 节点，应用级指定目标服务器 |
| 👤 用户系统 | 注册 / 登录 / JWT 鉴权 / 个人资料 / 头像 / 修改密码 |
| 🔑 管理后台 | 应用 CRUD、用户管理、服务器管理、系统设置、管理员密码 |
| 📜 任务历史 | 我的任务列表、复制提示词、重新生成、收藏 |
| 🎬 视频背景 | 首页与登录页使用 8 段 mp4 动态背景轮播 |
| 🎨 暗色 UI | React 18 + Tailwind CSS v4 毛玻璃 + 粒子特效 |

### 应用类型

创建应用时支持两种类型，共用封面 / 名称 / 描述 / 分类 / 排序 / 上下架，首页卡片上 RunningHub 应用右上角有 🏃 角标：

| 类型 | 必填字段 | 执行引擎 |
|------|---------|---------|
| 🖥️ ComfyUI | 工作流 JSON 文件 | 本地 / 远程 ComfyUI |
| 🏃 RunningHub | Workflow ID | RunningHub 云端 API |

---

## 🛠️ 技术栈

| 层 | 技术 |
|----|------|
| 前端 | React 18 + React Router 6 |
| 构建 | Vite 5（publish 版已构建至 `client/dist/`） |
| 样式 | Tailwind CSS v4 + 自定义主题 |
| 数据请求 | @tanstack/react-query |
| 表单 | react-hook-form + zod |
| 后端 | Node.js + Express 4 |
| 数据库 | SQLite (better-sqlite3) |
| 鉴权 | JWT + bcryptjs |
| 上传 | Multer |
| AI 生图 | Gemini / ChatGPT (OpenAI 兼容) |
| 图像引擎 | ComfyUI (本地 / 远程) |
| 提示词优化 | SiliconFlow API |

---

## 🏗️ 架构

```
浏览器 (React SPA)
    │
    │  HTTP (localhost:3456)
    ▼
Express Server (server.js)
    │  静态托管 client/dist + 业务接口 + JWT 鉴权
    ▼
SQLite 数据库 (db/zenith.db)
    │  users / apps / tasks / settings / comfyui_servers
    │
    ├──▶ ComfyUI Server (图像生成)
    ├──▶ Gemini / ChatGPT API (首页生图)
    └──▶ SiliconFlow API (提示词优化)
```

---

## 📂 项目结构

```
zenith-ai/
├── server.js                  # Express 主入口
├── package.json               # 后端依赖
├── start.bat                  # Windows 启动脚本
├── list_models.py             # ComfyUI 模型目录扫描
├── prompt_optimize.py         # 提示词优化脚本
│
├── db/
│   └── database.js            # SQLite 初始化 + 表结构 + 迁移
│
├── middleware/
│   └── auth.js                # JWT 鉴权 / 管理员 / 可选认证
│
├── routes/                    # 业务路由 (auth/apps/tasks/admin/generate/prompt/runninghub/...)
├── services/                  # ComfyUI 封装 / 工作流解析
│
├── client/                    # React 前端
│   ├── package.json
│   ├── vite.config.js         # Vite + Tailwind v4
│   ├── public/
│   │   └── bg/                # ⭐ 首页背景视频 (bg-01.mp4 ~ bg-08.mp4)
│   ├── src/                   # 前端源码
│   └── dist/                  # ⭐ publish 版已构建产物 (index.html / assets / bg)
│
├── uploads/                   # 运行时上传目录 (封面 / 工作流 / 头像 / 临时)
└── output/                    # 运行时输出目录 (首页生图)
```

> `uploads/` 与 `output/` 为运行时目录，首次启动自动创建。

---

## 🎬 网站背景视频

首页与登录页使用**视频背景**（非图片），由 `client/src/components/BackgroundCarousel.jsx` 实现：

- **素材**：8 段 mp4 视频，位于 `client/public/bg/bg-01.mp4` ~ `bg-08.mp4`
- **轮播**：每 8 秒切换一段，1.5 秒淡入淡出过渡
- **播放**：静音 (`muted`) + `playsInline`，自动播放并预加载下一段
- **视觉**：`blur(4px) saturate(1.5) brightness(0.88)` 滤镜 + `scale(1.08)`，底部渐变遮罩保证内容可读
- **容错**：视频提前结束时立即切换；超时兜底切换，避免停在最后一帧

> 如需替换背景，覆盖 `client/public/bg/` 下的 mp4 文件即可（建议保持文件名 `bg-01.mp4` ~ `bg-08.mp4`，或在 `BackgroundCarousel.jsx` 的 `VIDEOS` 数组中调整路径）。

---

## 🚀 部署

本仓库为 publish 版，前端已构建（`client/dist/`），**部署时无需构建前端**，只需安装后端依赖、配置环境变量、启动即可。

### 1. 环境要求

| 依赖 | 版本 | 说明 |
|------|------|------|
| Node.js | ≥ 18（推荐 20 LTS） | 后端运行 |
| npm | 随 Node.js | 包管理 |
| ComfyUI | 运行中 | 图像生成引擎 |
| Git | 任意 | 获取代码 |

### 2. 获取代码

```bash
git clone https://github.com/idealisticABO/zenith-ai.git
cd zenith-ai
```

### 3. 安装后端依赖

```bash
npm install
```

> publish 版前端已构建，**无需** `cd client && npm install && npm run build`。若需修改前端，见下方「开发模式」。

### 4. 配置环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `3456` | Web 服务端口 |
| `JWT_SECRET` | 内置默认 | JWT 签名密钥，**生产环境务必替换为长随机串** |

Windows PowerShell：

```powershell
$env:PORT="3456"
$env:JWT_SECRET="替换为一个足够长的随机字符串"
node server.js
```

Linux / macOS：

```bash
export PORT=3456
export JWT_SECRET="替换为一个足够长的随机字符串"
node server.js
```

> Gemini / ChatGPT、SiliconFlow、RunningHub、ComfyUI 等密钥通过管理后台「系统设置」在线配置，**切勿写入代码或提交到 GitHub**。

### 5. 启动

```bash
node server.js
```

启动成功输出：

```
✅ Zenith AI Server running at http://0.0.0.0:3456
📁 Uploads: .../uploads
📁 Output: .../output
👤 Default admin: admin / admin123
✅ Database initialized
```

访问 `http://localhost:3456` 即可打开平台。

### 6. 默认管理员

| 项 | 值 |
|------|------|
| 用户名 | `admin` |
| 密码 | `admin123` |

**首次登录后请立即在管理面板修改密码。**

---

## ⚙️ 配置

所有外部服务密钥与连接信息均在**管理后台 → 系统设置**中在线配置：

| 配置项 | 说明 |
|--------|------|
| ComfyUI 地址 | `http://127.0.0.1:8188`（或远程服务器） |
| ComfyUI 安装路径 | 用于模型列表扫描 |
| 图片生成 API | Gemini / ChatGPT 的 API Key / URL / 模型 |
| 提示词优化 | SiliconFlow API Key + 模型名称 |
| 多服务器 | 添加多个 ComfyUI 节点，应用详情页可选目标 |

ComfyUI 需启用 CORS 并监听外部地址：

```bash
python main.py --enable-cors-header --listen 0.0.0.0
```

---

## 💻 开发模式（修改前端）

如需修改前端，重新构建 `client/dist/`：

```bash
# 终端 1：后端
node server.js

# 终端 2：前端热更新开发
cd client
npm install
npm run dev
# → http://localhost:5173 (Vite，/api 代理到后端)

# 修改完成后重新构建 publish 产物
npm run build
```

---

## 📝 说明

- 首次启动自动初始化 SQLite 数据库与管理员账户
- `.gitignore` 已忽略：`node_modules/`、`db/zenith.db*`、`output/*`、`uploads/*`（保留 `.gitkeep` 目录骨架）、`.env`、`*.log`
- 生产部署建议使用进程管理器（如 PM2）+ 反向代理（如 Nginx）+ HTTPS
