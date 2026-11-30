import json
import os
import queue
import re
import threading
import time
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import numpy as np
import pyttsx3

VOICES_DIR = Path(__file__).resolve().parent / "data" / "voices"
VOICES_INDEX = VOICES_DIR / "voices.json"

FR_PRONUNCIATION_RULES = [
    (re.compile(r"\bopencode\b", re.IGNORECASE), "Opène Code"),
    (re.compile(r"\bopenai\b", re.IGNORECASE), "Opène A-I"),
    (re.compile(r"\bopenrouter\b", re.IGNORECASE), "Opène Routeur"),
    (re.compile(r"\bchatgpt\b", re.IGNORECASE), "Tchat G-P-T"),
    (re.compile(r"\bdeepseek\b", re.IGNORECASE), "Dipe-sik"),
    (re.compile(r"\bgithub\b", re.IGNORECASE), "Guite-heub"),
    (re.compile(r"\bbluetooth\b", re.IGNORECASE), "Bloutouf"),
    (re.compile(r"\bwi-?fi\b", re.IGNORECASE), "Waï-faï"),
    (re.compile(r"\bwebrtc\b", re.IGNORECASE), "Web R-T-C"),
    (re.compile(r"\bfastapi\b", re.IGNORECASE), "Fast A-P-I"),
    (re.compile(r"\btypescript\b", re.IGNORECASE), "Taïpe-script"),
    (re.compile(r"\bpowershell\b", re.IGNORECASE), "Pawer-shell"),
    (re.compile(r"\bmcp\b", re.IGNORECASE), "M-C-P"),
    (re.compile(r"\bapi\b", re.IGNORECASE), "A-P-I"),
    (re.compile(r"\bcli\b", re.IGNORECASE), "C-L-I"),
    (re.compile(r"\bcpu\b", re.IGNORECASE), "C-P-U"),
    (re.compile(r"\bgpu\b", re.IGNORECASE), "G-P-U"),
    (re.compile(r"\bvram\b", re.IGNORECASE), "V-RAM"),
    (re.compile(r"\buac\b", re.IGNORECASE), "U-A-C"),
    (re.compile(r"\bllm\b", re.IGNORECASE), "L-L-M"),
    (re.compile(r"\btts\b", re.IGNORECASE), "T-T-S"),
    (re.compile(r"\bhud\b", re.IGNORECASE), "H-U-D"),
    (re.compile(r"\bjson\b", re.IGNORECASE), "Ji-zone"),
    (re.compile(r"\byaml\b", re.IGNORECASE), "Ya-meul"),
]


