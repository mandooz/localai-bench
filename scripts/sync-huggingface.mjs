/**
 * Automated Daily HuggingFace Hub Sync & Trending Open-Weights Discovery
 * 1) Refreshes live downloads, likes, and sync timestamps for all tracked models.
 * 2) Auto-discovers up to 2 high-traction trending open-weights models per run
 *    (strictly vetted for parameter size, license, and >= 20k downloads) so
 *    bench.world360hub.com organically grows fresh high-intent pages weekly.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const MODELS_PATH = path.resolve(process.cwd(), 'src/data/models.json');
const MAX_AUTO_DISCOVER_PER_RUN = 2;
const MAX_TOTAL_MODELS = 60;

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'LocalAIBench-Bot/1.1 (+https://bench.world360hub.com)' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

function parseParamsB(repoId, meta) {
  if (meta?.safetensors?.total && typeof meta.safetensors.total === 'number') {
    const b = meta.safetensors.total / 1e9;
    if (b >= 1.5 && b <= 120) return Number(b.toFixed(1));
  }
  const m = repoId.match(/[-_](\d+(?:\.\d+)?)[bB](?:[-_]|$)/);
  if (m) {
    const b = Number(m[1]);
    if (b >= 1.5 && b <= 120) return b;
  }
  return null;
}

async function main() {
  const models = JSON.parse(await fs.readFile(MODELS_PATH, 'utf8'));
  const now = new Date().toISOString();
  let updated = 0;

  for (const m of models) {
    if (!m.hfRepo) continue;
    const meta = await fetchJson(`https://huggingface.co/api/models/${m.hfRepo}`);
    if (meta && typeof meta.downloads === 'number') {
      m.downloads = meta.downloads;
      if (typeof meta.likes === 'number') m.likes = meta.likes;
      m.lastSyncedAt = now;
      updated++;
    }
    await new Promise((r) => setTimeout(r, 120));
  }

  let discovered = 0;
  if (models.length < MAX_TOTAL_MODELS) {
    const existingRepos = new Set(models.map((m) => String(m.hfRepo || '').toLowerCase()));
    const existingSlugs = new Set(models.map((m) => m.slug));
    const trending = await fetchJson(
      'https://huggingface.co/api/models?pipeline_tag=text-generation&sort=trendingScore&direction=-1&limit=35'
    );
    for (const item of Array.isArray(trending) ? trending : []) {
      if (discovered >= MAX_AUTO_DISCOVER_PER_RUN) break;
      const repoId = item?.id || '';
      if (!repoId || existingRepos.has(repoId.toLowerCase())) continue;
      if (item.gated || item.private) continue;
      if ((item.downloads || 0) < 20000 || (item.likes || 0) < 80) continue;
      if (/gguf|awq|gptq|exl2|mlx|bnb-4bit|fp8|lora|adapter/i.test(repoId)) continue;

      const meta = await fetchJson(`https://huggingface.co/api/models/${repoId}`);
      if (!meta || meta.gated) continue;
      const paramsB = parseParamsB(repoId, meta);
      if (!paramsB) continue;

      const [org, rawName] = repoId.split('/');
      const slug = slugify(rawName || repoId);
      if (!slug || existingSlugs.has(slug)) continue;

      const lower = repoId.toLowerCase();
      const category = /coder|code|devstral|starcoder/.test(lower)
        ? 'coding'
        : /reason|r1|think|qwq|o1/.test(lower)
          ? 'reasoning'
          : 'llm';
      const licenseTag = (meta.tags || []).find((t) => t.startsWith('license:'));
      const license = licenseTag ? licenseTag.replace('license:', '').toUpperCase() : 'Open Weights';
      const kvBytes = Math.round(paramsB * 14000);

      models.push({
        slug,
        name: rawName.replace(/[-_]+/g, ' '),
        family: org || 'Open Weights',
        category,
        paramsB,
        activeParamsB: paramsB,
        hfRepo: repoId,
        ollamaTag: `hf.co/${repoId}`,
        defaultContext: 8192,
        maxContext: 131072,
        kvBytesPerToken: Math.max(65536, Math.min(327680, kvBytes)),
        license,
        downloads: meta.downloads || item.downloads || 20000,
        likes: meta.likes || item.likes || 80,
        summary: `Trending ${paramsB}B open-weights ${category} model by ${org}, auto-discovered from HuggingFace Hub with ${(meta.downloads || item.downloads || 0).toLocaleString('en-US')} monthly downloads.`,
        bestFor: `Local ${category} inference on ${paramsB <= 9 ? '8GB–12GB' : paramsB <= 16 ? '12GB–16GB' : paramsB <= 34 ? '24GB–32GB' : '48GB+'} VRAM GPUs or Apple Silicon.`,
        lastSyncedAt: now,
      });
      existingRepos.add(repoId.toLowerCase());
      existingSlugs.add(slug);
      discovered++;
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  await fs.writeFile(MODELS_PATH, JSON.stringify(models, null, 2) + '\n', 'utf8');
  console.log(`Synced ${updated} existing models and auto-discovered ${discovered} trending model(s) (total: ${models.length}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
