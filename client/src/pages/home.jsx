import { useState, useEffect, useContext, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { AuthContext, ToastContext, RegenerateContext } from '../app';
import { api, CATEGORIES, fetchCategories } from '../api';
import BackgroundCarousel from '../components/BackgroundCarousel';

// ── Spacing tokens ──
const GAP = '1rem';         // 16px
const PAD = '1.5rem';       // 24px
const MOD = '2rem';         // 32px
const CONTAINER = '1280px';

function stripMdImages(text) {
  return text.replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim();
}

export default function Home() {
  const auth = useContext(AuthContext);
  const user = auth?.user;
  const toast = useContext(ToastContext);
  const { regenerateData, setRegenerateData } = useContext(RegenerateContext);
  const [sp, setSp] = useSearchParams();

  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState(CATEGORIES.map(c => ({ name: c, icon: '🏷️', description: '' })));
  const [searchQ, setSearchQ] = useState(sp.get('search') || '');
  const [mainTab, setMainTab] = useState(() => {
    const tab = sp.get('tab');
    return ['image_gen', 'chat', 'canvas'].includes(tab) ? tab : 'image_gen';
  });

  const [genImages, setGenImages] = useState([]);

  const [genPrompt, setGenPrompt] = useState(() => {
    try {
      return sessionStorage.getItem('zenith_gen_prompt') || '';
    } catch {
      return '';
    }
  });

  const [genModel, setGenModel] = useState(() => {
    try {
      return sessionStorage.getItem('zenith_gen_model') || 'gemini';
    } catch {
      return 'gemini';
    }
  });

  const [genAspectRatio, setGenAspectRatio] = useState(() => {
    try {
      return sessionStorage.getItem('zenith_gen_aspect_ratio') || '1:1';
    } catch {
      return '1:1';
    }
  });

  const [genResolution, setGenResolution] = useState(() => {
    try {
      return sessionStorage.getItem('zenith_gen_resolution') || '2K';
    } catch {
      return '2K';
    }
  });

  const [genStatus, setGenStatus] = useState('idle');
  const [genElapsed, setGenElapsed] = useState(0);
  const genTimerRef = useRef(null);
  const appListScrollYRef = useRef(null);

  const [genResults, setGenResults] = useState([]);

  const [genText, setGenText] = useState('');

  const [collapsedHome, setCollapsedHome] = useState(false);

  const [modelOpen, setModelOpen] = useState(false);
  const [ratioOpen, setRatioOpen] = useState(false);
  const [chatUrl, setChatUrl] = useState('http://10.10.0.4:3000/');
  const [resolutionOpen, setResolutionOpen] = useState(false);
  const modelMenuRef = useRef(null);
  const ratioMenuRef = useRef(null);
  const resolutionMenuRef = useRef(null);
  const modelOptions = [
    { key: 'chatgpt', label: 'ChatGPT 模型' },
    { key: 'gemini', label: 'Gemini 模型' },
  ];
  const aspectRatioOptions = [
    { value: '1:1', label: '1:1 方图' },
    { value: '4:3', label: '4:3 横图' },
    { value: '3:4', label: '3:4 竖图' },
    { value: '16:9', label: '16:9 宽屏' },
    { value: '9:16', label: '9:16 竖屏' },
    { value: '3:2', label: '3:2 横幅' },
    { value: '2:3', label: '2:3 竖幅' },
    { value: '21:9', label: '21:9 超宽' },
  ];
  const resolutionOptions = [
    { value: '1K', label: '1K 标准' },
    { value: '2K', label: '2K 高清' },
    { value: '4K', label: '4K 超清' },
  ];


  useEffect(() => {
    fetch('/api/settings/public')
      .then(res => res.json())
      .then(data => setChatUrl(data.ai_chat_url || 'http://10.10.0.4:3000/'))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const tab = sp.get('tab');
    setMainTab(['image_gen', 'chat', 'canvas'].includes(tab) ? tab : 'image_gen');
  }, [sp]);

  const selectMainTab = (tab) => {
    setMainTab(tab);
    setSp(prev => {
      const next = new URLSearchParams(prev);
      if (tab === 'image_gen') next.delete('tab');
      else next.set('tab', tab);
      return next;
    }, { replace: true });
  };

  useEffect(() => {
    try {
      sessionStorage.setItem('zenith_gen_prompt', genPrompt);
    } catch {}
  }, [genPrompt]);

  useEffect(() => {
    if (!modelOptions.some(m => m.key === genModel)) {
      setGenModel('gemini');
      return;
    }
    try {
      sessionStorage.setItem('zenith_gen_model', genModel);
    } catch {}
  }, [genModel]);

  useEffect(() => {
    try {
      sessionStorage.setItem('zenith_gen_aspect_ratio', genAspectRatio);
    } catch {}
  }, [genAspectRatio]);

  useEffect(() => {
    try {
      sessionStorage.setItem('zenith_gen_resolution', genResolution);
    } catch {}
  }, [genResolution]);

  useEffect(() => {
    if (!modelOpen && !ratioOpen && !resolutionOpen) return;

    const handlePointerDown = (event) => {
      if (modelOpen && modelMenuRef.current && !modelMenuRef.current.contains(event.target)) {
        setModelOpen(false);
      }
      if (ratioOpen && ratioMenuRef.current && !ratioMenuRef.current.contains(event.target)) {
        setRatioOpen(false);
      }
      if (resolutionOpen && resolutionMenuRef.current && !resolutionMenuRef.current.contains(event.target)) {
        setResolutionOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [modelOpen, ratioOpen, resolutionOpen]);

  useEffect(() => {
    try {
      sessionStorage.setItem('zenith_gen_results', JSON.stringify(genResults));
    } catch {}
  }, [genResults]);

  useEffect(() => {
    try {
      sessionStorage.setItem('zenith_gen_text', genText);
    } catch {}
  }, [genText]);

  useEffect(() => {
    loadApps();
  }, [category, searchQ]);
  useEffect(() => { fetchCategories().then(setCategories); }, []);

  useEffect(() => {
    return () => {
      if (genTimerRef.current) {
        clearInterval(genTimerRef.current);
      }
    };
  }, []);

  // Drag and drop
  useEffect(() => {
    const prevent = e => e.preventDefault();

    const handleDrop = e => {
      e.preventDefault();

      if (e.target.closest('.gen-panel')) return;

      if (e.dataTransfer.files?.length > 0) {
        addImages(e.dataTransfer.files);
      }
    };

    document.addEventListener('dragover', prevent);
    document.addEventListener('drop', handleDrop);

    return () => {
      document.removeEventListener('dragover', prevent);
      document.removeEventListener('drop', handleDrop);
    };
  }, []);

  // Paste image
  useEffect(() => {
    const handlePaste = e => {
      const items = e.clipboardData?.items;
      if (!items) return;

      const files = [];

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) files.push(file);
        }
      }

      if (files.length > 0) {
        e.preventDefault();
        addImages(files);
        toast('📋 已粘贴 ' + files.length + ' 张图片', 'success');
      }
    };

    document.addEventListener('paste', handlePaste);

    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, []);

  // Regenerate
  useEffect(() => {
    if (!regenerateData) return;

    setGenPrompt(regenerateData.prompt || '');
    setGenModel(regenerateData.model || 'gemini');

    const urls = regenerateData.inputImages || [];
    if (urls.length > 0) {
      // 把之前的参考图 URL 拉回并转成 File，重新填入输入框
      (async () => {
        try {
          const files = await Promise.all(urls.map(async (url, i) => {
            const resp = await fetch(url);
            if (!resp.ok) throw new Error('fetch failed: ' + url);
            const blob = await resp.blob();
            const ext = (blob.type && blob.type.split('/')[1]) || (url.split('.').pop().split('?')[0]) || 'png';
            const name = url.split('/').pop().split('?')[0] || ('ref-' + (i + 1) + '.' + ext);
            return new File([blob], name, { type: blob.type || 'image/' + ext });
          }));
          setGenImages(files);
          toast('已还原提示词和 ' + files.length + ' 张参考图', 'success');
        } catch (e) {
          toast('提示词已还原，但部分参考图加载失败，请手动重新上传', 'warning');
        }
      })();
    }

    setRegenerateData(null);
  }, [regenerateData]);

  async function loadApps(cat) {
    const restoreY = appListScrollYRef.current;
    setLoading(true);

    try {
      const p = new URLSearchParams();
      const activeCategory = cat !== undefined ? cat : category;

      if (activeCategory) p.set('category', activeCategory);
      if (searchQ) p.set('search', searchQ);

      const d = await api(`/apps?${p}`);

      setApps(d.apps || []);
    } catch (e) {
      toast(e.message, 'error');
    }

    setLoading(false);

    if (restoreY !== null && restoreY !== undefined) {
      appListScrollYRef.current = null;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.scrollTo({ top: restoreY, left: 0, behavior: 'auto' });
        });
      });
    }
  }

  function selectCategory(cat) {
    appListScrollYRef.current = window.scrollY;
    setCategory(cat);
  }

  function addImages(files) {
    if (!files) return;
    setGenImages(prev => [...prev, ...Array.from(files)]);
  }

  function removeImage(index) {
    setGenImages(prev => prev.filter((_, i) => i !== index));
  }

  async function submitGen() {
    if (!genPrompt.trim()) {
      return toast('请输入提示词', 'warning');
    }

    setGenStatus('generating');
    setCollapsedHome(false);
    setGenElapsed(0);
    setGenResults([]);
    setGenText('');

    if (genTimerRef.current) {
      clearInterval(genTimerRef.current);
    }

    genTimerRef.current = setInterval(() => {
      setGenElapsed(e => e + 1);
    }, 1000);

    const fd = new FormData();

    fd.append('prompt', genPrompt);
    fd.append('model', genModel);
    fd.append('aspect_ratio', genAspectRatio);
    fd.append('size', genResolution);

    genImages.forEach(file => {
      fd.append('images', file);
    });

    try {
      const d = await api('/generate/image', {
        method: 'POST',
        body: fd,
      });

      const imgs = d.images || [];
      const txt = stripMdImages(d.text || '');

      setGenResults(imgs);
      setGenText(txt);

      if (genTimerRef.current) {
        clearInterval(genTimerRef.current);
        genTimerRef.current = null;
      }

      if (imgs.length === 0 && !txt.trim()) {
        toast('生成完成但无返回内容，请检查提示词或模型配置', 'warning');
      }

      setGenStatus('done');
    } catch (e) {
      toast(e.message, 'error');

      if (genTimerRef.current) {
        clearInterval(genTimerRef.current);
        genTimerRef.current = null;
      }

      setGenStatus('done');
    }
  }

  const categoryCards = [
    {
      key: '',
      icon: '✨',
      label: '所有AI应用',
      desc: '全部 AI 图像生成',
      cat: '',
    },
    ...(categories || []).map(c => {
      const catName = c.name || c;
      const catIcon = c.icon || '🏷️';
      const catDesc = c.description || '';
      if (catName.includes('ComfyUI')) {
        return { key: catName, icon: catIcon || '🎬', label: catName, desc: catDesc || 'ComfyUI 工作流', cat: catName };
      }
      if (catName.includes('SLG')) {
        return { key: catName, icon: catIcon || '⚡', label: catName, desc: catDesc || 'SLG 美术资源', cat: catName };
      }
      return { key: catName, icon: catIcon || '🛠️', label: catName, desc: catDesc || '实用 AI 工具集', cat: catName };
    }),
  ];

  return (
    <div className="min-h-screen text-white relative bg-[#0a0a0f]">
      <BackgroundCarousel />

      <div className="relative z-[2] w-full flex flex-col items-center">
        {/* Hero */}
        <section style={{ paddingTop: '5rem', paddingBottom: MOD }} className="w-full max-w-[1600px] px-6 md:px-12">
          <div style={{ textAlign: 'center' }}>
            <h1 className="text-4xl font-extralight tracking-[0.2em] text-transparent bg-clip-text bg-gradient-to-b from-white to-white/60 drop-shadow-[0_4px_12px_rgba(255,255,255,0.1)]">
              Zenith AI
            </h1>

            <p
              className="text-xs font-light tracking-[0.15em] text-white/40 mt-2"
              style={{ marginBottom: '2.5rem' }}
            >
              基于 ComfyUI 的强大 AI 图像处理平台
            </p>

            {/* 顶部三大主模块切换导航 - 修复形状与光晕融合 */}
            <div className="w-full flex flex-wrap justify-center items-center gap-5 md:gap-6 mb-14 pt-8">
              {[
                {
                  id: 'image_gen', title: 'AI 生图',
                  sub1: 'Zenith Image Pro 全新上线', sub2: '专业画质 · 组图生成',
                  iconImg: '/assets/icon-image.png', bgImg: '/assets/bg-image.png',
                },
                {
                  id: 'chat', title: 'AI 聊天',
                  sub1: 'Zenith Chat 智能助手', sub2: '深度理解 · 灵感碰撞',
                  iconImg: '/assets/icon-video.png', bgImg: '/assets/bg-video.png',
                },
                {
                  id: 'canvas', title: '无限画布',
                  sub1: 'Canvas 无界创作空间', sub2: '自由排版 · 创意发散',
                  iconImg: '/assets/icon-workflow.png', bgImg: '/assets/bg-workflow.png',
                }
              ].map(tab => {
                const isActive = mainTab === tab.id;
                return (
                  <button key={tab.id} onClick={() => tab.id === 'chat' ? window.open(chatUrl, '_blank', 'noopener,noreferrer') : selectMainTab(tab.id)}
                    className={`relative flex items-center gap-2 md:gap-4 px-6 md:px-8 py-4 md:py-5 text-left transition-all duration-500 w-full sm:w-[320px] lg:w-[360px] backdrop-blur-2xl group border rounded-full ${isActive ? 'bg-white/[0.08] border-white/20 shadow-[0_8px_32px_rgba(255,255,255,0.1)] scale-[1.02] hover:scale-105' : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.06] hover:border-white/15 hover:scale-110 shadow-lg'}`}>
                    <div className="relative w-16 h-16 md:w-20 md:h-20 shrink-0 flex items-center justify-center">
                      <img src={tab.bgImg} alt="bg" className={`absolute max-w-none w-[180%] h-[180%] object-contain mix-blend-screen pointer-events-none transition-opacity duration-500 ${isActive ? 'opacity-90' : 'opacity-60 group-hover:opacity-90'}`} style={{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }} />
                      <img src={tab.iconImg} alt="icon" className={`relative z-10 w-8 h-8 md:w-10 md:h-10 object-contain drop-shadow-lg transition-all duration-500 ${isActive ? 'opacity-100' : 'opacity-70 group-hover:opacity-100'}`} />
                    </div>
                    <div className="flex flex-col relative z-10 ml-1">
                      <span className={`text-lg md:text-xl font-bold mb-1 tracking-wide transition-colors ${isActive ? 'text-white' : 'text-white/90'}`}>{tab.title}</span>
                      <span className={`text-[10px] md:text-xs mb-0.5 transition-colors ${isActive ? 'text-white/70' : 'text-white/40'}`}>{tab.sub1}</span>
                      <span className={`text-[10px] md:text-xs transition-colors ${isActive ? 'text-white/50' : 'text-white/30'}`}>{tab.sub2}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Main content */}
        {mainTab === 'image_gen' ? (
          <>
            <div className="w-full max-w-[1600px] mx-auto px-6 md:px-12 pb-24 flex flex-col gap-8 md:gap-10">
          {/* 外层主容器 - 增加了 mb-16 (与下方的间距) 和 gap-8 md:gap-12 (左右两列的间距) */}
          <div className="w-full rounded-[28px] bg-white/[0.06] backdrop-blur-2xl border border-white/15 shadow-[0_10px_40px_rgba(0,0,0,0.35)] py-8 px-6 md:px-10 flex flex-col md:flex-row gap-8 md:gap-12 relative"
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); e.stopPropagation(); addImages(e.dataTransfer.files); }}>
            {/* 左侧图片区域：增加了 mt-2，让它不要太贴紧最顶部的边距 */}
            <div className="shrink-0 mt-6 w-24 md:w-32 translate-x-[5px] md:translate-x-[13px] translate-y-2">
              {(!genImages || genImages.length === 0) ? (
                <div onClick={() => document.getElementById('homeFileInput')?.click()} className="w-full aspect-square rounded-2xl border-2 border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.08] flex flex-col items-center justify-center cursor-pointer transition-colors group">
                  <span className="text-2xl text-white/40 group-hover:text-white/70 transition-colors">+</span>
                  <span className="text-xs text-white/40 group-hover:text-white/70 mt-1 transition-colors">添加图片</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 w-full">
                  {genImages.map((img, index) => (
                    <div key={index} className="aspect-square rounded-xl overflow-hidden border border-white/10 relative group bg-black/20">
                      <img src={URL.createObjectURL(img)} alt={`uploaded-${index}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); removeImage(index); }}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 border border-white/20 text-white/80 text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-500/80 hover:text-white transition-all backdrop-blur-md"
                        title="删除图片"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {/* 缩小的"继续添加"按钮 */}
                  <div onClick={() => document.getElementById('homeFileInput')?.click()} className="aspect-square rounded-xl border-2 border-dashed border-white/20 flex flex-col items-center justify-center cursor-pointer hover:bg-white/[0.08] transition-colors">
                    <span className="text-white/40 text-lg">+</span>
                  </div>
                </div>
              )}
              <input id="homeFileInput" type="file" accept="image/*" multiple hidden onChange={e => addImages(e.target.files)} />
            </div>

            {/* 右侧容器：min-w-0 强制截断防止溢出，justify-between 自动顶开文本和按钮 */}
            <div className="flex-1 flex flex-col min-w-0 justify-between">
              {/* 文本输入 - 删除 flex-1，只保留 min-h，排版交给父级 */}
              <textarea
                className="w-full min-h-[160px] bg-transparent text-white/90 placeholder-white/30 resize-none outline-none text-sm md:text-base leading-relaxed"
                placeholder="Hand-drawn dark fantasy illustration..."
                value={genPrompt}
                onChange={e => setGenPrompt(e.target.value)}
              />

              {/* 按钮区域 - 只用 pt-8 防重叠 */}
              <div className="flex justify-end items-center gap-4 pt-4 pb-3 pr-6 md:pr-10 -translate-x-[10px] md:-translate-x-[18px] -translate-y-3">
                {/* 模型选择下拉 */}
                <div className="relative" ref={modelMenuRef}>
                  <button
                    type="button"
                    onClick={() => setModelOpen(v => !v)}
                    className="relative h-11 pl-8 pr-10 min-w-[160px] flex items-center justify-start rounded-xl bg-white/[0.10] border border-white/15 text-white/90 text-sm md:text-base backdrop-blur-xl hover:bg-white/[0.15] transition-colors"
                  >
                    <span className="truncate text-left">
                      {modelOptions?.find(m => m.key === genModel)?.label || 'Gemini 模型'}
                    </span>
                    <svg className="absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 opacity-70 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M5.25 7.5l4.75 5 4.75-5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                    </svg>
                  </button>

                  {modelOpen && (
                    <div className="absolute right-0 bottom-full mb-2 w-56 p-2.5 rounded-2xl bg-neutral-900/90 text-white/90 border border-white/10 backdrop-blur-xl shadow-2xl z-50">
                      {modelOptions?.map(m => (
                        <button
                          key={m.key}
                          onClick={() => { setGenModel(m.key); setModelOpen(false); }}
                          className="w-full flex items-center gap-3 px-5 py-2.5 rounded-xl hover:bg-white/10 text-sm md:text-base"
                        >
                          <span className="shrink-0">{m.icon}</span>
                          <span className="truncate">{m.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 生图比例下拉 */}
                <div className="relative" ref={ratioMenuRef}>
                  <button
                    type="button"
                    onClick={() => setRatioOpen(v => !v)}
                    className="relative h-11 pl-8 pr-10 min-w-[130px] flex items-center justify-start rounded-xl bg-white/[0.10] border border-white/15 text-white/90 text-sm md:text-base backdrop-blur-xl hover:bg-white/[0.15] transition-colors"
                  >
                    <span className="truncate text-left">
                      {aspectRatioOptions.find(r => r.value === genAspectRatio)?.label || genAspectRatio}
                    </span>
                    <svg className="absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 opacity-70 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M5.25 7.5l4.75 5 4.75-5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                    </svg>
                  </button>

                  {ratioOpen && (
                    <div className="absolute right-0 bottom-full mb-2 w-44 p-2.5 rounded-2xl bg-neutral-900/90 text-white/90 border border-white/10 backdrop-blur-xl shadow-2xl z-50">
                      {aspectRatioOptions.map(r => (
                        <button
                          key={r.value}
                          onClick={() => { setGenAspectRatio(r.value); setRatioOpen(false); }}
                          className={`w-full flex items-center justify-between px-5 py-2.5 rounded-xl hover:bg-white/10 text-sm md:text-base ${genAspectRatio === r.value ? 'bg-white/10 text-white' : 'text-white/75'}`}
                        >
                          <span>{r.label}</span>
                          {genAspectRatio === r.value && <span className="text-xs text-brand">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 画面分辨率下拉 */}
                <div className="relative" ref={resolutionMenuRef}>
                  <button
                    type="button"
                    onClick={() => setResolutionOpen(v => !v)}
                    className="relative h-11 pl-8 pr-10 min-w-[130px] flex items-center justify-start rounded-xl bg-white/[0.10] border border-white/15 text-white/90 text-sm md:text-base backdrop-blur-xl hover:bg-white/[0.15] transition-colors"
                  >
                    <span className="truncate text-left">
                      {resolutionOptions.find(r => r.value === genResolution)?.label || genResolution}
                    </span>
                    <svg className="absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 opacity-70 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M5.25 7.5l4.75 5 4.75-5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                    </svg>
                  </button>

                  {resolutionOpen && (
                    <div className="absolute right-0 bottom-full mb-2 w-44 p-2.5 rounded-2xl bg-neutral-900/90 text-white/90 border border-white/10 backdrop-blur-xl shadow-2xl z-50">
                      {resolutionOptions.map(r => (
                        <button
                          key={r.value}
                          onClick={() => { setGenResolution(r.value); setResolutionOpen(false); }}
                          className={`w-full flex items-center justify-between px-5 py-2.5 rounded-xl hover:bg-white/10 text-sm md:text-base ${genResolution === r.value ? 'bg-white/10 text-white' : 'text-white/75'}`}
                        >
                          <span>{r.label}</span>
                          {genResolution === r.value && <span className="text-xs text-brand">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 立即生成按钮 */}
                <button
                  type="button"
                  onClick={submitGen}
                  className="h-11 px-8 min-w-[140px] rounded-xl font-medium text-white text-sm md:text-base bg-gradient-to-r from-fuchsia-500 to-violet-500 shadow-[0_4px_16px_rgba(139,92,246,0.4)] hover:shadow-[0_6px_24px_rgba(139,92,246,0.6)] active:translate-y-[1px] transition-all flex items-center justify-center gap-2"
                >
                  ⚡ 立即生成
                </button>
              </div>
            </div>
          </div>

          {/* Generating spinner */}
          {genStatus === 'generating' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: `${MOD} 0`,
                color: 'var(--text-secondary)',
              }}
            >
              <div
                className="w-10 h-10 border-[3px] border-white/10 border-t-brand rounded-full animate-spin"
                style={{ marginBottom: GAP }}
              />

              <p className="text-sm">⏳ 正在生成，请稍候...</p>

              {genElapsed > 2 && (
                <p className="text-xs mt-1 opacity-60">
                  已等待 {genElapsed} 秒
                </p>
              )}
            </div>
          )}

          {/* Results */}
          {(genResults.length > 0 || genText) && (
            <div
              className="
                rounded-2xl
                bg-white/[0.06]
                backdrop-blur-2xl
                border border-white/[0.12]
                shadow-[0_12px_60px_rgba(0,0,0,0.45)]
              "
              style={{ padding: PAD, marginBottom: MOD }}
            >
              <div className="flex items-center justify-between gap-4 mb-3">
                <div>
                  <h4 className="text-lg font-semibold text-white">
                    📦 本次生成结果
                  </h4>

                  <p className="text-sm text-text-secondary mt-1">
                    本次生成：{genResults.length} 张图片
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setCollapsedHome(v => !v)}
                  className="
                    h-10 px-7 min-w-[110px]
                    flex items-center justify-center gap-2
                    text-sm font-medium text-white/70
                    bg-white/[0.06]
                    border border-white/10
                    rounded-full
                    backdrop-blur-md
                    hover:bg-white/[0.12]
                    hover:text-white
                    transition-all cursor-pointer
                    shadow-[0_2px_8px_rgba(0,0,0,0.15)]
                  "
                >
                  <span className="text-xs opacity-70">
                    {collapsedHome ? '▶' : '▼'}
                  </span>

                  <span>{collapsedHome ? '展开' : '收起'}</span>
                </button>
              </div>

              {collapsedHome ? (
                <p className="text-sm text-text-secondary truncate">
                  本次生成：{genResults.length} 张图片
                  {genText
                    ? ' · ' +
                      genText.substring(0, 50) +
                      (genText.length > 50 ? '...' : '')
                    : ''}
                </p>
              ) : (
                <div className="flex flex-wrap gap-4 justify-center">
                  {genResults.map((img, i) => (
                    <img
                      key={i}
                      src={img}
                      alt=""
                      className="
                        max-w-[420px] max-h-[420px]
                        rounded-xl cursor-pointer
                        hover:ring-2 hover:ring-brand/40
                        transition-all
                      "
                      onClick={() => window.open(img)}
                    />
                  ))}

                  {genText && (
                    <div
                      className="
                        w-full mt-3 p-5
                        rounded-xl
                        bg-black/20
                        border border-white/5
                        text-[15px] leading-[1.8]
                        text-text-secondary
                        whitespace-pre-wrap
                      "
                    >
                      {genText}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* App grid 区域头部 */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 mt-12 md:mt-14 text-left w-full border-b border-white/10 pb-[37px]">
            {/* 左侧：标题与胶囊分类预留区 */}
            <div className="flex items-center gap-6">
              <h2 className="text-2xl font-bold text-white tracking-wide">
                AI 应用库
              </h2>
              <div className="hidden md:flex items-center gap-3">
                {categoryCards.map(c => {
                  const isActive = category === c.key;
                  return (
                    <button key={c.key}
                      onClick={() => selectCategory(c.key)}
                      className={`min-w-[120px] px-7 py-2.5 rounded-full text-sm font-medium transition-all border ${isActive ? 'bg-white/[0.10] text-white border-white/20 backdrop-blur-2xl shadow-[0_8px_28px_rgba(255,255,255,0.12)] scale-105' : 'text-white/55 hover:text-white border-transparent bg-transparent hover:bg-transparent'}`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 右侧：搜索框 */}
            <div className="relative group w-full md:w-72 shrink-0">
              <input type="text" placeholder="搜索AI应用或描述你的需求"
                value={searchQ}
                onChange={e => setSearchQ(e.target.value)}
                className="w-full h-10 pl-9 pr-4 bg-white/[0.04] border border-white/[0.08] rounded-full text-sm text-white placeholder-white/30 focus:outline-none focus:border-brand/50 focus:bg-white/[0.08] transition-all backdrop-blur-md"
              />
            </div>
          </div>

          {loading ? (
              <div className="flex flex-col items-center py-16 text-text-secondary">
                <div className="w-8 h-8 border-[3px] border-white/10 border-t-brand rounded-full animate-spin mb-4" />
                <span className="text-sm">加载中...</span>
              </div>
            ) : apps.length === 0 ? (
              <div className="flex flex-col items-center py-16 text-center">
                <div className="text-5xl mb-4 opacity-40">
                  {searchQ ? '🔍' : '📭'}
                </div>

                <h4 className="text-lg font-semibold text-white mb-1">
                  {searchQ ? '未找到结果' : '暂无应用'}
                </h4>

                <p className="text-text-secondary text-sm max-w-md">
                  {searchQ ? '换个关键词试试' : '请在管理面板添加应用'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-5">
                {apps.map(app => (
                  <AppCard key={app.id} app={app} />
                ))}
              </div>
            )}
        </div>
      </>
        ) : (
          <div className="flex flex-col items-center justify-center py-40 animate-fade-in">
            <div className="text-7xl mb-6 opacity-80">🚧</div>
            <h2 className="text-2xl font-bold text-white mb-2">功能开发中</h2>
            <p className="text-white/50 text-sm">AI聊天工具与工作流功能正在加紧制作中，敬请期待...</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════ AppCard ═══════ */
function AppCard({ app }) {
  const mediaUrl = (url) => {
    if (!url) return null;
    if (/^https?:\/\//i.test(url) || url.startsWith('/')) return url;
    return '/' + url;
  };

  const cover = mediaUrl(app.cover_image);
  const hoverVideo = mediaUrl(app.cover_video);

  const isGif = hoverVideo?.toLowerCase().endsWith('.gif');
  const videoRef = useRef(null);
  const [hovered, setHovered] = useState(false);

  const badges = (app.category || '')
    .split(',')
    .map(c => c.trim())
    .filter(Boolean);

  const isRunningHub = app.app_type === 'runninghub';

  const handleMouseEnter = () => {
    setHovered(true);

    if (hoverVideo && videoRef.current) {
      if (isGif) {
        videoRef.current.src = hoverVideo;
      } else {
        videoRef.current.play().catch(() => {});
      }
    }
  };

  const handleMouseLeave = () => {
    setHovered(false);

    if (hoverVideo && videoRef.current) {
      if (isGif) {
        videoRef.current.src = '';
      } else {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      }
    }
  };

  return (
    <Link
      to={`/app/${app.id || app.slug}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setHovered(false)}
      className="group relative block w-full aspect-[3/4] rounded-2xl overflow-hidden border border-white/5 hover:border-white/20 hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)] transition-all duration-500 bg-[#141416]"
    >
      {/* 图片完全铺满 */}
      {cover ? (
        <img src={cover} alt={app.name} className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-5xl bg-gradient-to-br from-white/5 to-transparent transition-transform duration-700 group-hover:scale-105">✨</div>
      )}

      {/* 视频悬浮播放层 */}
      {hoverVideo && (
        <video ref={videoRef} src={hoverVideo} loop={!isGif} muted playsInline
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 z-10 ${hovered ? 'opacity-100' : 'opacity-0'}`} />
      )}

      {/* 顶部的运行引擎小角标 */}
      {isRunningHub && (
        <div className="absolute top-3 right-3 px-1.5 py-0.5 bg-warning/15 rounded-[4px] z-20">
          <span className="text-xs text-warning font-medium">🏃 RunningHub</span>
        </div>
      )}

      {/* 极高的底部渐变遮罩 */}
      <div className="absolute inset-x-0 bottom-0 h-3/5 flex flex-col justify-end px-6 py-6 z-20 bg-gradient-to-t from-[#0a0a0f] via-[#0a0a0f]/80 to-transparent">
        <div className="transition-transform duration-300">
          {/* 标签 */}
          {badges && badges.length > 0 && (
            <div className="flex gap-1.5 flex-wrap mb-2">
              {badges.slice(0, 2).map((c, i) => (
                <span key={i} className="px-2 py-0.5 rounded-[4px] text-[10px] bg-white/10 text-white/80 backdrop-blur-sm">{c}</span>
              ))}
            </div>
          )}
          {/* 标题 */}
          <h3 className="text-base md:text-lg font-medium text-white truncate drop-shadow-md">{app.name}</h3>
          {/* 描述 */}
          <p className="text-xs md:text-sm text-white/50 mt-1 line-clamp-2 group-hover:text-white/80 transition-colors duration-300">{app.description || '暂无描述信息'}</p>
          {/* 底部创建者 */}
          {(app.creator_username || app.creator_nickname) && (
            <div className="flex items-center gap-2 mt-3">
              {app.creator_avatar ? (
                <img
                  src={app.creator_avatar.startsWith('/') || /^https?:/i.test(app.creator_avatar) ? app.creator_avatar : '/' + app.creator_avatar}
                  alt=""
                  className="w-5 h-5 rounded-full object-cover ring-1 ring-white/15"
                />
              ) : (
                <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-purple-500 to-pink-500 flex items-center justify-center text-[9px] font-bold text-white ring-1 ring-white/10">
                  {(app.creator_nickname || app.creator_username || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <span className="text-[11px] text-white/55 group-hover:text-white/80 transition-colors truncate">
                {app.creator_nickname || app.creator_username}
              </span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}