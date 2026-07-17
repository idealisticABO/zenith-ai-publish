/**
 * ComfyUI Workflow Parser — Maps every node in a workflow JSON to structured metadata.
 *
 * Node entry fields:
 *   nodeId     — string, the node's id in the workflow
 *   title      — display name (from _meta.title or class_type)
 *   classType  — ComfyUI class_type (e.g. "CheckpointLoaderSimple")
 *   inputs     — summarised inputs dict (refs as "[ref:N]", long strings truncated)
 *   rawInputs  — full original inputs dict (for path extraction, buildOverrides, etc.)
 *   isOutput   — true for SaveImage / PreviewImage / ShowText / video out
 *   isInternal — true for samplers, VAEs, encoders, utilities
 *   control    — suggested Web control descriptor, or null for output/internal nodes
 *   subControls— optional multi-level controls for complex nodes (e.g. CR Select Model)
 *
 * Control types emitted:
 *   number_input  → Int / Float / Number widgets
 *   text_input    → JjkText / String / Text (with multiline hint)
 *   image_upload  → LoadImage
 *   video_upload  → LoadVideo / VHS_LoadVideo
 *   toggle        → Switch (2-target), BoolInput, boolean fields
 *   select        → CR Switch / ImpactSwitch with named targets
 *   model_select  → Checkpoint / LoRA / UNET / ControlNet / VAE / CLIP loaders
 *   seed          → CR Seed (number + randomize + dice)
 *   internal      → hidden (samplers, VAEs, utilities, API keys)
 *   internal_image→ hidden image (reference/style images loaded from hardcoded paths)
 *
 * Exports:
 *   parseAllNodes(workflowObj) → node[]
 *   buildWorkflowConfig(allNodes, exposedNodeIds, overrides?) → {controls, internalImages, outputNodes}
 *   buildOverrides(config, formValues, uploadedFiles) → overrides object for ComfyUI API
 *   cleanTitle(raw) → string
 */

// ---- Output node detection ----
const OUTPUT_PATTERNS = [
  'saveimage', 'previewimage', 'saveimagewebsocket',
  'showtext', 'showtext|pysssss', 'display',
  'vhs_videocombine', 'savevideo', 'previewvideo',
  'saveanimatedwebp', 'savegif', 'saveaudio', 'save3d',
  'comparer', 'compare'
];

const INTERNAL_PATTERNS = [
  'ksampler', 'sampler', 'vae', 'encode', 'decode',
  'clip', 'depth', 'resize', 'overlay', 'getimagesize',
  'concat', 'translate', 'comfly', 'banana', 'nano',
  'showtext', 'display', 'empty',
  'api', 'key', 'comfly_api',
  'latent', 'conditioning', 'noise', 'guidance',
  'imageonly'  // ImageOnlyCheckpoint → handled as model_select
];

function isOutputNode(classType) {
  const ct = (classType || '').toLowerCase();
  return OUTPUT_PATTERNS.some(p => ct.includes(p));
}

function isInternalNode(classType, title) {
  const ct = (classType || '').toLowerCase();
  const t = (title || '').toLowerCase();
  if (INTERNAL_PATTERNS.some(p => ct.includes(p))) return true;
  if (/api|key/i.test(ct) || t.includes('api')) return true;
  return false;
}

