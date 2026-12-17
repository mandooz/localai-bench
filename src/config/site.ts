export const SITE_CONFIG = {
  name: 'LocalAI Bench',
  shortName: 'LocalAI Bench',
  tagline: 'Auto-Detect Your GPU & Simulate Exact Local AI VRAM, Tokens/Sec & Cloud Costs',
  description:
    'Instantly test whether your GPU or Apple Silicon Mac can run Llama, Qwen, DeepSeek, Gemma, FLUX, and Wan video models locally — with real VRAM math, quantization sizing, copy-paste commands, and Cloud GPU cost comparisons.',
  url: import.meta.env.SITE || 'https://localaibench.com',
  email: 'contact@localaibench.com',
} as const;
