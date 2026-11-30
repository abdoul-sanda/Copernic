import os
import queue
import threading
import time
from typing import Any, Callable, Dict, List, Optional

import numpy as np
import pyttsx3


class VoiceEngine:
    def __init__(self, on_amplitude: Optional[Callable[[float, str], None]] = None):
        self.on_amplitude = on_amplitude
        self.wake_word = os.getenv("COPERNIC_WAKE_WORD", "copernic").lower()
        self.rate = 175
        self.volume = 1.0
        self.voice_id: Optional[str] = None
        self._tts_queue: queue.Queue[str] = queue.Queue()
        self._listening = False
        self._stt_thread: Optional[threading.Thread] = None
        self._tts_thread = threading.Thread(target=self._tts_worker, daemon=True)
        self._tts_thread.start()

    def list_voices(self) -> List[Dict[str, str]]:
        try:
            engine = pyttsx3.init()
            voices = [{"id": v.id, "name": v.name} for v in engine.getProperty("voices")]
            engine.stop()
            return voices
        except Exception:
            return []

    def configure(self, voice_id: Optional[str] = None, rate: int = 175, volume: float = 1.0) -> None:
        self.voice_id = voice_id
        self.rate = max(90, min(300, int(rate)))
        self.volume = max(0.0, min(1.0, float(volume)))

    def speak(self, text: str) -> None:
        if text.strip():
            self._tts_queue.put(text)

    def _tts_worker(self) -> None:
        while True:
            text = self._tts_queue.get()
            try:
                engine = pyttsx3.init()
                engine.setProperty("rate", self.rate)
                engine.setProperty("volume", self.volume)
                if self.voice_id:
                    engine.setProperty("voice", self.voice_id)

                words = max(1, len(text.split()))
                est_duration = max(0.8, words * (60.0 / self.rate))
                stop_amp = threading.Event()

                def _emit_speaking_envelope():
                    t0 = time.time()
                    while not stop_amp.is_set():
                        elapsed = time.time() - t0
                        amp = 0.35 + 0.55 * abs(np.sin(elapsed * 12.0) * np.cos(elapsed * 5.3))
                        if self.on_amplitude:
                            self.on_amplitude(float(amp), "speaking")
                        time.sleep(0.05)

                amp_thread = threading.Thread(target=_emit_speaking_envelope, daemon=True)
                amp_thread.start()
                engine.say(text)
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