// ---- Control type detection ----
function detectControlType(classType, title, inputs, allNodes) {
  const ctLower = (classType || '').toLowerCase();
  const titleLower = (title || '').toLowerCase();

  // ── Image Loader ──
  if (ctLower.includes('loadimage') || classType === 'LoadImage') {
    const imgPath = inputs.image || '';
    const isRef = titleLower.includes('参考') || titleLower.includes('reference')
      || titleLower.includes('风格') || titleLower.includes('style') || titleLower.includes('seed');
    if (isRef || (imgPath && String(imgPath).trim() && !titleLower.includes('上传') && !titleLower.includes('upload'))) {
      return { type: 'internal_image', label: cleanTitle(title) };
    }
    return { type: 'image_upload', label: cleanTitle(title) || '上传图片', required: true, accept: 'image/*' };
  }

  // ── Video Loader ──
  if (ctLower.includes('loadvideo') || ctLower.includes('vhs_load') || ctLower.includes('videoupload')) {
    return { type: 'video_upload', label: cleanTitle(title) || '上传视频', required: true, accept: 'video/*' };
  }

  // ── Text nodes ──
  if (ctLower.includes('jjktext') || ctLower.includes('cr text') || ctLower.includes('text ')
      || classType === 'Text' || ctLower.includes('primitivenode') || ctLower.includes('string')) {
    const textVal = getTextValue(inputs);
    // Skip internal text targets (used by switches, not user-facing)
    if (titleLower.includes('输出') || titleLower.includes('output') || titleLower.includes('结果')) return { type: 'internal', label: cleanTitle(title) };
    if (ctLower.includes('cr text') && !titleLower.includes('输入') && !titleLower.includes('prompt') && !titleLower.includes('input')) {
      return { type: 'internal', label: cleanTitle(title) };
    }
    return {
      type: 'text_input',
      label: cleanTitle(title) || '文本输入',
      defaultValue: textVal || '',
      placeholder: '请输入...',
      multiline: !!(textVal && textVal.length > 40) || titleLower.includes('prompt') || titleLower.includes('描述')
    };
  }

  // ── Switch ──
  if (ctLower.includes('switch')) {
    const options = findSwitchTargets(allNodes, inputs);
    if (options.length >= 2) {
      // TwoWaySwitch uses selection_setting (0/1), CR Switch uses boolean (true/false)
      const isTwoWay = ctLower.includes('twoway') || ctLower.includes('2way');
      const defaultVal = isTwoWay
        ? String(inputs.selection_setting !== undefined ? inputs.selection_setting : 0)
        : 'true';
      return { type: 'select', label: cleanTitle(title) || '选择', options, defaultValue: defaultVal, switchType: isTwoWay ? 'twoway' : 'boolean' };
    }
    return { type: 'toggle', label: cleanTitle(title) || '开关', defaultValue: inputs.boolean !== undefined ? String(inputs.boolean) : 'true' };
  }

  // ── Model loaders ──
  if (ctLower.includes('checkpointloader') || ctLower.includes('unetloader') || ctLower.includes('loraloader')
      || ctLower.includes('controlnetloader') || ctLower.includes('upscalemodel') || ctLower.includes('cliploader')
      || ctLower.includes('vaeloader') || ctLower.includes('modelloader') || ctLower.includes('加载器')
      || ctLower.includes('imageonly') || ctLower.includes('checkpoint')
      || titleLower.includes('loader') || titleLower.includes('加载') || titleLower.includes('模型')) {
    const ckptName = inputs.ckpt_name || inputs.unet_name || inputs.lora_name || inputs.control_net_name
      || inputs.model_name || inputs.vae_name || inputs.clip_name || inputs.upscale_model || '';
    let modelType = 'checkpoints';
    if (ctLower.includes('lora') || inputs.lora_name !== undefined) modelType = 'loras';
    else if (ctLower.includes('unet') || inputs.unet_name !== undefined) modelType = 'unet';
    else if (ctLower.includes('controlnet') || inputs.control_net_name !== undefined) modelType = 'controlnet';
    else if (ctLower.includes('vae') || inputs.vae_name !== undefined) modelType = 'vae';
    else if (ctLower.includes('clip') || inputs.clip_name !== undefined) modelType = 'clip';
    else if (ctLower.includes('upscale') || inputs.upscale_model !== undefined) modelType = 'upscale_models';
    return { type: 'model_select', label: cleanTitle(title) || '模型', defaultValue: String(ckptName), modelType };
  }

  // ── Int / Float ──
  if (classType === 'Int' || classType === 'Float') {
    const val = inputs.Number ?? inputs.number ?? inputs.value ?? '0';
    const min = inputs.min !== undefined ? Number(inputs.min) : undefined;
    const max = inputs.max !== undefined ? Number(inputs.max) : undefined;
    const step = classType === 'Float' ? 0.01 : 1;
    return { type: 'number_input', label: cleanTitle(title) || '数值', defaultValue: Number(val), min, max, step };
  }

  // ── Seed ──
  if (ctLower.includes('seed') && inputs.seed !== undefined) {
    return { type: 'seed', label: cleanTitle(title) || '随机种子', defaultValue: Number(inputs.seed), min: 0, max: 999999999999 };
  }

  // ── Boolean / Toggle ──
  if (inputs.boolean !== undefined) {
    return { type: 'toggle', label: cleanTitle(title) || '开关', defaultValue: String(inputs.boolean) };
  }

  // ── Sampler / VAE / latent → internal ──
  if (inputs.steps !== undefined || inputs.cfg !== undefined || inputs.denoise !== undefined) return { type: 'internal', label: cleanTitle(title) };
  if (inputs.width !== undefined && inputs.height !== undefined && ctLower.includes('empty')) return { type: 'internal', label: cleanTitle(title) };

  // ── Numeric fallback ──
  if (inputs.seed !== undefined) return { type: 'number_input', label: cleanTitle(title) || '数值', defaultValue: Number(inputs.seed), min: 0, max: 999999999999 };
  if (inputs.Number !== undefined) return { type: 'number_input', label: cleanTitle(title) || '数值', defaultValue: Number(inputs.Number) };
  if (inputs.value !== undefined) return { type: 'number_input', label: cleanTitle(title) || '数值', defaultValue: Number(inputs.value) };

  // ── User-facing inputs (check text, prompt, string fields) ──
  for (const key of ['text', 'prompt', 'string', 'filename_prefix']) {
    if (inputs[key] !== undefined) {
      const v = String(inputs[key] || '');
      return {
        type: 'text_input',
        label: cleanTitle(title) || key,
        defaultValue: v,
        placeholder: '请输入...',
        multiline: v.length > 40 || titleLower.includes('prompt') || titleLower.includes('描述')
      };
    }
  }

  return { type: 'internal', label: cleanTitle(title) };
}

