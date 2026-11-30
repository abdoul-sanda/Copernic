import { cleanGpuRendererName } from './copernicEngine';

export interface ClientDeviceTelemetry {
  deviceLabel: string;
  platform: string;
  cpuCores: number;
  deviceMemoryGb: number | null;
  gpuName: string | null;
  battery: { percent: number; plugged: boolean } | null;
  storage: { used_gb: number; total_gb: number; percent: number } | null;
  network: { downlinkMbps: number | null; effectiveType: string | null; rttMs: number | null; online: boolean };
  screenResolution: string;
}

let cachedGpuName: string | null | undefined;

function detectWebGlGpuName(): string | null {
  if (cachedGpuName !== undefined) return cachedGpuName;
  if (typeof document === 'undefined') {
    cachedGpuName = null;
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedGpuName = null;
      return null;
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const raw = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
      if (typeof raw === 'string' && raw.trim()) {
        cachedGpuName = cleanGpuRendererName(raw);
        return cachedGpuName;
      }
    }
    const fallbackRenderer = gl.getParameter(gl.RENDERER);
    cachedGpuName = typeof fallbackRenderer === 'string' ? cleanGpuRendererName(fallbackRenderer) : null;
    return cachedGpuName;
  } catch {
    cachedGpuName = null;
    return null;
  }
}

export async function collectClientDeviceTelemetry(): Promise<ClientDeviceTelemetry> {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    userAgentData?: { platform?: string; brands?: Array<{ brand: string }> };
    connection?: { downlink?: number; effectiveType?: string; rtt?: number };
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
  };

  const platform =
    nav.userAgentData?.platform ||
    nav.platform ||
    (/Windows/i.test(nav.userAgent)
      ? 'Windows'
      : /Mac/i.test(nav.userAgent)
        ? 'macOS'
        : /Android/i.test(nav.userAgent)
          ? 'Android'
          : 'Linux');

  let battery: { percent: number; plugged: boolean } | null = null;
  if (typeof nav.getBattery === 'function') {
    try {
      const b = await nav.getBattery();
      battery = {
        percent: Math.round(b.level * 100),
        plugged: Boolean(b.charging),
      };
    } catch {
      battery = null;
    }
  }

  let storage: { used_gb: number; total_gb: number; percent: number } | null = null;
  if (nav.storage && typeof nav.storage.estimate === 'function') {
    try {
      const est = await nav.storage.estimate();
      if (est.quota && est.quota > 0) {
        const usedGb = Math.round(((est.usage || 0) / 1024 ** 3) * 100) / 100;
        const totalGb = Math.round((est.quota / 1024 ** 3) * 10) / 10;
        const percent = Math.round(((est.usage || 0) / est.quota) * 1000) / 10;
        storage = { used_gb: usedGb, total_gb: totalGb, percent };
      }
    } catch {
      storage = null;
    }
  }

  const conn = nav.connection;
  const gpuName = detectWebGlGpuName();
  const cpuCores = nav.hardwareConcurrency || 1;
  const deviceMemoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;

  return {
    deviceLabel: `${platform} · ${cpuCores} cœurs`,
    platform,
    cpuCores,
    deviceMemoryGb,
    gpuName,
    battery,
    storage,
    network: {
      downlinkMbps: typeof conn?.downlink === 'number' ? conn.downlink : null,
      effectiveType: conn?.effectiveType || null,
      rttMs: typeof conn?.rtt === 'number' ? conn.rtt : null,
      online: nav.onLine,
    },
    screenResolution:
      typeof window !== 'undefined' ? `${window.screen.width}×${window.screen.height}` : '--',
  };
}
