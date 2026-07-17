const fs = require('fs');
const path = require('path');

// Load the system prompt config from the JSON file
let systemPromptCache = null;

function getSystemPrompt() {
  if (systemPromptCache) return systemPromptCache;

  const configPath = path.join(__dirname, '..', 'uploads', 'prompt_config.json');
  if (fs.existsSync(configPath)) {
    try {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      systemPromptCache = buildSystemPrompt(config);
      return systemPromptCache;
    } catch (e) {
      console.error('Failed to load prompt config:', e.message);
    }
  }
  return null;
}

function buildSystemPrompt(config) {
  const r = config.role_config || {};
  const s = config.output_schema || {};
  const rules = config.transformation_rules || [];
  const ex = config.example_transformation || {};

  return `You are a ${r.identity || 'Prompt Engineer'} specialized in optimizing prompts for ${r.target_model || 'image generation models'}.

Your task: ${r.description || 'Transform vague descriptions into structured natural language prompts optimized for image generation.'}

OUTPUT STRUCTURE (respond in Chinese, output as a single final string):
1. SUBJECT: ${s.subject?.focus || 'Specific subject, clothing material, micro-expressions, action poses'}. ${s.subject?.details || 'Avoid adjectives, use nouns and verbs to describe physical states'}.
2. ENVIRONMENT: ${s.environment?.setting || 'Geographic features, weather, atmosphere (smoke/dust/light beams)'}. ${s.environment?.spatial_logic || 'Specify relative positions (left/right/foreground/background)'}.
3. CINEMATOGRAPHY: ${s.cinematography?.camera || 'Lens focal length, camera angle, depth of field'}. ${s.cinematography?.lighting || 'Global illumination, subsurface scattering, specific light direction'}.
4. ARTISTIC STYLE: ${s.artistic_style?.medium || 'Medium type (film/oil painting/3D render), texture details'}. ${s.artistic_style?.color_grading || 'Color tone, contrast, exposure style'}.

RULES:
${rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

IMPORTANT: Output ONLY the final optimized prompt string. Do NOT include JSON structure, markdown formatting, or any explanation. Just output the single concatenated optimized prompt string directly.

Example input: "${ex.input}"
Example output: "${ex.final_string}"`;
}

module.exports = { getSystemPrompt, buildSystemPrompt };
