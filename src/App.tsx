import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CopernicOrb } from './components/CopernicOrb';
import { CallSessionState, HudNotification, HudWidgets, TelemetryData } from './components/HudWidgets';
import { TranscriptEntry } from './components/TranscriptDrawer';
import { QrPairingModal } from './components/QrPairingModal';
import { OnboardingWizard } from './components/OnboardingWizard';
import {
  ControlCenterModal,
  ControlCenterTab,
  CopernicExtensionsState,
} from './components/ControlCenterModal';
import {
  buildPersonalizedSystemPrompt,
  CopernicAgent,
  CopernicPreferences,
  DEFAULT_PREFERENCES,
  detectWakeWord,
  evaluateTelemetryAlerts,
  ImportedMemoryProfile,
  ImportedVoiceProfile,
  MULTI_API_PROVIDERS,
  normalizeTextForSpeech,
  OrbPaletteMode,
  OrbState,
  ProviderId,
  selectBestMaleVoice,
} from './utils/copernicEngine';
import { ClientDeviceTelemetry, collectClientDeviceTelemetry } from './utils/deviceTelemetry';
import { GoogleGenAI } from '@google/genai';

const PREFS_STORAGE_KEY = 'copernic_user_preferences';
const VOICE_PRESET_V2_FLAG = 'copernic_voice_preset_v2';
const LOCAL_BRIDGE_STORAGE_KEY = 'copernic_local_windows_bridge';

const INITIAL_EXTENSIONS: CopernicExtensionsState = {
  mcpServers: [],
  plugins: [],
  skills: [],
  services: [],
  automations: [],
};

function getApiCandidates(url: string): string[] {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return [url];
  }
  const clean = url.startsWith('/') ? url : `/${url}`;
  const candidates: string[] = [];

  if (typeof window !== 'undefined') {
    const loc = window.location;
    if (loc.protocol === 'file:') {
      candidates.push(`http://127.0.0.1:3000${clean}`);
      candidates.push(`http://localhost:3000${clean}`);
    } else if (loc.protocol === 'https:') {
      // Browsers block Mixed Content (fetching http://127.0.0.1 from https://)
      candidates.push(clean);
    } else if (loc.port === '5173') {
      // Dev port (e.g. 5173): try direct 3000 first, then relative (proxy), then localhost
      candidates.push(`http://127.0.0.1:3000${clean}`);
      candidates.push(clean);
      candidates.push(`http://localhost:3000${clean}`);
    } else {
      candidates.push(clean);
      candidates.push(`http://127.0.0.1:3000${clean}`);
    }
  } else {
    candidates.push(clean);
  }
  return candidates;
}

