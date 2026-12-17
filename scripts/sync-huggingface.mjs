/**
 * Automated Daily HuggingFace Hub Metadata Sync
 * Uses official public HuggingFace REST API (no API key required) to keep
 * downloads, likes, and sync timestamps fresh for all tracked open-weights models.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const MODELS_PATH = path.resolve(process.cwd(), 'src/data/models.json');

async function fetchHfMeta(repo) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`https://huggingface.co/api/models/${repo}`, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'LocalAIBench-Bot/1.0' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const models = JSON.parse(await fs.readFile(MODELS_PATH, 'utf8'));
  const now = new Date().toISOString();
  let updated = 0;

  for (const m of models) {
    if (!m.hfRepo) continue;
    const meta = await fetchHfMeta(m.hfRepo);
    if (meta && typeof meta.downloads === 'number') {
      m.downloads = meta.downloads;
      if (typeof meta.likes === 'number') m.likes = meta.likes;
      m.lastSyncedAt = now;
      updated++;
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  await fs.writeFile(MODELS_PATH, JSON.stringify(models, null, 2) + '\n', 'utf8');
  console.log(`Synced ${updated}/${models.length} models from HuggingFace Hub API.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