def normalize_text_for_speech_fr(raw_text: str) -> str:
    clean = re.sub(r"```[\s\S]*?```", " bloc de code ", raw_text)
    clean = re.sub(r"`([^`]+)`", r"\1", clean)
    clean = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", clean)
    clean = re.sub(r"[*_~#>]+", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    for pattern, repl in FR_PRONUNCIATION_RULES:
        clean = pattern.sub(repl, clean)
    return clean


class VoiceEngine:
    def __init__(self, on_amplitude: Optional[Callable[[float, str], None]] = None):
        self.on_amplitude = on_amplitude
        self.wake_word = os.getenv("COPERNIC_WAKE_WORD", "copernic").lower()
        self.rate = 148
        self.volume = 1.0
        self.voice_id: Optional[str] = None
        self.imported_voice_path: Optional[str] = None
        VOICES_DIR.mkdir(parents=True, exist_ok=True)
        self._tts_queue: queue.Queue[str] = queue.Queue()
        self._listening = False
        self._stt_thread: Optional[threading.Thread] = None
        self._tts_thread = threading.Thread(target=self._tts_worker, daemon=True)
        self._tts_thread.start()

    def list_imported_voices(self) -> List[Dict[str, Any]]:
        if not VOICES_INDEX.exists():
            return []
        try:
            return json.loads(VOICES_INDEX.read_text(encoding="utf-8"))
        except Exception:
            return []

    def import_voice(self, filename: str, raw_bytes: bytes, display_name: Optional[str] = None) -> Dict[str, Any]:
        safe_name = Path(filename).name
        dest = VOICES_DIR / safe_name
        dest.write_bytes(raw_bytes)
        voices = [v for v in self.list_imported_voices() if v.get("filename") != safe_name]
        entry = {
            "id": f"voice-{int(time.time())}",
            "name": display_name or Path(safe_name).stem,
            "filename": safe_name,
            "path": str(dest),
            "importedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        voices.insert(0, entry)
        VOICES_INDEX.write_text(json.dumps(voices, indent=2, ensure_ascii=False), encoding="utf-8")
        return entry

    def delete_imported_voice(self, voice_id: str) -> bool:
        voices = self.list_imported_voices()
        kept = []
        removed = False
        for v in voices:
            if v.get("id") == voice_id:
                removed = True
                p = Path(v.get("path", ""))
                if p.exists():
                    p.unlink()
            else:
                kept.append(v)
        if removed:
            VOICES_INDEX.write_text(json.dumps(kept, indent=2, ensure_ascii=False), encoding="utf-8")
        return removed

    def list_voices(self) -> List[Dict[str, str]]:
        try:
            engine = pyttsx3.init()
            voices = [{"id": v.id, "name": v.name} for v in engine.getProperty("voices")]
            engine.stop()
            return voices
        except Exception:
            return []

    def configure(self, voice_id: Optional[str] = None, rate: int = 148, volume: float = 1.0) -> None:
        self.voice_id = voice_id
        self.rate = max(90, min(240, int(rate)))
        self.volume = max(0.0, min(1.0, float(volume)))

    def speak(self, text: str) -> None:
        if text.strip():
            self._tts_queue.put(text)

    def _pick_calm_male_voice(self, engine: Any) -> Optional[str]:
        try:
            voices = engine.getProperty("voices") or []
            fr_voices = [v for v in voices if "fr" in (getattr(v, "id", "") + " " + getattr(v, "name", "")).lower() or "french" in getattr(v, "name", "").lower()]
            pool = fr_voices or voices
            male_hints = ("paul", "thomas", "henri", "daniel", "david", "claude", "male")
            female_hints = ("hortense", "julie", "amelie", "denise", "zira", "female")
            for v in pool:
                name_l = getattr(v, "name", "").lower()
                if any(h in name_l for h in male_hints) and not any(f in name_l for f in female_hints):
                    return v.id
            for v in pool:
                name_l = getattr(v, "name", "").lower()
                if not any(f in name_l for f in female_hints):
                    return v.id
            return pool[0].id if pool else None
        except Exception:
            return None

    def _tts_worker(self) -> None:
        while True:
            text = self._tts_queue.get()
            try:
                engine = pyttsx3.init()
                engine.setProperty("rate", self.rate)
                engine.setProperty("volume", self.volume)
                chosen_voice = self.voice_id or self._pick_calm_male_voice(engine)
                if chosen_voice:
                    engine.setProperty("voice", chosen_voice)

                spoken_text = normalize_text_for_speech_fr(text)
                stop_amp = threading.Event()

                def _emit_speaking_envelope():
                    t0 = time.time()
                    while not stop_amp.is_set():
                        elapsed = time.time() - t0
                        amp = 0.22 + 0.32 * (0.5 + 0.5 * np.sin(elapsed * 4.2))
                        if self.on_amplitude:
                            self.on_amplitude(float(amp), "speaking")
                        time.sleep(0.06)

                amp_thread = threading.Thread(target=_emit_speaking_envelope, daemon=True)
                amp_thread.start()
                engine.say(spoken_text)
                engine.runAndWait()
                stop_amp.set()
                amp_thread.join(timeout=0.3)
                if self.on_amplitude:
                    self.on_amplitude(0.0, "idle")
            except Exception:
                if self.on_amplitude:
                    self.on_amplitude(0.0, "idle")
            finally:
                self._tts_queue.task_done()

    def start_listening(self, on_transcript: Callable[[str, bool], None], model_size: str = "base") -> Dict[str, Any]:
        if self._listening:
            return {"listening": True}
        self._listening = True

        def _worker():
            try:
                import sounddevice as sd
                import webrtcvad
                from faster_whisper import WhisperModel

                whisper = WhisperModel(model_size, device="cpu", compute_type="int8")
                vad = webrtcvad.Vad(2)
                sample_rate = 16000
                frame_ms = 30
                frame_samples = int(sample_rate * frame_ms / 1000)
                speech_buffer: List[np.ndarray] = []
                silence_frames = 0

                def _audio_cb(indata, frames, time_info, status):
                    nonlocal speech_buffer, silence_frames
                    if not self._listening:
                        return
                    pcm16 = (indata[:, 0] * 32767).astype(np.int16)
                    rms = float(np.sqrt(np.mean(indata[:, 0] ** 2)))
                    if self.on_amplitude:
                        self.on_amplitude(min(1.0, rms * 6.0), "listening")
                    is_speech = vad.is_speech(pcm16.tobytes(), sample_rate)
                    if is_speech:
                        speech_buffer.append(indata[:, 0].copy())
                        silence_frames = 0
                    elif speech_buffer:
                        silence_frames += 1
                        speech_buffer.append(indata[:, 0].copy())
                        if silence_frames > 20:
                            audio = np.concatenate(speech_buffer)
                            speech_buffer = []
                            silence_frames = 0
                            segments, _ = whisper.transcribe(audio, language="fr", vad_filter=True)
                            text = " ".join(s.text.strip() for s in segments).strip()
                            if text:
                                wake_hit = self.wake_word in text.lower()
                                on_transcript(text, wake_hit)

                with sd.InputStream(samplerate=sample_rate, channels=1, blocksize=frame_samples, callback=_audio_cb):
                    while self._listening:
                        time.sleep(0.1)
            except Exception:
                self._listening = False

        self._stt_thread = threading.Thread(target=_worker, daemon=True)
        self._stt_thread.start()
        return {"listening": True, "wake_word": self.wake_word}

    def stop_listening(self) -> Dict[str, Any]:
        self._listening = False
        if self.on_amplitude:
            self.on_amplitude(0.0, "idle")
        return {"listening": False}