export async function safeFetchJson<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const candidates = getApiCandidates(url);
  let lastError: Error | null = null;

  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate, init);
      const contentType = res.headers.get('content-type') || '';
      const raw = await res.text();

      // If the endpoint served HTML (Vite SPA catch-all or standard 404 HTML page), try next candidate
      if (contentType.includes('text/html') || raw.trim().startsWith('<!doctype') || raw.trim().startsWith('<html') || raw.trim().startsWith('<')) {
        lastError = new Error(`Le serveur API a renvoyé du HTML au lieu de JSON (HTTP ${res.status}).`);
        continue;
      }

      let parsed: T;
      try {
        parsed = JSON.parse(raw) as T;
      } catch {
        lastError = new Error(raw || `HTTP ${res.status}`);
        continue;
      }

      return { ok: res.ok, status: res.status, data: parsed };
    } catch (err) {
      lastError = err as Error;
    }
  }

  throw lastError || new Error(`Le serveur API (port 3000) est inaccessible. Relancez start-copernic.bat.`);
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier audio.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [paletteMode, setPaletteMode] = useState<OrbPaletteMode>('spectral');
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [clientTelemetry, setClientTelemetry] = useState<ClientDeviceTelemetry | null>(null);
  const [localWindowsBridge, setLocalWindowsBridge] = useState<boolean>(() => {
    return localStorage.getItem(LOCAL_BRIDGE_STORAGE_KEY) === '1';
  });

  const [agents, setAgents] = useState<CopernicAgent[]>([]);
  const [lockedAgentId, setLockedAgentId] = useState<string | null>(null);
  const [activeSessionAgentName, setActiveSessionAgentName] = useState<string>('orchestrator-core');

  const [extensions, setExtensions] = useState<CopernicExtensionsState>(INITIAL_EXTENSIONS);
  const [memories, setMemories] = useState<ImportedMemoryProfile[]>([]);
  const [importedVoices, setImportedVoices] = useState<ImportedVoiceProfile[]>([]);

  const [preferences, setPreferences] = useState<CopernicPreferences>(() => {
    try {
      const saved = localStorage.getItem(PREFS_STORAGE_KEY);
      const parsed = saved ? { ...DEFAULT_PREFERENCES, ...JSON.parse(saved) } : { ...DEFAULT_PREFERENCES };
      if (!localStorage.getItem(VOICE_PRESET_V2_FLAG)) {
        const migrated: CopernicPreferences = {
          ...parsed,
          prebuiltVoice: 'Charon',
          voiceRate: 0.90,
          voicePitch: 0.85,
        };
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(migrated));
        localStorage.setItem(VOICE_PRESET_V2_FLAG, '1');
        return migrated;
      }
      return parsed;
    } catch {
      // ignore malformed storage
    }
    return DEFAULT_PREFERENCES;
  });

  const [activeProvider, setActiveProvider] = useState<ProviderId>('google');
  const [activeModel, setActiveModel] = useState<string>(MULTI_API_PROVIDERS.google.models[0]);

  const [micActive, setMicActive] = useState(false);
  const [mobileTransport, setMobileTransport] = useState<'wifi' | 'bluetooth' | 'disconnected'>('wifi');
  const [callState, setCallState] = useState<CallSessionState>('idle');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [notifications, setNotifications] = useState<HudNotification[]>([
    {
      id: 'init-1',
      time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      title: 'Cerveau Copernic prêt',
      detail: 'Orchestrateur multi-agents, MCP et télémétrie appareil réel initialisés.',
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
  const [controlTab, setControlTab] = useState<ControlCenterTab>('general');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const rafAudioRef = useRef<number>(0);
  const speechRecRef = useRef<{ stop?: () => void } | null>(null);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const micDesiredRef = useRef<boolean>(false);
  const isCopernicSpeakingRef = useRef<boolean>(false);
  const isBusyRef = useRef<boolean>(false);
  const [micStatusLabel, setMicStatusLabel] = useState<string>('');
  const activeTtsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAmpTimerRef = useRef<number>(0);
  const criticalStreakRef = useRef<number>(0);
  const lastCriticalSpokenAtRef = useRef<number>(0);

  useEffect(() => {
    isBusyRef.current = isBusy;
  }, [isBusy]);

  useEffect(() => {
    const electronApi = (
      window as unknown as {
        copernicElectron?: {
          getStartupEnabled?: () => Promise<boolean>;
          setStartupEnabled?: (v: boolean) => Promise<boolean>;
        };
      }
    ).copernicElectron;
    electronApi?.getStartupEnabled?.().then((val) => setStartupEnabled(Boolean(val))).catch(() => {});
  }, []);

  const updatePreferences = useCallback((patch: Partial<CopernicPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const displayedAgentName = useMemo(() => {
    if (lockedAgentId) {
      const locked = agents.find((a) => a.id === lockedAgentId);
      if (locked) return locked.name;
    }
    return activeSessionAgentName;
  }, [activeSessionAgentName, agents, lockedAgentId]);

  // Poll real client device hardware + host OS telemetry (or local Windows Python backend if bridged)
  useEffect(() => {
    const loadTelemetry = async () => {
      collectClientDeviceTelemetry().then(setClientTelemetry).catch(() => {});

      if (localWindowsBridge) {
        try {
          const localRes = await safeFetchJson<TelemetryData>('http://127.0.0.1:8765/api/telemetry');
          if (localRes.ok && localRes.data) {
            setTelemetry({ ...localRes.data, source: 'local-windows' });
            return;
          }
        } catch {
          // Fallback cleanly to server host telemetry
        }
      }

      safeFetchJson<TelemetryData>('/api/telemetry')
        .then((res) => {
          if (res.ok) setTelemetry({ ...res.data, source: 'server-host' });
        })
        .catch(() => {});
    };

    loadTelemetry();
    const id = window.setInterval(loadTelemetry, 2500);
    return () => window.clearInterval(id);
  }, [localWindowsBridge]);

  // Load disk /agents, /api/extensions, /api/memory, and /api/voices
  useEffect(() => {
    safeFetchJson<CopernicAgent[]>('/api/agents')
      .then((res) => {
        if (res.ok && Array.isArray(res.data)) {
          setAgents(res.data);
          if (res.data.length > 0) {
            const core = res.data.find((a) => a.id === 'orchestrator-core') || res.data[0];
            setActiveSessionAgentName(core.name);
          }
        }
      })
      .catch(() => {});

    safeFetchJson<CopernicExtensionsState>('/api/extensions')
      .then((res) => {
        if (res.ok && res.data) setExtensions(res.data);
      })
      .catch(() => {});

    safeFetchJson<{ memories?: ImportedMemoryProfile[] }>('/api/memory')
      .then((res) => {
        if (res.ok && Array.isArray(res.data.memories)) setMemories(res.data.memories);
      })
      .catch(() => {});

    safeFetchJson<{ voices?: ImportedVoiceProfile[] }>('/api/voices')
      .then((res) => {
        if (res.ok && Array.isArray(res.data.voices)) setImportedVoices(res.data.voices);
      })
      .catch(() => {});
  }, []);

  const pushNotification = useCallback((title: string, detail: string) => {
    const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    setNotifications((prev) => [{ id: `${Date.now()}`, time, title, detail }, ...prev].slice(0, 12));
  }, []);

  const stopActivePlayback = useCallback(() => {
    window.clearInterval(ttsAmpTimerRef.current);
    ttsAmpTimerRef.current = 0;
    if (activeTtsAudioRef.current) {
      activeTtsAudioRef.current.pause();
      activeTtsAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakWithBrowserFallback = useCallback(
    (
      text: string,
      targetLang: string,
      targetNextState: OrbState,
      pitchOverride?: number,
      rateOverride?: number,
      onDone?: () => void,
    ) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setOrbState(targetNextState);
        onDone?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const normalizedText = normalizeTextForSpeech(text, targetLang);
        const utter = new SpeechSynthesisUtterance(normalizedText || text);
        utter.lang = targetLang;
        utter.rate = rateOverride ?? preferences.voiceRate;
        utter.pitch = pitchOverride ?? preferences.voicePitch;
        const voices = window.speechSynthesis.getVoices();
        if (targetLang === preferences.language && preferences.voiceName) {
          const match = voices.find((v) => v.name === preferences.voiceName);
          if (match) utter.voice = match;
        } else {
          const maleMatch = selectBestMaleVoice(voices, targetLang);
          if (maleMatch) utter.voice = maleMatch;
        }
        let ampTimer = 0;
        let finished = false;
        utter.onstart = () => {
          setOrbState('speaking');
          let phase = 0;
          ampTimer = window.setInterval(() => {
            phase += 0.14;
            setAudioLevel(0.22 + 0.32 * (0.5 + 0.5 * Math.sin(phase)));
          }, 60);
        };
        const finish = () => {
          if (finished) return;
          finished = true;
          window.clearInterval(ampTimer);
          setAudioLevel(0);
          setOrbState(targetNextState);
          onDone?.();
        };
        utter.onend = finish;
        utter.onerror = finish;
        window.speechSynthesis.speak(utter);

        window.setTimeout(() => {
          if (ampTimer === 0 && !finished) finish();
        }, 650);
      } catch {
        setOrbState(targetNextState);
        onDone?.();
      }
    },
    [preferences.language, preferences.voiceName, preferences.voicePitch, preferences.voiceRate],
  );

  const speakResponse = useCallback(
    async (
      text: string,
      options?: {
        langOverride?: string;
        nextOrbState?: OrbState;
        onDone?: () => void;
      },
    ) => {
      stopActivePlayback();
      isCopernicSpeakingRef.current = true;
      const targetNextState =
        options?.nextOrbState ??
        (micDesiredRef.current ? 'listening' : callState === 'active' ? 'call' : 'idle');
      const targetLang = options?.langOverride || preferences.language;
      const activeImportedVoice = importedVoices.find((v) => v.id === preferences.importedVoiceId);
      const normalizedText = normalizeTextForSpeech(text, targetLang) || text;

      const finishSpeaking = () => {
        isCopernicSpeakingRef.current = false;
        options?.onDone?.();
      };

      // Synthesize with calm, unhurried male Gemini 3.8 Neural TTS by default (or imported voice profile)
      try {
        setOrbState('speaking');
        const res = await safeFetchJson<{
          ok?: boolean;
          audioBase64?: string;
          mimeType?: string;
          fallback?: boolean;
        }>('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: normalizedText,
            voiceId: activeImportedVoice?.id || undefined,
            prebuiltVoice: activeImportedVoice?.prebuiltMatch || preferences.prebuiltVoice || 'Charon',
            lang: targetLang,
          }),
        });
        if (res.ok && res.data.ok && res.data.audioBase64) {
          const audio = new Audio(
            `data:${res.data.mimeType || 'audio/wav'};base64,${res.data.audioBase64}`,
          );
          audio.playbackRate = Math.max(0.8, Math.min(1.15, (preferences.voiceRate / 0.90) * 0.96));
          activeTtsAudioRef.current = audio;
          let phase = 0;
          ttsAmpTimerRef.current = window.setInterval(() => {
            phase += 0.14;
            setAudioLevel(0.22 + 0.32 * (0.5 + 0.5 * Math.sin(phase)));
          }, 60);
          const cleanupAudio = () => {
            window.clearInterval(ttsAmpTimerRef.current);
            ttsAmpTimerRef.current = 0;
            activeTtsAudioRef.current = null;
            setAudioLevel(0);
            setOrbState(targetNextState);
            finishSpeaking();
          };
          audio.onended = cleanupAudio;
          audio.onerror = cleanupAudio;
          await audio.play();
          return;
        }
      } catch {
        // Fall back cleanly to tuned browser speech synthesis with phonetic lexicon
      }

      speakWithBrowserFallback(
        normalizedText,
        targetLang,
        targetNextState,
        activeImportedVoice?.suggestedPitch,
        activeImportedVoice?.suggestedRate,
        finishSpeaking,
      );
    },
    [
      callState,
      importedVoices,
      preferences.importedVoiceId,
      preferences.language,
      preferences.prebuiltVoice,
      preferences.voiceRate,
      speakWithBrowserFallback,
      stopActivePlayback,
    ],
  );

  const handleSendPrompt = useCallback(
    async (promptText: string) => {
      const ts = new Date().toLocaleTimeString(preferences.language, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setDrawerOpen(true);
      setIsBusy(true);
      setOrbState('thinking');
      setTranscript((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: promptText, timestamp: ts },
      ]);

      try {
        const clientApiKey = (localStorage.getItem('copernic_gemini_key') || '').trim();
        const { ok, data } = await safeFetchJson<{
          agent?: string;
          provider?: string;
          model?: string;
          text?: string;
          error?: string;
          cliLogs?: string[];
        }>('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: promptText,
            provider: activeProvider,
            model: activeModel,
            lockedAgentId,
            preferences,
            memories,
            skills: extensions.skills,
            mcps: extensions.mcpServers,
            clientApiKey: clientApiKey || undefined,
          }),
        });

        if (data.agent) {
          setActiveSessionAgentName(data.agent);
        }

        const replyText = data.text || data.error || 'Réponse vide.';
        setTranscript((prev) => [
          ...prev,
          {
            id: `c-${Date.now()}`,
            role: 'copernic',
            agent: data.agent,
            provider: data.provider && data.model ? `${data.provider} · ${data.model}` : undefined,
            text: replyText,
            cliLogs: data.cliLogs,
            timestamp: new Date().toLocaleTimeString(preferences.language, {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          },
        ]);
        if (ok && data.text) {
          speakResponse(replyText, {
            nextOrbState: micDesiredRef.current ? 'listening' : callState === 'active' ? 'call' : 'idle',
            onDone: () => {
              if (micDesiredRef.current) setMicStatusLabel('Parlez maintenant...');
            },
          });
        } else {
          setOrbState(micDesiredRef.current ? 'listening' : callState === 'active' ? 'call' : 'idle');
        }
      } catch {
        const clientKey = (localStorage.getItem('copernic_gemini_key') || '').trim();
        let fallbackHandled = false;

        if (clientKey) {
          try {
            const ai = new GoogleGenAI({ apiKey: clientKey });
            const sys = buildPersonalizedSystemPrompt(
              'Tu es Copernic, intelligence artificielle personnelle locale pour Windows.',
              preferences,
              memories,
              extensions.skills,
              extensions.mcpServers,
              [],
            );
            const geminiRes = await ai.models.generateContent({
              model: 'gemini-3.1-flash-lite',
              contents: promptText,
              config: { systemInstruction: sys },
            });
            const textReply = (geminiRes.text || '').trim();
            if (textReply) {
              fallbackHandled = true;
              setTranscript((prev) => [
                ...prev,
                {
                  id: `c-${Date.now()}`,
                  role: 'copernic',
                  agent: 'orchestrator-core',
                  provider: 'Google Gemini · client direct',
                  text: textReply,
                  timestamp: ts,
                },
              ]);
              speakResponse(textReply, {
                nextOrbState: micDesiredRef.current ? 'listening' : callState === 'active' ? 'call' : 'idle',
                onDone: () => {
                  if (micDesiredRef.current) setMicStatusLabel('Parlez maintenant...');
                },
              });
            }
          } catch {
            // direct client call didn't succeed
          }
        }

        if (!fallbackHandled) {
          const userTitle = preferences.userTitle || 'Patron';
          const friendlyGuidance = `${userTitle}, je suis bien en ligne et je reçois vos messages ! Pour me permettre de formuler des réponses intelligentes et exécuter vos ordres Windows, configurez votre clé Gemini dans les Paramètres (roue crantée ⚙️ > API & Modèles) ou collez-la dans le fichier .env.`;
          setTranscript((prev) => [
            ...prev,
            {
              id: `c-${Date.now()}`,
              role: 'copernic',
              agent: 'orchestrator-core',
              provider: 'Copernic Assistant',
              text: friendlyGuidance,
              timestamp: ts,
            },
          ]);
          speakResponse(friendlyGuidance, {
            nextOrbState: micDesiredRef.current ? 'listening' : callState === 'active' ? 'call' : 'idle',
          });
        }
        setOrbState(micDesiredRef.current ? 'listening' : callState === 'active' ? 'call' : 'idle');
      } finally {
        setIsBusy(false);
      }
    },
    [
      activeModel,
      activeProvider,
      callState,
      extensions.mcpServers,
      extensions.skills,
      lockedAgentId,
      memories,
      preferences,
      speakResponse,
    ],
  );

  const stopMicCapture = useCallback(() => {
    micDesiredRef.current = false;
    cancelAnimationFrame(rafAudioRef.current);
    try {
      if (activeRecorderRef.current && activeRecorderRef.current.state !== 'inactive') {
        activeRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    activeRecorderRef.current = null;
    try {
      speechRecRef.current?.stop?.();
    } catch {
      // ignore
    }
    speechRecRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setMicActive(false);
    setMicStatusLabel('');
    setAudioLevel(0);
    setOrbState(isCopernicSpeakingRef.current ? 'speaking' : callState === 'active' ? 'call' : 'idle');
  }, [callState]);

  const startBrowserSpeechFallback = useCallback(() => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec || !micDesiredRef.current) return;
    try {
      const rec = new SpeechRec() as {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (evt: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
        onerror: (evt: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      rec.lang = preferences.language;
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (evt) => {
        if (isCopernicSpeakingRef.current || isBusyRef.current) return;
        const last = evt.results[evt.results.length - 1];
        const text = last?.[0]?.transcript?.trim() || '';
        if (!text) return;
        if (!preferences.wakeWordEnabled || detectWakeWord(text, 'copernic')) {
          handleSendPrompt(text);
        }
      };
      rec.onerror = (evt) => {
        if (evt.error === 'network' || evt.error === 'not-allowed') {
          setMicStatusLabel('Clé GEMINI_API_KEY requise pour STT hors Chrome');
          pushNotification(
            'Transcription vocale limitée',
            'Configurez GEMINI_API_KEY (ou activez le backend Python Whisper) pour transcrire votre voix.',
          );
        }
      };
      rec.onend = () => {
        if (micDesiredRef.current && speechRecRef.current === rec) {
          window.setTimeout(() => {
            if (micDesiredRef.current) {
              try {
                rec.start();
              } catch {
                // ignore
              }
            }
          }, 300);
        }
      };
      speechRecRef.current = rec;
      rec.start();
    } catch {
      // ignore
    }
  }, [handleSendPrompt, preferences.language, preferences.wakeWordEnabled, pushNotification]);

  const startMicCapture = useCallback(async () => {
    const greeting = (preferences.wakeGreeting || 'Welcome Sir').trim();
    micDesiredRef.current = true;
    setMicActive(true);
    setDrawerOpen(true);
    setMicStatusLabel('Salutation...');
    pushNotification('Microphone activé', `Salutation initiale : "${greeting}" (${displayedAgentName})`);

    // Speak "Welcome Sir" in English first while pausing VAD capture so Copernic doesn't hear itself
    speakResponse(greeting, {
      langOverride: 'en-US',
      nextOrbState: 'listening',
      onDone: () => {
        if (micDesiredRef.current) setMicStatusLabel('Parlez maintenant...');
      },
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!micDesiredRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = stream;
      const ctx = new AudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const timeData = new Uint8Array(analyser.fftSize);

      const preferredMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(
        (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
      );

      let chunks: BlobPart[] = [];
      let speakingDetected = false;
      let speechStartAt = 0;
      let lastVoiceAt = 0;
      let segmentStartAt = performance.now();
      let discardCurrentSegment = false;
      let transcribing = false;
      let noiseFloor = 0.004;

      const transcribeBlob = async (blob: Blob) => {
        if (blob.size < 1200) return;
        transcribing = true;
        setMicStatusLabel('Transcription...');
        try {
          const base64Data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = String(reader.result || '');
              const idx = res.indexOf(',');
              resolve(idx >= 0 ? res.slice(idx + 1) : res);
            };
            reader.onerror = () => reject(new Error('Lecture audio impossible'));
            reader.readAsDataURL(blob);
          });

          let transcriptText = '';
          let needsFallback = false;

          if (localWindowsBridge) {
            try {
              const localRes = await safeFetchJson<{ ok?: boolean; text?: string }>('http://127.0.0.1:8765/api/stt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  base64Data,
                  mimeType: blob.type || 'audio/webm',
                  lang: preferences.language,
                }),
              });
              if (localRes.ok && localRes.data.ok && localRes.data.text) {
                transcriptText = localRes.data.text.trim();
              }
            } catch {
              // continue to main /api/stt
            }
          }

          if (!transcriptText) {
            const sttRes = await safeFetchJson<{ ok?: boolean; text?: string; fallback?: boolean; error?: string }>(
              '/api/stt',
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  base64Data,
                  mimeType: blob.type || 'audio/webm',
                  lang: preferences.language,
                }),
              },
            );
            if (sttRes.data.fallback) {
              needsFallback = true;
            } else if (sttRes.ok && sttRes.data.ok) {
              transcriptText = (sttRes.data.text || '').trim();
            }
          }

          if (needsFallback) {
            startBrowserSpeechFallback();
            return;
          }

          const cleanTranscript = /^(\d{1,2}:\d{2}(:\d{2})?|\[[^\]]*\]|\([^)]*\)|silence|\.+)$/i.test(transcriptText)
            ? ''
            : transcriptText;

          if (cleanTranscript) {
            if (!preferences.wakeWordEnabled || detectWakeWord(cleanTranscript, 'copernic')) {
              await handleSendPrompt(cleanTranscript);
            } else {
              pushNotification(
                'Mot-clé « Copernic » requis',
                `Entendu : "${cleanTranscript}" (désactivez le mot-clé dans Paramètres pour parler directement).`,
              );
            }
          }
        } catch (err) {
          pushNotification('Erreur transcription', (err as Error).message);
        } finally {
          transcribing = false;
          if (micDesiredRef.current && !isCopernicSpeakingRef.current && !isBusyRef.current) {
            setMicStatusLabel('Parlez maintenant...');
          }
        }
      };

      const startRecorderSegment = () => {
        if (!micDesiredRef.current || typeof MediaRecorder === 'undefined') return;
        try {
          const rec = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
          chunks = [];
          speakingDetected = false;
          speechStartAt = 0;
          lastVoiceAt = 0;
          segmentStartAt = performance.now();
          discardCurrentSegment = false;

          rec.ondataavailable = (ev) => {
            if (ev.data.size > 0) chunks.push(ev.data);
          };
          rec.onstop = () => {
            const shouldTranscribe = !discardCurrentSegment && speakingDetected && chunks.length > 0;
            const blob = shouldTranscribe ? new Blob(chunks, { type: rec.mimeType || 'audio/webm' }) : null;
            chunks = [];
            speakingDetected = false;
            if (blob) {
              transcribeBlob(blob).finally(() => {
                if (micDesiredRef.current && activeRecorderRef.current === null) {
                  startRecorderSegment();
                }
              });
            } else if (micDesiredRef.current && !isCopernicSpeakingRef.current && !isBusyRef.current) {
              startRecorderSegment();
            }
          };

          activeRecorderRef.current = rec;
          rec.start(250);
        } catch {
          startBrowserSpeechFallback();
        }
      };

      if (typeof MediaRecorder !== 'undefined') {
        startRecorderSegment();
      } else {
        startBrowserSpeechFallback();
      }

      const sample = () => {
        if (!micDesiredRef.current) return;
        analyser.getByteTimeDomainData(timeData);
        let sq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = (timeData[i] - 128) / 128;
          sq += v * v;
        }
        const rms = Math.sqrt(sq / timeData.length);
        const now = performance.now();

        if (isCopernicSpeakingRef.current || isBusyRef.current || transcribing) {
          if (
            activeRecorderRef.current &&
            activeRecorderRef.current.state === 'recording' &&
            !speakingDetected
          ) {
            discardCurrentSegment = true;
            try {
              activeRecorderRef.current.stop();
            } catch {
              // ignore
            }
            activeRecorderRef.current = null;
          }
        } else {
          if (
            typeof MediaRecorder !== 'undefined' &&
            (!activeRecorderRef.current || activeRecorderRef.current.state === 'inactive')
          ) {
            startRecorderSegment();
          }

          setAudioLevel(Math.min(1, rms * 5.2));
          const dynamicThreshold = Math.max(0.011, Math.min(0.032, noiseFloor * 2.5));
          if (!speakingDetected && rms < dynamicThreshold) {
            noiseFloor = noiseFloor * 0.97 + rms * 0.03;
          }
          if (rms > dynamicThreshold) {
            if (!speakingDetected) {
              speakingDetected = true;
              speechStartAt = now;
              setMicStatusLabel('Voix captée...');
            }
            lastVoiceAt = now;
          }

          if (!speakingDetected && now - segmentStartAt > 10000 && activeRecorderRef.current?.state === 'recording') {
            discardCurrentSegment = true;
            try {
              activeRecorderRef.current.stop();
            } catch {
              // ignore
            }
            activeRecorderRef.current = null;
          } else if (
            speakingDetected &&
            ((now - lastVoiceAt > 1000 && now - speechStartAt > 320) || now - speechStartAt > 15000) &&
            activeRecorderRef.current?.state === 'recording'
          ) {
            const recToStop = activeRecorderRef.current;
            activeRecorderRef.current = null;
            discardCurrentSegment = false;
            try {
              recToStop.stop();
            } catch {
              // ignore
            }
          }
        }

        rafAudioRef.current = requestAnimationFrame(sample);
      };
      sample();
    } catch (err) {
      micDesiredRef.current = false;
      setMicActive(false);
      setMicStatusLabel('');
      setOrbState(callState === 'active' ? 'call' : 'idle');
      const errName = (err as Error).name || '';
      const msg = errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
        ? 'Microphone non autorisé par le navigateur. Vous pouvez saisir vos messages directement dans la zone de texte.'
        : ((err as Error).message || 'Microphone inaccessible.');
      pushNotification('Microphone inaccessible', msg);
    }
  }, [
    callState,
    displayedAgentName,
    handleSendPrompt,
    localWindowsBridge,
    preferences.language,
    preferences.wakeGreeting,
    preferences.wakeWordEnabled,
    pushNotification,
    speakResponse,
    startBrowserSpeechFallback,
  ]);

  // Global Windows Electron shortcut Ctrl+Space -> toggle microphone
  useEffect(() => {
    const electronApi = (
      window as unknown as {
        copernicElectron?: {
          onToggleMic?: (cb: () => void) => () => void;
        };
      }
    ).copernicElectron;
    if (!electronApi?.onToggleMic) return;
    return electronApi.onToggleMic(() => {
      if (micDesiredRef.current) {
        stopMicCapture();
      } else {
        startMicCapture();
      }
    });
  }, [startMicCapture, stopMicCapture]);

  // Proactive watchdog: only speaks/alerts on genuinely critical sustained metrics (CPU >= 90%, RAM >= 92%, etc.)
  useEffect(() => {
    if (!telemetry && !clientTelemetry) return;
    const alerts = evaluateTelemetryAlerts(telemetry, clientTelemetry?.battery ?? null);
    if (alerts.length === 0) {
      criticalStreakRef.current = 0;
      return;
    }
    criticalStreakRef.current += 1;
    const now = Date.now();
    if (criticalStreakRef.current >= 2 && now - lastCriticalSpokenAtRef.current > 5 * 60 * 1000) {
      lastCriticalSpokenAtRef.current = now;
      const summary = alerts.join(', ');
      pushNotification('Alerte matérielle critique', summary);
      if (orbState === 'idle' && !isBusy) {
        speakResponse(`${preferences.userTitle}, attention : ${summary}.`);
      }
    }
  }, [clientTelemetry, isBusy, orbState, preferences.userTitle, pushNotification, speakResponse, telemetry]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafAudioRef.current);
      try {
        speechRecRef.current?.stop?.();
      } catch {
        // ignore
      }
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      stopActivePlayback();
    };
  }, [stopActivePlayback]);

  const handleSaveExtensions = async (next: CopernicExtensionsState) => {
    setExtensions(next);
    try {
      await safeFetchJson('/api/extensions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      pushNotification('Extensions enregistrées', 'Serveurs MCP, plugins, skills et services synchronisés.');
    } catch {
      // keep optimistic state
    }
  };

  const handleImportMemory = async (sourceName: string, content: string) => {
    const res = await safeFetchJson<{ memories?: ImportedMemoryProfile[] }>('/api/memory/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceName, content }),
    });
    if (res.ok && res.data.memories) {
      setMemories(res.data.memories);
      pushNotification('Mémoire IA importée', `Historique "${sourceName}" intégré au contexte de Copernic.`);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    const res = await safeFetchJson<{ memories?: ImportedMemoryProfile[] }>(`/api/memory/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok && res.data.memories) {
      setMemories(res.data.memories);
    }
  };

  const handleImportVoiceFile = async (file: File, customName?: string) => {
    const base64Data = await fileToBase64(file);
    const res = await safeFetchJson<{
      voice?: ImportedVoiceProfile;
      voices?: ImportedVoiceProfile[];
      error?: string;
    }>('/api/voices/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        name: customName || file.name.replace(/\.[^.]+$/, ''),
        mimeType: file.type || 'audio/wav',
        base64Data,
      }),
    });
    if (!res.ok || !res.data.voice) {
      throw new Error(res.data.error || 'Importation vocale impossible.');
    }
    if (Array.isArray(res.data.voices)) {
      setImportedVoices(res.data.voices);
    }
    const created = res.data.voice;
    updatePreferences({
      importedVoiceId: created.id,
      voicePitch: created.suggestedPitch,
      voiceRate: created.suggestedRate,
    });
    pushNotification('Voix importée et activée', `Copernic utilisera désormais "${created.name}".`);
  };

  const handleDeleteImportedVoice = async (id: string) => {
    const res = await safeFetchJson<{ voices?: ImportedVoiceProfile[] }>(`/api/voices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok && Array.isArray(res.data.voices)) {
      setImportedVoices(res.data.voices);
      if (preferences.importedVoiceId === id) {
        updatePreferences({ importedVoiceId: '' });
      }
    }
  };

  const initiatePcToPhoneCall = async () => {
    const channel = mobileTransport === 'disconnected' ? 'wifi' : mobileTransport;
    if (mobileTransport === 'disconnected') setMobileTransport('wifi');
    setCallState('ringing_outgoing');
    setOrbState('call');
    pushNotification(
      `Appel vers téléphone (${channel === 'bluetooth' ? 'Bluetooth' : 'Wi-Fi'})`,
      'Copernic fait sonner votre compagnon Android.',
    );
    try {
      await safeFetchJson('/api/call/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direction: 'pc_to_phone', transport: channel }),
      });
    } catch {
      // fallback UI state already active
    }
  };

  const simulateIncomingPhoneCall = () => {
    const channel = mobileTransport === 'disconnected' ? 'bluetooth' : mobileTransport;
    setCallState('ringing_incoming');
    setOrbState('call');
    pushNotification(
      `Appel entrant Android (${channel === 'bluetooth' ? 'Bluetooth' : 'Wi-Fi'})`,
      'Votre téléphone demande une liaison vocale directe avec Copernic.',
    );
  };

  const answerCall = () => {
    setCallState('active');
    setOrbState('call');
    pushNotification('Appel connecté', 'Liaison audio bidirectionnelle établie.');
  };

  const endCall = () => {
    setCallState('idle');
    setOrbState(micActive ? 'listening' : 'idle');
    pushNotification('Appel terminé', 'Retour en mode HUD.');
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white">
      {/* Centered 3D WebGL Particle Orb with mouse proximity physics */}
      <CopernicOrb orbState={orbState} audioLevel={audioLevel} paletteMode={paletteMode} />

      {/* Airy Zero-Overlap Peripheral HUD Widgets */}
      <HudWidgets
        telemetry={telemetry}
        clientTelemetry={clientTelemetry}
        orbState={orbState}
        userTitle={preferences.userTitle}
        language={preferences.language}
        activeProvider={activeProvider}
        activeModel={activeModel}
        activeAgentName={displayedAgentName}
        isAgentLocked={Boolean(lockedAgentId)}
        onChangeModel={(prov, mdl) => {
          setActiveProvider(prov);
          setActiveModel(mdl);
          pushNotification('Modèle actif', `${MULTI_API_PROVIDERS[prov].label} · ${mdl}`);
        }}
        micActive={micActive}
        micStatusLabel={micStatusLabel}
        onToggleMic={() => (micActive ? stopMicCapture() : startMicCapture())}
        mobileTransport={mobileTransport}
        callState={callState}
        onAnswerCall={answerCall}
        onEndCall={endCall}
        notifications={notifications}
        onOpenSettings={() => {
          setControlTab('general');
          setControlCenterOpen(true);
        }}
        transcript={transcript}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onSendPrompt={handleSendPrompt}
        isBusy={isBusy}
      />

      {/* QR Pairing Modal (accessible solely from Paramètres > Téléphone & QR) */}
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

      {/* Unified Paramètres Copernic Hub */}
      <ControlCenterModal
        isOpen={controlCenterOpen}
        activeTab={controlTab}
        onChangeTab={setControlTab}
        onClose={() => setControlCenterOpen(false)}
        preferences={preferences}
        onUpdatePreferences={updatePreferences}
        onTestVoice={() =>
          speakResponse(
            preferences.language.startsWith('en')
              ? `Hello ${preferences.userTitle}, Copernic voice synthesis is ready with your configured voice.`
              : `Bonjour ${preferences.userTitle}, Copernic répond maintenant avec la voix configurée.`,
          )
        }
        importedVoices={importedVoices}
        onImportVoiceFile={handleImportVoiceFile}
        onDeleteImportedVoice={handleDeleteImportedVoice}
        localWindowsBridge={localWindowsBridge}
        onToggleLocalWindowsBridge={(enabled) => {
          setLocalWindowsBridge(enabled);
          localStorage.setItem(LOCAL_BRIDGE_STORAGE_KEY, enabled ? '1' : '0');
          pushNotification(
            'Télémétrie appareil',
            enabled
              ? 'Pont Windows local (127.0.0.1:8765) activé.'
              : 'Lecture télémétrie appareil navigateur & hôte réactivée.',
          );
        }}
        paletteMode={paletteMode}
        onChangePalette={setPaletteMode}
        agents={agents}
        lockedAgentId={lockedAgentId}
        onLockAgent={setLockedAgentId}
        onAgentsUpdated={setAgents}
        extensions={extensions}
        onSaveExtensions={handleSaveExtensions}
        memories={memories}
        onImportMemory={handleImportMemory}
        onDeleteMemory={handleDeleteMemory}
        telemetry={telemetry}
        mobileTransport={mobileTransport}
        onChangeMobileTransport={(mode) => {
          setMobileTransport(mode);
          pushNotification('Liaison Mobile', `Protocole basculé sur ${mode.toUpperCase()}.`);
        }}
        callState={callState}
        onInitiatePcToPhoneCall={initiatePcToPhoneCall}
        onSimulateIncomingPhoneCall={simulateIncomingPhoneCall}
        onEndCall={endCall}
        onOrbStateChange={setOrbState}
        startupEnabled={startupEnabled}
        onToggleStartup={(enabled) => {
          setStartupEnabled(enabled);
          localStorage.setItem('copernic_windows_startup', enabled ? '1' : '0');
          const electronApi = (
            window as unknown as {
              copernicElectron?: { setStartupEnabled?: (v: boolean) => Promise<boolean> };
            }
          ).copernicElectron;
          electronApi?.setStartupEnabled?.(enabled).catch(() => {});
        }}
        onboardingCompleted={onboardingCompleted}
        onOpenOnboarding={() => setOnboardingOpen(true)}
        onOpenQrModal={() => setQrOpen(true)}
        onRunPrompt={handleSendPrompt}
      />
    </div>
  );
}
