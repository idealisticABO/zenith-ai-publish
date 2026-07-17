# -*- coding: utf-8 -*-
"""
SiliconFlow Prompt Optimizer — called by Node.js backend
Usage: python prompt_optimize.py "<user_prompt>" [--model MODEL]
Outputs the optimized prompt to stdout.
"""
import sys
import json
import requests

# Force UTF-8 output on Windows
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')

# =========================
# Configuration
# =========================
API_KEY = "sk-ggnytavtadrjiighyiiwrzvaogcfvinhccvcdfqckuhurepe"
API_URL = "https://api.siliconflow.cn/v1/chat/completions"
MODEL_NAME = "Pro/zai-org/GLM-5.1"
CONFIG_PATH = "uploads/prompt_config.json"

def load_system_prompt():
    """Load and build system prompt from JSON config"""
    try:
        with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
            config = json.load(f)
        
        r = config.get('role_config', {})
        s = config.get('output_schema', {})
        rules = config.get('transformation_rules', [])
        ex = config.get('example_transformation', {})
        
        system = f"""You are a {r.get('identity', 'Prompt Engineer')} specialized in optimizing prompts for {r.get('target_model', 'image generation')}.

Your task: {r.get('description', 'Transform vague descriptions into structured prompts')}.

OUTPUT STRUCTURE (respond in Chinese, output as a single final string):
1. SUBJECT: {s.get('subject', {}).get('focus', '')}
2. ENVIRONMENT: {s.get('environment', {}).get('setting', '')}
3. CINEMATOGRAPHY: {s.get('cinematography', {}).get('camera', '')}
4. ARTISTIC STYLE: {s.get('artistic_style', {}).get('medium', '')}

RULES:
{chr(10).join(f'{i+1}. {rule}' for i, rule in enumerate(rules))}

IMPORTANT: Output ONLY the final optimized prompt string. Do NOT include JSON, markdown, or explanation.

Example input: "{ex.get('input', '')}"
Example output: "{ex.get('final_string', '')}" """
        return system
    except Exception as e:
        print(f"CONFIG_ERROR: {e}", file=sys.stderr)
        return None

def optimize(user_prompt, model=None):
    system_prompt = load_system_prompt()
    if not system_prompt:
        print("ERROR: Failed to load prompt config", file=sys.stderr)
        sys.exit(1)
    
    payload = {
        "model": model or MODEL_NAME,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ],
        "temperature": 0.7,
        "max_tokens": 800
    }
    
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {API_KEY}"
    }
    
    try:
        response = requests.post(API_URL, headers=headers, json=payload, timeout=45)
        response.raise_for_status()
        data = response.json()
        optimized = data["choices"][0]["message"]["content"]
        
        # Clean output
        cleaned = optimized.strip()
        if cleaned.startswith('{') and '"final_string"' in cleaned:
            try:
                parsed = json.loads(cleaned)
                cleaned = parsed.get('final_string', cleaned)
            except:
                import re
                match = re.search(r'"final_string"\s*:\s*"([^"]+)"', cleaned)
                if match:
                    cleaned = match.group(1)
        
        print(cleaned)
    except requests.exceptions.Timeout:
        print("ERROR: Request timeout (45s)", file=sys.stderr)
        sys.exit(1)
    except requests.exceptions.HTTPError as e:
        print(f"ERROR: HTTP {e.response.status_code}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python prompt_optimize.py \"<prompt>\" [--model MODEL]", file=sys.stderr)
        sys.exit(1)
    
    user_prompt = sys.argv[1]
    model = None
    
    # Parse optional --model flag
    for i, arg in enumerate(sys.argv):
        if arg == '--model' and i + 1 < len(sys.argv):
            model = sys.argv[i + 1]
    
    optimize(user_prompt, model)
