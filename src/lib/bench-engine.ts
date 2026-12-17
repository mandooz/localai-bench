import gpusRaw from '@/data/gpus.json';
import modelsRaw from '@/data/models.json';
import cloudRaw from '@/data/cloud-gpus.json';

export interface GpuSpec {
  slug: string;
  name: string;
  vendor: 'NVIDIA' | 'AMD' | 'Apple';
  arch: string;
  vramGb: number;
  unified: boolean;
  bandwidthGbs: number;
  fp16Tflops: number;
  tdpWatts: number;
  streetPriceUsd: number;
  matchTokens: string[];
  notes: string;
}

export interface ModelSpec {
  slug: string;
  name: string;
  family: string;
  category: 'llm' | 'coding' | 'reasoning' | 'image' | 'video';
  paramsB: number;
  activeParamsB: number;
  hfRepo: string;
  ollamaTag: string;
  defaultContext: number;
  maxContext: number;
  kvBytesPerToken: number;
  license: string;
  downloads: number;
  likes: number;
  summary: string;
  bestFor: string;
  lastSyncedAt: string;
}

export interface CloudGpuSpec {
  slug: string;
  name: string;
  vramGb: number;
  bandwidthGbs: number;
  runpodHourlyUsd: number;
  vastHourlyUsd: number;
}

export type QuantLevel = 'Q4_K_M' | 'Q5_K_M' | 'Q8_0' | 'FP16';

export const QUANT_BYTES_PER_PARAM: Record<QuantLevel, number> = {
  Q4_K_M: 0.58,
  Q5_K_M: 0.72,
  Q8_0: 1.07,
  FP16: 2.02,
};

export const ALL_GPUS: GpuSpec[] = gpusRaw as GpuSpec[];
export const ALL_MODELS: ModelSpec[] = modelsRaw as ModelSpec[];
export const ALL_CLOUD_GPUS: CloudGpuSpec[] = cloudRaw as CloudGpuSpec[];

export interface SimulationResult {
  weightsGb: number;
  kvCacheGb: number;
  overheadGb: number;
  totalVramGb: number;
  fitsFullyInVram: boolean;
  fitsWithRamOffload: boolean;
  verdict: 'blazing' | 'smooth' | 'tight' | 'oom';
  verdictLabel: string;
  speedValue: number;
  speedUnit: 'tok/s' | 'sec/img' | 'sec/clip';
  recommendedCommand: string;
  recommendedCloud: CloudGpuSpec;
  monthlyCloud2hDayUsd: number;
}

