import React, { useEffect, useState } from 'react';

const BACKEND_WS = 'ws://127.0.0.1:8765/ws';
const BACKEND_HTTP = 'http://127.0.0.1:8765';

export default function DesktopHudBridgeApp() {
  const [connected, setConnected] = useState(false);
  const [startup, setStartup] = useState(false);
  const [telemetry, setTelemetry] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    const api = (window as unknown as { copernicElectron?: { getStartupEnabled: () => Promise<boolean> } }).copernicElectron;
    api?.getStartupEnabled().then(setStartup).catch(() => {});

    const ws = new WebSocket(BACKEND_WS);
    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'telemetry') setTelemetry(msg.payload);
      } catch {
        // ignore malformed frames
      }
    };
    return () => ws.close();
  }, []);

  const toggleStartup = async () => {
    const api = (window as unknown as { copernicElectron?: { setStartupEnabled: (v: boolean) => Promise<boolean> } }).copernicElectron;
    if (api) {
      const next = await api.setStartupEnabled(!startup);
      setStartup(next);
    }
    await fetch(`${BACKEND_HTTP}/api/system/startup?enabled=${!startup}`, { method: 'POST' }).catch(() => {});
  };

  return (
    <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-8 font-sans">
      <h1 className="text-2xl font-semibold tracking-tight">Copernic Desktop HUD (Electron Shell)</h1>
      <p className="text-sm text-zinc-400 mt-2">
        Backend Python WS: {connected ? 'Connecte (127.0.0.1:8765)' : 'En attente du backend...'}
      </p>
      <div className="mt-6 flex items-center gap-4">
        <button
          onClick={toggleStartup}
          className="px-4 py-2 rounded-md border border-white/20 bg-white/10 text-sm hover:bg-white/20"
        >
          Demarrage Windows: {startup ? 'Active' : 'Desactive'}
        </button>
      </div>
      {telemetry && (
        <pre className="mt-6 text-xs text-zinc-300 bg-zinc-950 border border-white/10 p-4 rounded-lg max-w-xl w-full overflow-auto">
          {JSON.stringify(telemetry, null, 2)}
        </pre>
      )}
    </main>
  );
}
