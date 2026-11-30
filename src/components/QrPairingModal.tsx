import React, { useEffect, useState } from 'react';
import { Bluetooth, Copy, Check, ExternalLink, Smartphone, Wifi, X } from 'lucide-react';
import { safeFetchJson } from '../App';

interface PairingInfo {
  ip: string;
  port: number;
  ws_url: string;
  bt_mac: string;
  bt_channel: number;
  token: string;
  apk_url: string;
  qrDataUrl: string;
}

interface QrPairingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSimulateMobilePair: (mode: 'wifi' | 'bluetooth') => void;
}

export const QrPairingModal: React.FC<QrPairingModalProps> = ({
  isOpen,
  onClose,
  onSimulateMobilePair,
}) => {
  const [info, setInfo] = useState<PairingInfo | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    safeFetchJson<PairingInfo>('/api/pairing/info')
      .then((res) => {
        if (res.ok && res.data) setInfo(res.data);
      })
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const copyPayload = async () => {
    if (!info) return;
    await navigator.clipboard.writeText(JSON.stringify(info, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-4"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#07090e] p-6 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 id="qr-modal-title" className="font-display text-xl font-semibold">
              Connecter mon téléphone Android
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Scannez ce QR Code pour installer l&apos;APK compagnon et pré-configurer Wi-Fi WebRTC + Bluetooth RFCOMM.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre QR Code"
            className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 items-center">
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-black p-5">
            {info?.qrDataUrl ? (
              <img
                src={info.qrDataUrl}
                alt="QR Code d'appairage Android Copernic"
                className="h-56 w-56 rounded-lg"
              />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center text-xs text-slate-500">
                Génération du QR Code...
              </div>
            )}
            <span className="mt-3 font-mono text-[11px] text-slate-400">
              Jeton chiffré : {info ? `${info.token.slice(0, 12)}...` : '...'}
            </span>
          </div>

          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-white/10 bg-[#0b0f17] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-300 font-medium">
                  <Wifi className="h-4 w-4 text-sky-400" />
                  Canal Wi-Fi Haute Vitesse
                </span>
                <span className="font-mono text-slate-200">{info ? `${info.ip}:${info.port}` : '--'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-300 font-medium">
                  <Bluetooth className="h-4 w-4 text-violet-400" />
                  Bascule Bluetooth RFCOMM
                </span>
                <span className="font-mono text-slate-200">{info ? `${info.bt_mac} (Ch ${info.bt_channel})` : '--'}</span>
              </div>
            </div>

            <div className="space-y-2 text-slate-300">
              <p className="font-medium text-white">Procédure d&apos;appairage :</p>
              <ol className="list-decimal list-inside space-y-1 text-slate-400">
                <li>Ouvrez la caméra Android ou l&apos;app Copernic Companion.</li>
                <li>Téléchargez <span className="font-mono text-slate-200">copernic-companion.apk</span> depuis le serveur local.</li>
                <li>Les appels vocaux, webcam et captures d&apos;écran se synchronisent instantanément.</li>
              </ol>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <a
                href="/mobile-download"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Page APK locale</span>
              </a>
              <button
                type="button"
                onClick={copyPayload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-sky-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copié' : 'Copier JSON'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSimulateMobilePair('wifi');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-slate-200"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Simuler liaison Wi-Fi</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
