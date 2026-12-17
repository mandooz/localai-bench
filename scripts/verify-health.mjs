import fs from 'node:fs/promises';
import path from 'node:path';

async function main() {
  const root = process.cwd();
  const gpus = JSON.parse(await fs.readFile(path.join(root, 'src/data/gpus.json'), 'utf8'));
  const models = JSON.parse(await fs.readFile(path.join(root, 'src/data/models.json'), 'utf8'));
  const clouds = JSON.parse(await fs.readFile(path.join(root, 'src/data/cloud-gpus.json'), 'utf8'));

  let errors = 0;
  const gpuSlugs = new Set();
  for (const g of gpus) {
    if (!g.slug || !g.name || g.vramGb <= 0 || g.bandwidthGbs <= 0) {
      console.error('Invalid GPU:', g.slug);
      errors++;
    }
    if (gpuSlugs.has(g.slug)) {
      console.error('Duplicate GPU slug:', g.slug);
      errors++;
    }
    gpuSlugs.add(g.slug);
  }

  const modelSlugs = new Set();
  for (const m of models) {
    if (!m.slug || !m.name || m.paramsB <= 0 || m.activeParamsB <= 0 || !m.hfRepo) {
      console.error('Invalid model:', m.slug);
      errors++;
    }
    if (modelSlugs.has(m.slug)) {
      console.error('Duplicate model slug:', m.slug);
      errors++;
    }
    modelSlugs.add(m.slug);
  }

  if (clouds.length < 3) {
    console.error('Too few cloud GPU tiers');
    errors++;
  }

  if (errors > 0) process.exit(1);
  console.log(`Health check passed: ${gpus.length} GPUs, ${models.length} models, ${clouds.length} cloud tiers.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
