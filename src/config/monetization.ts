/**
 * Centralized Google AdSense & High-RPM Hardware/Cloud GPU Affiliate Configuration.
 * Set enabled: true and add your publisher/referral IDs when your domain is live.
 */
export const MONETIZATION_CONFIG = {
  googleAdsense: {
    enabled: false,
    publisherId: '', // e.g. "ca-pub-XXXXXXXXXXXXXXXX"
  },
  cloudAffiliates: {
    runpod: {
      enabled: false,
      name: 'RunPod Cloud GPU',
      badge: 'On-Demand GPUs',
      tagline: 'Spin up RTX 4090 / A100 / H100 pods per-second when local VRAM runs out.',
      url: 'https://www.runpod.io/',
    },
    vastai: {
      enabled: false,
      name: 'Vast.ai GPU Marketplace',
      badge: 'Lowest $/hr',
      tagline: 'Rent bare-metal 24GB–80GB GPUs at spot market rates.',
      url: 'https://vast.ai/',
    },
    amazonHardware: {
      enabled: false,
      name: 'Upgrade Local GPU / RAM',
      badge: 'Hardware',
      tag: '', // e.g. "yourtag-20"
    },
  },
} as const;

export function buildAmazonSearchUrl(query: string): string {
  const base = `https://www.amazon.com/s?k=${encodeURIComponent(query)}`;
  if (MONETIZATION_CONFIG.cloudAffiliates.amazonHardware.enabled && MONETIZATION_CONFIG.cloudAffiliates.amazonHardware.tag) {
    return `${base}&tag=${encodeURIComponent(MONETIZATION_CONFIG.cloudAffiliates.amazonHardware.tag)}`;
  }
  return base;
}
