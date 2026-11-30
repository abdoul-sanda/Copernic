import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CopernicOrb } from './components/CopernicOrb';
import { HudNotification, HudWidgets, TelemetryData } from './components/HudWidgets';
import { TranscriptDrawer, TranscriptEntry } from './components/TranscriptDrawer';
import { QrPairingModal } from './components/QrPairingModal';
import { OnboardingWizard } from './components/OnboardingWizard';
import { ControlCenterModal, ControlCenterTab } from './components/ControlCenterModal';
import {
  CopernicAgent,
  detectWakeWord,
  MULTI_API_PROVIDERS,
  OrbPaletteMode,
  OrbState,
  ProviderId,
} from './utils/copernicEngine';

export default function App() {
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [paletteMode, setPaletteMode] = useState<OrbPaletteMode>('spectral');
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [agents, setAgents] = useState<CopernicAgent[]>([]);
  const [lockedAgentId, setLockedAgentId] = useState<string | null>(null);

  const [activeProvider, setActiveProvider] = useState<ProviderId>('google');
  const [activeModel, setActiveModel] = useState<string>(MULTI_API_PROVIDERS.google.models[0]);

  const [micActive, setMicActive] = useState(false);
  const [continuousListening, setContinuousListening] = useState(false);
  const [mobileTransport, setMobileTransport] = useState<'wifi' | 'bluetooth' | 'disconnected'>('wifi');
  const [callActive, setCallActive] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [notifications, setNotifications] = useState<HudNotification[]>([
    {
      id: 'init-1',
      time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      title: 'Cerveau Copernic prêt',
      detail: 'Orchestrateur multi-agents et télémétrie matérielle initialisés.',
    },
  ]);

  const [qrOpen, setQrOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return false;
    return params.get('onboarding') === '1';
  });
  const [onboardingCompleted, setOnboardingCompleted] = useState(() => {
    return localStorage.getItem('copernic_onboarding_done') === '1';
  });
  const [startupEnabled, setStartupEnabled] = useState(() => {
    return localStorage.getItem('copernic_windows_startup') === '1';
  });

  const [controlCenterOpen, setControlCenterOpen] = useState(false);
  const [controlTab, setControlTab] = useState<ControlCenterTab>('providers');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const rafAudioRef = useRef<number>(0);

  // Poll live host telemetry
  useEffect(() => {
    const loadTelemetry = () => {
      fetch('/api/telemetry')
        .then((r) => r.json())
        .then(setTelemetry)
        .catch(() => {});
    };
    loadTelemetry();
    const id = window.setInterval(loadTelemetry, 2500);
    return () => window.clearInterval(id);
  }, []);

  // Load disk /agents
  useEffect(() => {
    fetch('/api/agents')
      .then((r) => r.json())
      .then((list) => {
        if (Array.isArray(list)) setAgents(list);
      })
      .catch(() => {});
  }, []);

  const pushNotification = useCallback((title: string, detail: string) => {
    const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    setNotifications((prev) => [{ id: `${Date.now()}`, time, title, detail }, ...prev].slice(0, 12));
  }, []);

  const speakResponse = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setOrbState('idle');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'fr-FR';
      utter.rate = 1.05;
      let ampTimer = 0;

      utter.onstart = () => {
        setOrbState('speaking');
        let phase = 0;
        ampTimer = window.setInterval(() => {
          phase += 0.35;
          setAudioLevel(0.3 + 0.55 * Math.abs(Math.sin(phase) * Math.cos(phase * 0.43)));
        }, 55);
      };
      utter.onend = () => {
        window.clearInterval(ampTimer);
        setAudioLevel(0);
        setOrbState(callActive ? 'call' : 'idle');
      };
      utter.onerror = () => {
        window.clearInterval(ampTimer);
        setAudioLevel(0);
        setOrbState(callActive ? 'call' : 'idle');
      };
      window.speechSynthesis.speak(utter);
    } catch {
      setOrbState('idle');
    }
  }, [callActive]);

  const handleSendPrompt = useCallback(async (promptText: string) => {
    const ts = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setDrawerOpen(true);
    setIsBusy(true);
    setOrbState('thinking');
    setTranscript((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: promptText, timestamp: ts },
    ]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          provider: activeProvider,
          model: activeModel,
          lockedAgentId,
        }),
      });
      const data = await res.json();
      const replyText = data.text || data.error || 'Réponse vide.';
      setTranscript((prev) => [
        ...prev,
        {
          id: `c-${Date.now()}`,
          role: 'copernic',
          agent: data.agent,
          provider: `${data.provider} · ${data.model}`,
          text: replyText,
          cliLogs: data.cliLogs,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        },
      ]);
      speakResponse(replyText);
    } catch (err) {
      setTranscript((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'system',
          text: `Erreur de communication: ${(err as Error).message}`,
          timestamp: ts,
        },
      ]);
      setOrbState('idle');
    } finally {
      setIsBusy(false);
    }
  }, [activeModel, activeProvider, lockedAgentId, speakResponse]);

  const stopMicCapture = useCallback(() => {
    cancelAnimationFrame(rafAudioRef.current);
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setMicActive(false);
    setAudioLevel(0);
    setOrbState(callActive ? 'call' : 'idle');
  }, [callActive]);

  const startMicCapture = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const bins = new Uint8Array(analyser.frequencyBinCount);

      setMicActive(true);
      setOrbState('listening');

      const sample = () => {
        analyser.getByteFrequencyData(bins);
        let sum = 0;
        for (let i = 0; i < bins.length; i++) sum += bins[i];
        const avg = sum / bins.length / 255;
        setAudioLevel(Math.min(1, avg * 2.6));
        rafAudioRef.current = requestAnimationFrame(sample);
      };
      sample();

      // Web Speech API STT when supported
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

      if (SpeechRec) {
        const rec = new SpeechRec() as {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: (evt: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
          start: () => void;
        };
        rec.lang = 'fr-FR';
        rec.continuous = continuousListening;
        rec.interimResults = false;
        rec.onresult = (evt) => {
          const last = evt.results[evt.results.length - 1];
          const text = last?.[0]?.transcript?.trim() || '';
          if (!text) return;
          if (!continuousListening || detectWakeWord(text, 'copernic')) {
            handleSendPrompt(text);
          }
        };
        rec.start();
      }
    } catch {
      // Graceful fallback simulation when no hardware microphone is available
      setMicActive(true);
      setOrbState('listening');
      setAudioLevel(0.42);
      pushNotification('Microphone', 'Mode simulation vocale activé (aucun périphérique audio détecté).');
    }
  }, [continuousListening, handleSendPrompt, pushNotification]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafAudioRef.current);
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleCall = () => {
    const next = !callActive;
    setCallActive(next);
    setOrbState(next ? 'call' : 'idle');
    pushNotification(
      next ? 'Appel Android démarré' : 'Appel Android terminé',
      next ? 'Flux vocal temps réel actif entre smartphone et PC.' : 'Retour en mode veille HUD.',
    );
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white">
      {/* Centered 3D WebGL Particle Orb */}
      <CopernicOrb orbState={orbState} audioLevel={audioLevel} paletteMode={paletteMode} />

      {/* Peripheral Monochrome HUD Widgets */}
      <HudWidgets
        telemetry={telemetry}
        orbState={orbState}
        paletteMode={paletteMode}
        onTogglePalette={() => setPaletteMode((m) => (m === 'spectral' ? 'monochrome' : 'spectral'))}
        activeProvider={activeProvider}
        activeModel={activeModel}
        onChangeModel={(prov, mdl) => {
          setActiveProvider(prov);
          setActiveModel(mdl);
          pushNotification('Modèle actif', `${MULTI_API_PROVIDERS[prov].label} · ${mdl}`);
        }}
        micActive={micActive}
        continuousListening={continuousListening}
        onToggleMic={() => (micActive ? stopMicCapture() : startMicCapture())}
        onToggleContinuous={() => setContinuousListening((v) => !v)}
        mobileTransport={mobileTransport}
        notifications={notifications}
        onOpenQrModal={() => setQrOpen(true)}
        onOpenControlCenter={(tab = 'providers') => {
          setControlTab(tab);
          setControlCenterOpen(true);
        }}
        onOpenOnboarding={() => setOnboardingOpen(true)}
        onboardingCompleted={onboardingCompleted}
      />

      {/* Collapsible Transcript & Logs Drawer */}
      <TranscriptDrawer
        entries={transcript}
        isOpen={drawerOpen}
        onToggleOpen={() => setDrawerOpen((v) => !v)}
        onSendPrompt={handleSendPrompt}
        isBusy={isBusy}
      />

      {/* QR Pairing Modal */}
      <QrPairingModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        onSimulateMobilePair={(mode) => {
          setMobileTransport(mode);
          pushNotification('Smartphone Android appairé', `Connexion ${mode.toUpperCase()} établie.`);
        }}
      />

      {/* 5-Step Windows Permissions Onboarding Wizard */}
      <OnboardingWizard
        isOpen={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        startupEnabled={startupEnabled}
        onToggleStartup={(enabled) => {
          setStartupEnabled(enabled);
          localStorage.setItem('copernic_windows_startup', enabled ? '1' : '0');
          pushNotification('Démarrage Windows', enabled ? 'Lancement automatique activé.' : 'Lancement automatique désactivé.');
        }}
        onComplete={() => {
          setOnboardingCompleted(true);
          localStorage.setItem('copernic_onboarding_done', '1');
          pushNotification('Permissions système', 'Assistant d’initialisation Windows complété.');
        }}
      />

      {/* Multi-API, Agents, Android Companion, Design System/UML & Monorepo Explorer */}
      <ControlCenterModal
        isOpen={controlCenterOpen}
        activeTab={controlTab}
        onChangeTab={setControlTab}
        onClose={() => setControlCenterOpen(false)}
        agents={agents}
        lockedAgentId={lockedAgentId}
        onLockAgent={setLockedAgentId}
        onAgentsUpdated={setAgents}
        telemetry={telemetry}
        mobileTransport={mobileTransport}
        onChangeMobileTransport={(mode) => {
          setMobileTransport(mode);
          pushNotification('Liaison Mobile', `Protocole basculé sur ${mode.toUpperCase()}.`);
        }}
        callActive={callActive}
        onToggleCall={toggleCall}
        onOrbStateChange={setOrbState}
        startupEnabled={startupEnabled}
        onToggleStartup={(enabled) => {
          setStartupEnabled(enabled);
          localStorage.setItem('copernic_windows_startup', enabled ? '1' : '0');
        }}
        onRunPrompt={handleSendPrompt}
      />
    </div>
  );
}