// ---- Build multi-level controls for complex nodes ----
function buildSubControls(node) {
  const inputs = node.inputs || {};
  const ctLower = (node.classType || '').toLowerCase();
  const subs = [];

  // CR Select Model: ckpt_name + lora + strength, etc.
  if (ctLower.includes('selectmodel') || ctLower.includes('cr model')) {
    if (inputs.ckpt_name !== undefined) {
      subs.push({ key: 'ckpt_name', type: 'model_select', label: 'Checkpoint', defaultValue: String(inputs.ckpt_name || ''), modelType: 'checkpoints' });
    }
    if (inputs.lora_name !== undefined) {
      subs.push({ key: 'lora_name', type: 'model_select', label: 'LoRA', defaultValue: String(inputs.lora_name || ''), modelType: 'loras' });
    }
    if (inputs.strength !== undefined) {
      subs.push({ key: 'strength', type: 'number_input', label: '强度', defaultValue: Number(inputs.strength), min: 0, max: 2, step: 0.05 });
    }
    return subs.length > 1 ? subs : null;
  }

  // Nodes with multiple toggles
  if (ctLower.includes('bool') || ctLower.includes('multibool')) {
    for (const [key, val] of Object.entries(inputs)) {
      if (typeof val === 'boolean' || key.startsWith('boolean_') || key === 'value') {
        subs.push({ key, type: 'toggle', label: cleanTitle(key), defaultValue: String(val) });
      }
    }
    return subs.length > 1 ? subs : null;
  }

  // Any node with multiple meaningful scalar inputs
  const scalarKeys = Object.entries(inputs).filter(([k, v]) =>
    typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean'
  );
  if (scalarKeys.length >= 3) {
    for (const [key, val] of scalarKeys) {
      if (typeof val === 'number') {
        subs.push({ key, type: 'number_input', label: cleanTitle(key), defaultValue: val, step: Number.isInteger(val) ? 1 : 0.01 });
      } else if (typeof val === 'boolean') {
        subs.push({ key, type: 'toggle', label: cleanTitle(key), defaultValue: String(val) });
      } else if (typeof val === 'string' && val.length <= 40) {
        subs.push({ key, type: 'text_input', label: cleanTitle(key), defaultValue: val });
      }
    }
    return subs.length >= 3 ? subs : null;
  }

  return null;
}

// ---- Helpers ----
function getTextValue(inputs) {
  const raw = inputs?.text ?? inputs?.string_a ?? inputs?.string ?? inputs?.value ?? '';
  return typeof raw === 'string' ? raw : '';
}

function findSwitchTargets(allNodes, inputs) {
  const options = [];

  // Support TwoWaySwitch (input_1 / input_2) and CR Switch (on_true / on_false)
  const pairs = [
    { key: 'on_true', value: 'true' },
    { key: 'on_false', value: 'false' },
    { key: 'input_1', value: '0' },
    { key: 'input_2', value: '1' },
  ];

  for (const { key, value } of pairs) {
    const ref = inputs[key];
    if (ref === undefined) continue;
    const id = Array.isArray(ref) ? ref[0] : ref;
    const node = allNodes.find(n => String(n.id) === String(id));
    if (!node) { options.push({ value, label: '选项' + (options.length + 1) }); continue; }

    const label = extractNodeLabel(node);
    options.push({ value, label: String(label) });
  }

  return options;
}