export function simulateRun(
  gpu: GpuSpec,
  model: ModelSpec,
  quant: QuantLevel = 'Q4_K_M',
  contextLen?: number,
  systemRamGb = 32
): SimulationResult {
  const bpp = QUANT_BYTES_PER_PARAM[quant];
  const weightsGb = Number((model.paramsB * bpp).toFixed(2));
  const ctx = Math.min(contextLen || model.defaultContext, model.maxContext);
  const isMedia = model.category === 'image' || model.category === 'video';
  const kvCacheGb = isMedia ? 0 : Number(((ctx * model.kvBytesPerToken) / 1e9).toFixed(2));
  const overheadGb = model.category === 'video' ? 2.4 : model.category === 'image' ? 1.8 : 0.85;
  const totalVramGb = Number((weightsGb + kvCacheGb + overheadGb).toFixed(2));

  const fitsFullyInVram = totalVramGb <= gpu.vramGb;
  const maxOffloadPool = gpu.unified ? gpu.vramGb : gpu.vramGb + systemRamGb * 0.65;
  const fitsWithRamOffload = !fitsFullyInVram && totalVramGb <= maxOffloadPool;

  let speedValue = 0;
  let speedUnit: SimulationResult['speedUnit'] = 'tok/s';

  if (model.category === 'image') {
    speedUnit = 'sec/img';
    const baseSteps = model.slug.includes('schnell') ? 4 : 25;
    const rawSec = ((model.paramsB * baseSteps) / Math.max(8, gpu.fp16Tflops)) * (quant === 'FP16' ? 1.35 : 0.85);
    speedValue = Number((fitsFullyInVram ? Math.max(1.8, rawSec) : Math.max(8, rawSec * 2.9)).toFixed(1));
  } else if (model.category === 'video') {
    speedUnit = 'sec/clip';
    const rawSec = ((model.paramsB * 48) / Math.max(12, gpu.fp16Tflops)) * (quant === 'FP16' ? 1.45 : 0.95);
    speedValue = Number((fitsFullyInVram ? Math.max(22, rawSec * 4) : Math.max(95, rawSec * 12)).toFixed(0));
  } else {
    speedUnit = 'tok/s';
    const activeWeightsGb = Math.max(0.5, model.activeParamsB * bpp);
    const efficiency = gpu.vendor === 'Apple' ? 0.76 : 0.72;
    const pureGpuTokS = (gpu.bandwidthGbs * efficiency) / activeWeightsGb;
    if (fitsFullyInVram) {
      speedValue = Number(Math.min(260, Math.max(2, pureGpuTokS)).toFixed(1));
    } else if (fitsWithRamOffload) {
      const gpuFraction = Math.max(0.1, (gpu.vramGb - overheadGb) / Math.max(1, weightsGb));
      const ddrBandwidth = 42; // Typical DDR4/DDR5 effective single-node offload bandwidth
      const hybridBw = gpu.bandwidthGbs * gpuFraction + ddrBandwidth * (1 - gpuFraction);
      const hybridTokS = ((hybridBw * 0.35) / activeWeightsGb) * (0.35 + gpuFraction * 0.65);
      speedValue = Number(Math.max(0.8, hybridTokS).toFixed(1));
    } else {
      speedValue = 0;
    }
  }

  let verdict: SimulationResult['verdict'] = 'oom';
  let verdictLabel = 'OOM — Use Cloud GPU';
  if (fitsFullyInVram) {
    if (isMedia) {
      verdict = speedValue <= (model.category === 'video' ? 120 : 12) ? 'blazing' : 'smooth';
      verdictLabel = verdict === 'blazing' ? 'Blazing Local Fit' : 'Runs Smoothly in VRAM';
    } else if (speedValue >= 40) {
      verdict = 'blazing';
      verdictLabel = 'Blazing Fast';
    } else if (speedValue >= 16) {
      verdict = 'smooth';
      verdictLabel = 'Runs Smoothly';
    } else {
      verdict = 'tight';
      verdictLabel = 'Usable (Bandwidth Bound)';
    }
  } else if (fitsWithRamOffload) {
    verdict = 'tight';
    verdictLabel = 'Partial RAM Offload';
  }

  let recommendedCommand = '';
  if (model.category === 'image') {
    const flag = gpu.vramGb <= 10 ? '--lowvram --fp8_e4m3fn-unet' : gpu.vramGb <= 16 ? '--medvram' : '--highvram';
    recommendedCommand = `python main.py ${flag} # Load ${model.name} (${quant})`;
  } else if (model.category === 'video') {
    const profile = gpu.vramGb <= 10 ? '4 --quantization int8' : gpu.vramGb <= 16 ? '3 --quantization int8' : '1';
    recommendedCommand = `python wgp.py --profile ${profile} # ${model.name}`;
  } else if (fitsFullyInVram) {
    recommendedCommand = `ollama run ${model.ollamaTag} # Fits in ${gpu.vramGb}GB VRAM (${totalVramGb}GB used)`;
  } else if (fitsWithRamOffload) {
    const estLayers = Math.max(4, Math.min(80, Math.floor((gpu.vramGb / totalVramGb) * 40)));
    recommendedCommand = `llama-cli -hf ${model.hfRepo} -ngl ${estLayers} -c ${ctx} # Offload ${estLayers} layers to GPU`;
  } else {
    recommendedCommand = `# Requires ~${totalVramGb}GB VRAM — deploy on Cloud GPU instead`;
  }

  const recommendedCloud =
    ALL_CLOUD_GPUS.find((c) => c.vramGb >= totalVramGb) || ALL_CLOUD_GPUS[ALL_CLOUD_GPUS.length - 1];
  const monthlyCloud2hDayUsd = Number((recommendedCloud.vastHourlyUsd * 2 * 30).toFixed(0));

  return {
    weightsGb,
    kvCacheGb,
    overheadGb,
    totalVramGb,
    fitsFullyInVram,
    fitsWithRamOffload,
    verdict,
    verdictLabel,
    speedValue,
    speedUnit,
    recommendedCommand,
    recommendedCloud,
    monthlyCloud2hDayUsd,
  };
}
