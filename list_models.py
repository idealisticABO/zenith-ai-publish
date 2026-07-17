# -*- coding: utf-8 -*-
"""List available models from a ComfyUI models directory."""
import sys
import os
import json

MODEL_DIRS = {
    'checkpoints': 'checkpoints',
    'loras': 'loras',
    'controlnet': 'controlnet',
    'vae': 'vae',
    'unet': 'unet',
    'upscale_models': 'upscale_models',
    'clip': 'clip',
}

def list_models(base_path, model_type=None):
    """List model files from ComfyUI models directory"""
    result = {}
    for key, subdir in MODEL_DIRS.items():
        if model_type and key != model_type:
            continue
        full_path = os.path.join(base_path, subdir)
        if not os.path.isdir(full_path):
            result[key] = []
            continue
        models = []
        for root, dirs, files in os.walk(full_path):
            for f in files:
                if f.endswith(('.safetensors', '.ckpt', '.pt', '.pth', '.bin')):
                    rel = os.path.relpath(os.path.join(root, f), full_path)
                    models.append(rel.replace('\\', '/'))
        result[key] = sorted(models)
    return result

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: python list_models.py <comfyui_path> [model_type]"}))
        sys.exit(1)
    
    base = os.path.join(sys.argv[1], 'models')
    mtype = sys.argv[2] if len(sys.argv) > 2 else None
    
    if not os.path.isdir(base):
        print(json.dumps({"error": f"Models directory not found: {base}"}))
        sys.exit(1)
    
    models = list_models(base, mtype)
    print(json.dumps(models, ensure_ascii=False))