function extractNodeLabel(node) {
  const ctLower = (node.class_type || '').toLowerCase();
  const inputs = node.inputs || {};
  const metaTitle = (node._meta && node._meta.title) || '';

  // CR Text / Text nodes → show the text content
  if (ctLower.includes('text') || ctLower.includes('string')) {
    const txt = inputs.text || inputs.string || '';
    if (txt && txt.length <= 40) return txt;
    if (txt) return txt.substring(0, 37) + '...';
    return metaTitle || node.class_type || '文本';
  }

  // Model loaders → show model filename
  const modelName = inputs.ckpt_name || inputs.unet_name || inputs.lora_name
    || inputs.model_name || inputs.vae_name || inputs.clip_name || '';
  if (modelName) {
    // Extract just the filename from a path
    const parts = modelName.replace(/\\/g, '/').split('/');
    return parts[parts.length - 1] || modelName;
  }

  // Image loaders → show image name or title
  if (ctLower.includes('loadimage') || ctLower.includes('image')) {
    const img = inputs.image || '';
    if (img && img.length <= 30) return img;
    return metaTitle || '图片';
  }

  // Depth / preprocessor nodes → show model or title
  const depthModel = inputs.ckpt_name || inputs.da3_model;
  if (depthModel && typeof depthModel === 'string' && depthModel.length <= 30) {
    return depthModel.replace(/\\/g, '/').split('/').pop() || depthModel;
  }

  // Fallback: _meta.title or class_type
  return metaTitle || node.class_type || '节点 ' + node.id;
}

function summarizeInputs(inputs) {
  if (!inputs) return {};
  const s = {};
  for (const [k, v] of Object.entries(inputs)) {
    if (Array.isArray(v)) s[k] = `[ref:${v[0]}]`;
    else if (typeof v === 'object' && v !== null) s[k] = '[obj]';
    else { const t = String(v); s[k] = t.length > 60 ? t.slice(0, 57) + '...' : t; }
  }
  return s;
}

function cleanTitle(title) {
  return (title || '')
    .replace(/^[🔤📝🔧⚙️🎨🖼️📷🔮✂️🗑️🎬📚\s\u{1f300}-\u{1f9ff}]+/u, '')
    .replace(/[\s🅕🅝📅]+$/, '')
    .replace(/\(\w+\)$/, '')
    .trim();
}

// ═══════════════════════════════════════════
//  Main API
// ═══════════════════════════════════════════

function parseAllNodes(workflowObj) {
  // Support both array format and object format
  const rawNodes = Array.isArray(workflowObj)
    ? workflowObj
    : Object.entries(workflowObj).map(([id, node]) => ({ id, ...node }));

  const allNodes = [];
  for (const rawNode of rawNodes) {
    if (!rawNode.id) continue;

    const nodeId = String(rawNode.id);
    const classType = rawNode.class_type || '';
    const title = ((rawNode._meta && rawNode._meta.title) || rawNode.title || classType || '').trim();
    const rawInputs = rawNode.inputs || {};
    const widgetsValues = rawNode.widgets_values || []; // ComfyUI API format

    const output = isOutputNode(classType);
    const control = detectControlType(classType, title, rawInputs, rawNodes);
    const internal = output ? true
      : (control && control.type !== 'internal') ? false
      : isInternalNode(classType, title);

    const entry = {
      nodeId,
      title,
      classType,
      inputs: summarizeInputs(rawInputs),
      rawInputs,
      widgetsValues,
      isOutput: output,
      isInternal: internal,
      control: internal ? null : control
    };

    // Sub-controls for complex nodes (e.g. CR Select Model)
    if (entry.control && entry.control.type !== 'internal') {
      const subs = buildSubControls(rawNode);
      if (subs) entry.subControls = subs;
    }

    allNodes.push(entry);
  }
  return allNodes;
}

