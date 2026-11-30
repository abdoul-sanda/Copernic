import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import { BluetoothBridge, PairingConfig } from './src/services/BluetoothBridge';

type Tab = 'orb' | 'telemetry' | 'media' | 'files';

export default function App() {
  const [config, setConfig] = useState<PairingConfig | null>(null);
  const [scanningQr, setScanningQr] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [transport, setTransport] = useState<'wifi' | 'bluetooth'>('wifi');
  const [connected, setConnected] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [incomingPcCall, setIncomingPcCall] = useState(false);
  const [recordingScreen, setRecordingScreen] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('orb');
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('Copernic mobile pret. Scannez le QR code du PC pour appairer.');
  const [telemetry, setTelemetry] = useState<any>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [files, setFiles] = useState<any[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const btRef = useRef<BluetoothBridge | null>(null);

  useEffect(() => {
    btRef.current = new BluetoothBridge((msg) => {
      if (msg.type === 'telemetry') setTelemetry(msg.payload);
      if (msg.type === 'ack') setReply(`Bluetooth -> Agent ${msg.agent} execute.`);
      if (msg.type === 'call_ring') {
        setIncomingPcCall(true);
        setReply('Appel entrant de Copernic PC via Bluetooth RFCOMM.');
      }
    });
    return () => {
      wsRef.current?.close();
      btRef.current?.disconnect();
    };
  }, []);

  const connectWifi = (cfg: PairingConfig) => {
    wsRef.current?.close();
    const ws = new WebSocket(cfg.ws_url);
    ws.onopen = () => {
      setConnected(true);
      setTransport('wifi');
    };
    ws.onclose = async () => {
      setConnected(false);
      // Bascule automatique vers Bluetooth RFCOMM si le Wi-Fi coupe
      const btOk = await btRef.current?.connect(cfg.bt_mac);
      if (btOk) {
        setTransport('bluetooth');
        setConnected(true);
      }
    };
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === 'telemetry') setTelemetry(data.payload);
        if (data.type === 'call_ring') {
          setIncomingPcCall(true);
          setReply('Appel entrant de Copernic PC via Wi-Fi WebRTC.');
        }
      } catch {}
    };
    wsRef.current = ws;
  };

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    try {
      const parsed = JSON.parse(data) as PairingConfig;
      if (parsed.ip && parsed.token) {
        setConfig(parsed);
        setScanningQr(false);
        connectWifi(parsed);
        setReply(`Appaire a ${parsed.ip}:${parsed.port} (BT: ${parsed.bt_mac})`);
      }
    } catch {}
  };

  const sendCommand = async () => {
    if (!prompt.trim() || !config) return;
    if (transport === 'bluetooth') {
      await btRef.current?.sendCommand({ type: 'chat', prompt });
      setPrompt('');
      return;
    }
    const res = await fetch(`http://${config.ip}:${config.port}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, speak: true }),
    });
    const json = await res.json();
    setReply(`[${json.agent}] ${json.text}`);
    setPrompt('');
  };

  const toggleCall = () => {
    const next = !callActive;
    setCallActive(next);
    wsRef.current?.send(JSON.stringify({ type: 'call_state', active: next }));
    setReply(next ? 'Appel vocal bidirectionnel actif avec Copernic PC.' : 'Appel vocal termine.');
  };

  const fetchPreview = async (kind: 'webcam' | 'screenshot') => {
    if (!config) return;
    const res = await fetch(`http://${config.ip}:${config.port}/api/media/${kind}`);
    const json = await res.json();
    if (json.image_base64) {
      setPreviewImg(`data:image/jpeg;base64,${json.image_base64}`);
    }
  };

  const toggleScreenRecording = async () => {
    if (!config) return;
    const endpoint = recordingScreen ? 'stop' : 'start';
    await fetch(`http://${config.ip}:${config.port}/api/media/record/${endpoint}`, { method: 'POST' });
    setRecordingScreen(!recordingScreen);
  };

  const loadFiles = async () => {
    if (!config) return;
    const res = await fetch(`http://${config.ip}:${config.port}/api/os/files?path=.`);
    const json = await res.json();
    setFiles(json.entries || []);
  };

  if (scanningQr) {
    return (
      <SafeAreaView style={styles.container}>
        <CameraView
          style={{ flex: 1 }}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={handleBarCodeScanned}
        />
        <TouchableOpacity style={styles.btnOutline} onPress={() => setScanningQr(false)}>
          <Text style={styles.btnOutlineText}>Annuler le scan</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.title}>COPERNIC</Text>
        <Text style={styles.meta}>
          {connected ? (transport === 'wifi' ? 'WI-FI WEBRTC' : 'BLUETOOTH RFCOMM') : 'HORS LIGNE'}
        </Text>
      </View>

      <View style={styles.tabs}>
        {(['orb', 'telemetry', 'media', 'files'] as Tab[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tabBtn, activeTab === tab && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab(tab);
              if (tab === 'files') loadFiles();
            }}
          >
            <Text style={styles.tabText}>{tab.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {activeTab === 'orb' && (
          <View style={styles.center}>
            <Svg height="180" width="180" viewBox="0 0 180 180">
              {Array.from({ length: 120 }).map((_, idx) => {
                const phi = Math.acos(1 - (2 * (idx + 0.5)) / 120);
                const theta = Math.PI * (1 + Math.sqrt(5)) * idx;
                const r = callActive ? 68 : 60;
                const cx = 90 + r * Math.sin(phi) * Math.cos(theta);
                const cy = 90 + r * Math.cos(phi);
                return <Circle key={idx} cx={cx} cy={cy} r={callActive ? 1.8 : 1.3} fill={callActive ? '#38BDF8' : '#FFFFFF'} />;
              })}
            </Svg>
            <Text style={styles.reply}>{reply}</Text>
            {incomingPcCall && !callActive && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Appel entrant depuis Copernic PC</Text>
                <View style={styles.row}>
                  <TouchableOpacity
                    style={styles.btnPrimary}
                    onPress={() => {
                      setIncomingPcCall(false);
                      setCallActive(true);
                      wsRef.current?.send(JSON.stringify({ type: 'call_state', active: true }));
                      setReply('Appel PC accepté.');
                    }}
                  >
                    <Text style={styles.btnPrimaryText}>Répondre</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.btnOutline}
                    onPress={() => {
                      setIncomingPcCall(false);
                      wsRef.current?.send(JSON.stringify({ type: 'call_state', active: false }));
                      setReply('Appel PC refusé.');
                    }}
                  >
                    <Text style={styles.btnOutlineText}>Refuser</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            <View style={styles.row}>
              <TouchableOpacity style={styles.btnPrimary} onPress={toggleCall}>
                <Text style={styles.btnPrimaryText}>{callActive ? 'Raccrocher' : 'Appeler Copernic'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnOutline}
                onPress={async () => {
                  if (!permission?.granted) await requestPermission();
                  setScanningQr(true);
                }}
              >
                <Text style={styles.btnOutlineText}>Scanner QR</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                placeholder="Ordre vocal ou texte..."
                placeholderTextColor="#64748B"
                value={prompt}
                onChangeText={setPrompt}
              />
              <TouchableOpacity style={styles.sendBtn} onPress={sendCommand}>
                <Text style={styles.btnPrimaryText}>OK</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {activeTab === 'telemetry' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Télémétrie PC en direct</Text>
            <Text style={styles.mono}>CPU: {telemetry?.cpu?.percent ?? '--'}% ({telemetry?.cpu?.temp_c ?? '--'}°C)</Text>
            <Text style={styles.mono}>RAM: {telemetry?.ram?.used_gb ?? '--'} / {telemetry?.ram?.total_gb ?? '--'} GB</Text>
            <Text style={styles.mono}>GPU: {telemetry?.gpu?.name ?? '--'} ({telemetry?.gpu?.load_percent ?? '--'}%)</Text>
            <Text style={styles.mono}>RX: {telemetry?.network?.rx_kbps ?? '--'} kbps | TX: {telemetry?.network?.tx_kbps ?? '--'} kbps</Text>
          </View>
        )}

        {activeTab === 'media' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Caméra & Écran du PC</Text>
            <View style={styles.row}>
              <TouchableOpacity style={styles.btnOutline} onPress={() => fetchPreview('webcam')}>
                <Text style={styles.btnOutlineText}>Webcam PC</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnOutline} onPress={() => fetchPreview('screenshot')}>
                <Text style={styles.btnOutlineText}>Écran PC</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimary} onPress={toggleScreenRecording}>
                <Text style={styles.btnPrimaryText}>{recordingScreen ? 'Stop MP4' : 'Enregistrer'}</Text>
              </TouchableOpacity>
            </View>
            {previewImg && <Image source={{ uri: previewImg }} style={styles.preview} resizeMode="contain" />}
          </View>
        )}

        {activeTab === 'files' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Explorateur de fichiers PC</Text>
            {files.map((f, i) => (
              <Text key={i} style={styles.mono}>{f.is_dir ? '[DIR]' : '[FILE]'} {f.name}</Text>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: '#1E293B' },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', letterSpacing: 2 },
  meta: { color: '#94A3B8', fontSize: 11 },
  tabs: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, gap: 6 },
  tabBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 6, borderWidth: 1, borderColor: '#1E293B' },
  tabBtnActive: { backgroundColor: '#111827', borderColor: '#38BDF8' },
  tabText: { color: '#E2E8F0', fontSize: 11, fontWeight: '600' },
  body: { padding: 16 },
  center: { alignItems: 'center', gap: 16 },
  reply: { color: '#CBD5E1', textAlign: 'center', fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
  btnPrimary: { backgroundColor: '#FFFFFF', paddingHorizontal: 18, paddingVertical: 11, borderRadius: 8 },
  btnPrimaryText: { color: '#000000', fontWeight: '700', fontSize: 13 },
  btnOutline: { borderWidth: 1, borderColor: '#334155', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 8 },
  btnOutlineText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  inputRow: { flexDirection: 'row', width: '100%', gap: 8, marginTop: 8 },
  input: { flex: 1, borderWidth: 1, borderColor: '#1E293B', borderRadius: 8, color: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 10 },
  sendBtn: { backgroundColor: '#FFFFFF', paddingHorizontal: 16, justifyContent: 'center', borderRadius: 8 },
  card: { backgroundColor: '#090B0F', borderWidth: 1, borderColor: '#1E293B', borderRadius: 12, padding: 16, gap: 10 },
  cardTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  mono: { color: '#94A3B8', fontFamily: 'monospace', fontSize: 12 },
  preview: { width: '100%', height: 220, borderRadius: 8, marginTop: 10, backgroundColor: '#000' },
});
