export default function Tutorial() {
  const chapters = [
    {
      title: '1. 平台整体结构',
      icon: '🧭',
      points: [
        ['首页 AI 生图', '用于快速文生图、图生图。填写提示词，选择模型、画幅比例和分辨率，点击生成即可。'],
        ['AI 应用库', '展示 ComfyUI 和 RunningHub 应用卡片。点击卡片进入应用详情页，按表单填写参数后生成。'],
        ['我的任务', '查看最近 30 天任务记录，可收藏、复制提示词、重新生成、预览结果。'],
        ['资产库', '集中管理生成后的图片和视频，支持按类型筛选、预览、单个删除和批量删除。'],
        ['管理面板', '管理员用于创建应用、上传封面、配置工作流、设置 API Key、管理用户和分类。'],
      ],
    },
    {
      title: '2. 首页 AI 生图怎么用',
      icon: '✨',
      points: [
        ['输入提示词', '描述越具体，生成越稳定。建议写清主体、风格、场景、镜头、光线、材质和用途。'],
        ['上传参考图', '可以拖拽或点击上传参考图片，用于图生图、风格参考或角色参考。'],
        ['选择模型', 'Gemini 和 ChatGPT 适合不同风格；如果一个模型不理想，可以复制提示词换另一个模型重试。'],
        ['画幅与分辨率', '画幅决定构图比例，例如 16:9 适合横版视频封面，9:16 适合竖屏内容；分辨率作为生成质量参考。'],
        ['查看结果', '生成完成后会在当前页面展示结果，同时写入我的任务和资产库，方便后续管理。'],
      ],
    },
    {
      title: '3. 使用 ComfyUI 应用',
      icon: '⚙️',
      points: [
        ['进入应用', '在首页 AI 应用库选择一个 ComfyUI 应用，点击卡片进入详情页。'],
        ['填写参数', '应用页会根据后台暴露的节点生成表单，例如提示词、图片上传、数字、下拉选项、开关等。'],
        ['上传图片', '图片控件支持点击选择和拖拽上传。上传后应先确认预览图正确，再开始生成。'],
        ['提交生成', '点击生成后，系统会把表单参数自动映射到 ComfyUI 工作流节点并提交到服务器。'],
        ['结果展示', '生成完成后会展示图片、视频或 3D 模型等结果，并同步保存到任务和资产库。'],
      ],
    },
    {
      title: '4. 如何用 ComfyUI 构建一个应用',
      icon: '🛠️',
      points: [
        ['准备工作流', '先在 ComfyUI 中把工作流调通，确认输入节点、输出节点和默认参数都能正常生成。'],
        ['导出 JSON', '在 ComfyUI 中导出工作流 JSON 文件。建议给关键节点命名清楚，方便后台识别和维护。'],
        ['上传到后台', '进入管理面板 → 应用 → 添加应用，选择 ComfyUI 工作流并上传 JSON 文件。'],
        ['暴露节点', '系统会解析工作流节点。只勾选希望用户编辑的字段，例如提示词、上传图、seed、尺寸、模型选择等。'],
        ['设置封面', '拖入封面图和悬停预览视频/GIF。封面决定首页卡片展示效果，建议使用清晰的 3:4 视觉图。'],
        ['测试发布', '先保存并自己跑一次测试，确认参数映射和结果展示正确，再勾选上架。'],
      ],
    },
    {
      title: '5. 使用 RunningHub 应用',
      icon: '🏃',
      points: [
        ['填写 Workflow ID', '创建 RunningHub 应用时填写 RunningHub 的 Workflow ID。'],
        ['配置节点参数', '把 RunningHub 请求示例中的 nodeInfoList 粘贴到后台，系统会解析为可提交的节点参数。'],
        ['图片上传节点', '用户上传图片后，系统会先上传到 RunningHub，再把返回的 fileName 写入对应节点。'],
        ['结果类型', 'RunningHub 返回 mp4、图片或模型文件时，系统会按 outputType 或 URL 后缀识别并展示。'],
        ['注意事项', 'RunningHub 结果链接可能有有效期，重要结果应及时下载或保存到资产库。'],
      ],
    },
    {
      title: '6. 我的任务与资产库',
      icon: '📦',
      points: [
        ['我的任务', '更适合查看一次生成的完整记录，包括应用、提示词、状态、结果和时间。'],
        ['资产库', '更适合按文件管理最终产物，例如筛选图片/视频、预览、删除、批量清理。'],
        ['收藏任务', '重要任务可以收藏，后续在我的任务中快速筛选。'],
        ['重新生成', '对满意的任务可以复制提示词或直接重新生成，快速迭代版本。'],
      ],
    },
    {
      title: '7. 管理员维护建议',
      icon: '🔐',
      points: [
        ['分类管理', '给应用设置清晰分类，首页应用库会更容易浏览。'],
        ['封面规范', '封面图建议统一比例和风格；悬停视频用于展示动态效果，但不要过大。'],
        ['API 配置', 'Gemini、ChatGPT、RunningHub 等 Key 只在后台配置，不要写进前端代码。'],
        ['上线前测试', '每个新应用至少测试一次上传、生成、结果展示、任务记录和资产库保存。'],
      ],
    },
  ];

  return (
    <div className="container" style={{ padding: '40px 0' }}>
      <h2>📖 使用教程</h2>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
        这里按页面板块和实际工作流梳理 Zenith AI 的使用方法，适合新用户和管理员快速上手。
      </p>

      <div style={{ display: 'flex', gap: 16, marginTop: 20, flexWrap: 'wrap' }}>
        {[
          { label: '首页生图', value: 'Generate', icon: '✨', color: 'var(--primary)' },
          { label: '应用工作流', value: 'Workflow', icon: '⚙️', color: 'var(--success)' },
          { label: '任务资产', value: 'Assets', icon: '📦', color: '#22d3ee' },
          { label: '后台管理', value: 'Admin', icon: '🔐', color: '#f59e0b' },
        ].map(s => (
          <div key={s.label} className="glass-info-card" style={{ flex: '1 1 140px', textAlign: 'center', padding: 20 }}>
            <div style={{ fontSize: 24, marginBottom: 4 }}>{s.icon}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div className="glass-card-fallback" style={{ marginTop: 12, padding: 28, minHeight: 400 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 18 }}>
          {chapters.map(chapter => (
            <section key={chapter.title} style={{ padding: 22, borderRadius: 18, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.04)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div style={{ fontSize: 28 }}>{chapter.icon}</div>
                <h3 style={{ fontSize: 19, margin: 0, color: '#fff' }}>{chapter.title}</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {chapter.points.map(([label, text]) => (
                  <p key={label} style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.75, fontSize: 14 }}>
                    <strong style={{ color: '#fff' }}>{label}：</strong>{text}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