function buildWorkflowConfig(allNodes, exposedNodeIds, overrides = {}) {
  const controls = [];
  const internalImages = {};
  const outputNodes = { images: [], text: [], video: [], comparer: [] };

  for (const node of allNodes) {
    // Output nodes
    if (node.isOutput) {
      const ctLower = node.classType.toLowerCase();
      if (ctLower.includes('saveimage') || ctLower.includes('previewimage'))
        outputNodes.images.push(node.nodeId);
      if (ctLower.includes('showtext') || ctLower.includes('display'))
        outputNodes.text.push(node.nodeId);
      if (ctLower.includes('video'))
        outputNodes.video.push(node.nodeId);
      if (ctLower.includes('compar') || ctLower.includes('compare'))
        outputNodes.comparer.push(node.nodeId);
      continue;
    }

    // Internal / API nodes → collect hardcoded images, skip controls
    if (node.isInternal || !node.control || node.control.type === 'internal' || node.control.type === 'api_key') {
      // Preserve internal_image for workflow execution (use rawInputs for full path)
      if (node.control?.type === 'internal_image' && !exposedNodeIds.includes(node.nodeId)) {
        const imgPath = (node.rawInputs?.image) || node.inputs?.image || '';
        if (imgPath) internalImages[node.nodeId] = String(imgPath);
      }
      continue;
    }

    // Exposed controls
    if (exposedNodeIds.includes(node.nodeId)) {
      const ctrl = { ...node.control };
      if (ctrl.type === 'internal_image') {
        ctrl.type = 'image_upload'; ctrl.required = true; ctrl.accept = 'image/*';
        ctrl.label = ctrl.label || '上传图片';
      }
      if (ctrl.type === 'internal' && node.classType.toLowerCase().includes('text')) {
        ctrl.type = 'text_input'; ctrl.label = ctrl.label || '文本输入';
      }
      if (overrides[node.nodeId]) Object.assign(ctrl, overrides[node.nodeId]);
      const entry = { nodeId: node.nodeId, ...ctrl };
      if (node.subControls) entry.subControls = node.subControls;
      controls.push(entry);
    }
  }

  return { version: 'v1', controls, internalImages, outputNodes };
}

function buildOverrides(config, formValues, uploadedImages) {
  const overrides = {};
  if (!config?.controls) return overrides;

  let imgIdx = 0;
  for (const ctrl of config.controls) {
    // Sub-controls for multi-level nodes
    if (ctrl.subControls) {
      for (const sub of ctrl.subControls) {
        const key = `${ctrl.nodeId}:${sub.key}`;
        if (formValues[key] !== undefined) {
          overrides[ctrl.nodeId] = overrides[ctrl.nodeId] || {};
          if (sub.type === 'number_input') overrides[ctrl.nodeId][sub.key] = Number(formValues[key]);
          else if (sub.type === 'toggle') overrides[ctrl.nodeId][sub.key] = formValues[key] === 'true';
          else overrides[ctrl.nodeId][sub.key] = formValues[key];
        }
      }
      continue;
    }

    if (ctrl.type === 'image_upload' || ctrl.type === 'image' || ctrl.type === 'video_upload') {
      if (uploadedImages && uploadedImages[imgIdx])
        overrides[ctrl.nodeId] = uploadedImages[imgIdx];
      imgIdx++;
    } else if (ctrl.type === 'select') {
      if (formValues[ctrl.nodeId] !== undefined) {
        if (ctrl.switchType === 'twoway') {
          overrides[ctrl.nodeId] = Number(formValues[ctrl.nodeId]);
        } else {
          overrides[ctrl.nodeId] = formValues[ctrl.nodeId] === 'true';
        }
      }
    } else if (ctrl.type === 'toggle') {
      if (formValues[ctrl.nodeId] !== undefined)
        overrides[ctrl.nodeId] = formValues[ctrl.nodeId] === 'true';
    } else if (ctrl.type === 'text_input' || ctrl.type === 'text' || ctrl.type === 'textarea') {
      if (formValues[ctrl.nodeId] !== undefined)
        overrides[ctrl.nodeId] = formValues[ctrl.nodeId];
    } else if (ctrl.type === 'number_input') {
      if (formValues[ctrl.nodeId] !== undefined)
        overrides[ctrl.nodeId] = Number(formValues[ctrl.nodeId]);
    } else if (ctrl.type === 'seed') {
      if (formValues[ctrl.nodeId] !== undefined)
        overrides[ctrl.nodeId] = Number(formValues[ctrl.nodeId]);
    } else if (ctrl.type === 'model_select') {
      if (formValues[ctrl.nodeId] !== undefined && formValues[ctrl.nodeId].trim())
        overrides[ctrl.nodeId] = formValues[ctrl.nodeId];
    }
  }

  // Internal images (hardcoded paths from workflow)
  if (config.internalImages) {
    for (const [nodeId, imagePath] of Object.entries(config.internalImages)) {
      if (imagePath && !overrides[nodeId]) overrides[nodeId] = imagePath;
    }
  }

  return overrides;
}

module.exports = { parseAllNodes, buildWorkflowConfig, buildOverrides, cleanTitle };
