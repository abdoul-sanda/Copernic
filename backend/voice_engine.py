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

DATA_DIR = Path(__file__).resolve().parent / "data"
VOICES_DIR = DATA_DIR / "voices"
VOICES_INDEX = VOICES_DIR / "voices.json"
PHONETIC_LEXICON_FILE = DATA_DIR / "phonetic_lexicon.json"

FR_TECHNICAL_LEXICON = [
    (re.compile(r"\bopencode\b", re.IGNORECASE), "Opène Code"),
    (re.compile(r"\bopenai\b", re.IGNORECASE), "Opène A-I"),
    (re.compile(r"\bopenrouter\b", re.IGNORECASE), "Opène Routeur"),
    (re.compile(r"\bchatgpt\b", re.IGNORECASE), "Tchat G-P-T"),
    (re.compile(r"\bdeepseek\b", re.IGNORECASE), "Dipe-sik"),
    (re.compile(r"\banthropic\b", re.IGNORECASE), "Anthropique"),
    (re.compile(r"\bgemini\b", re.IGNORECASE), "Djé-mi-naï"),
    (re.compile(r"\bclaude\b", re.IGNORECASE), "Clôde"),
    (re.compile(r"\bcopilot\b", re.IGNORECASE), "Ko-paï-lote"),
    (re.compile(r"\bollama\b", re.IGNORECASE), "O-la-ma"),
    (re.compile(r"\bfaster-whisper\b", re.IGNORECASE), "Fasteur Ouis-peur"),
    (re.compile(r"\bwhisper\b", re.IGNORECASE), "Ouis-peur"),
    (re.compile(r"\bpytorch\b", re.IGNORECASE), "Paï-tortche"),
    (re.compile(r"\btensorflow\b", re.IGNORECASE), "Tène-seur-flô"),
    (re.compile(r"\bgithub\b", re.IGNORECASE), "Guite-heub"),
    (re.compile(r"\bgitlab\b", re.IGNORECASE), "Guite-lab"),
    (re.compile(r"\bgit\b", re.IGNORECASE), "Guite"),
    (re.compile(r"\bfastapi\b", re.IGNORECASE), "Fast A-P-I"),
    (re.compile(r"\btypescript\b", re.IGNORECASE), "Taïpe-scripte"),
    (re.compile(r"\bjavascript\b", re.IGNORECASE), "Java-scripte"),
    (re.compile(r"\bnode\.js\b", re.IGNORECASE), "Node Ji-èsse"),
    (re.compile(r"\bnext\.js\b", re.IGNORECASE), "Nèxte Ji-èsse"),
    (re.compile(r"\bthree\.js\b", re.IGNORECASE), "Sri Ji-èsse"),
    (re.compile(r"\breact\b", re.IGNORECASE), "Ri-acte"),
    (re.compile(r"\bpowershell\b", re.IGNORECASE), "Pawer-shell"),
    (re.compile(r"\belectron\b", re.IGNORECASE), "Électron"),
    (re.compile(r"\btailwind\b", re.IGNORECASE), "Téle-ouinde"),
    (re.compile(r"\bwindows\b", re.IGNORECASE), "Ouine-dôze"),
    (re.compile(r"\bandroid\b", re.IGNORECASE), "An-dro-ïde"),
    (re.compile(r"\bbluetooth\b", re.IGNORECASE), "Bloutouf"),
    (re.compile(r"\bwi-?fi\b", re.IGNORECASE), "Waï-faï"),
    (re.compile(r"\bwebrtc\b", re.IGNORECASE), "Web R-T-C"),
    (re.compile(r"\brfcomm\b", re.IGNORECASE), "R-F-Kom"),
    (re.compile(r"\bwebsockets?\b", re.IGNORECASE), "Ouèb-sokète"),
    (re.compile(r"\bwebgl\b", re.IGNORECASE), "Ouèb G-L"),
    (re.compile(r"\bdocker\b", re.IGNORECASE), "Dokeur"),
    (re.compile(r"\bkubernetes\b", re.IGNORECASE), "Koubèr-né-tèsse"),
    (re.compile(r"\bpostgresql\b", re.IGNORECASE), "Post-grèsse Q-L"),
    (re.compile(r"\bsqlite\b", re.IGNORECASE), "S-Q-Laïte"),
    (re.compile(r"\bmysql\b", re.IGNORECASE), "Maï S-Q-L"),
    (re.compile(r"\bmongodb\b", re.IGNORECASE), "Mongo D-B"),
    (re.compile(r"\boauth\b", re.IGNORECASE), "O-Auth"),
    (re.compile(r"\blocalhost\b", re.IGNORECASE), "lo-cal-hôste"),
    (re.compile(r"\bffmpeg\b", re.IGNORECASE), "èf-èf-èm-pègue"),
    (re.compile(r"\buvicorn\b", re.IGNORECASE), "you-vi-korne"),
    (re.compile(r"\bpydantic\b", re.IGNORECASE), "paï-dantike"),
    (re.compile(r"\bpyttsx3\b", re.IGNORECASE), "paï-té-té-èsse-trois"),
    (re.compile(r"\baiortc\b", re.IGNORECASE), "aï-o-èr-té-cé"),
    (re.compile(r"\bpsutil\b", re.IGNORECASE), "pé-èsse-utile"),
    (re.compile(r"\bqrcode\b", re.IGNORECASE), "ku-èr-kode"),
    (re.compile(r"\bvenv\b", re.IGNORECASE), "vé-ènve"),
    (re.compile(r"\bnpm\b", re.IGNORECASE), "ène-pé-ème"),
    (re.compile(r"\bnpx\b", re.IGNORECASE), "ène-pé-ixe"),
    (re.compile(r"\bpip\b", re.IGNORECASE), "pipe"),
    (re.compile(r"\bmcp\b", re.IGNORECASE), "M-C-P"),
    (re.compile(r"\bapi\b", re.IGNORECASE), "A-P-I"),
    (re.compile(r"\bcli\b", re.IGNORECASE), "C-L-I"),
    (re.compile(r"\bcpu\b", re.IGNORECASE), "C-P-U"),
    (re.compile(r"\bgpu\b", re.IGNORECASE), "G-P-U"),
    (re.compile(r"\bvram\b", re.IGNORECASE), "V-RAM"),
    (re.compile(r"\bnvme\b", re.IGNORECASE), "N-V-M-E"),
    (re.compile(r"\buac\b", re.IGNORECASE), "U-A-C"),
    (re.compile(r"\bllm\b", re.IGNORECASE), "L-L-M"),
    (re.compile(r"\btts\b", re.IGNORECASE), "T-T-S"),
    (re.compile(r"\bstt\b", re.IGNORECASE), "S-T-T"),
    (re.compile(r"\bvad\b", re.IGNORECASE), "V-A-D"),
    (re.compile(r"\bhud\b", re.IGNORECASE), "H-U-D"),
    (re.compile(r"\bsdk\b", re.IGNORECASE), "S-D-K"),
    (re.compile(r"\bapk\b", re.IGNORECASE), "A-P-K"),
    (re.compile(r"\bexe\b", re.IGNORECASE), "Èg-zé"),
    (re.compile(r"\burl\b", re.IGNORECASE), "U-R-L"),
    (re.compile(r"\bssh\b", re.IGNORECASE), "S-S-H"),
    (re.compile(r"\bssl\b", re.IGNORECASE), "S-S-L"),
    (re.compile(r"\bhttps\b", re.IGNORECASE), "H-T-T-P-S"),
    (re.compile(r"\bhttp\b", re.IGNORECASE), "H-T-T-P"),
    (re.compile(r"\bsql\b", re.IGNORECASE), "S-Q-L"),
    (re.compile(r"\bhtml\b", re.IGNORECASE), "H-T-M-L"),
    (re.compile(r"\bcss\b", re.IGNORECASE), "C-S-S"),
    (re.compile(r"\bjson\b", re.IGNORECASE), "Ji-zone"),
    (re.compile(r"\byaml\b", re.IGNORECASE), "Ya-meul"),
    (re.compile(r"\bbios\b", re.IGNORECASE), "Bi-osse"),
    (re.compile(r"\buefi\b", re.IGNORECASE), "U-E-F-I"),
    (re.compile(r"\bssd\b", re.IGNORECASE), "S-S-D"),
    (re.compile(r"\busb\b", re.IGNORECASE), "U-S-B"),
    (re.compile(r"\bfps\b", re.IGNORECASE), "F-P-S"),
    (re.compile(r"\bwmi\b", re.IGNORECASE), "W-M-I"),
    (re.compile(r"\.json\b", re.IGNORECASE), " point ji-zone"),
    (re.compile(r"\.ya?ml\b", re.IGNORECASE), " point ya-meul"),
    (re.compile(r"\.tsx\b", re.IGNORECASE), " point té-èsse-ixe"),
    (re.compile(r"\.ts\b", re.IGNORECASE), " point té-èsse"),
    (re.compile(r"\.js\b", re.IGNORECASE), " point ji-èsse"),
    (re.compile(r"\.py\b", re.IGNORECASE), " point paï"),
    (re.compile(r"\.ps1\b", re.IGNORECASE), " point pé-èsse-un"),
    (re.compile(r"\.bat\b", re.IGNORECASE), " point bate"),
    (re.compile(r"\.exe\b", re.IGNORECASE), " point èg-zé"),
    (re.compile(r"\.apk\b", re.IGNORECASE), " point a-pé-ka"),
    (re.compile(r"\.md\b", re.IGNORECASE), " point èm-dé"),
    (re.compile(r"\bstartup\b", re.IGNORECASE), "starte-eup"),
    (re.compile(r"\bsetup\b", re.IGNORECASE), "sète-eup"),
    (re.compile(r"\bbackup\b", re.IGNORECASE), "bak-eup"),
    (re.compile(r"\bfeedback\b", re.IGNORECASE), "fid-bak"),
    (re.compile(r"\bworkflow\b", re.IGNORECASE), "ouork-flô"),
    (re.compile(r"\bframeworks?\b", re.IGNORECASE), "fréme-ouork"),
    (re.compile(r"\bbackend\b", re.IGNORECASE), "bak-ènde"),
    (re.compile(r"\bfrontend\b", re.IGNORECASE), "fronte-ènde"),
    (re.compile(r"\bdashboard\b", re.IGNORECASE), "dache-borde"),
    (re.compile(r"\bfirewall\b", re.IGNORECASE), "faïeur-wôl"),
    (re.compile(r"\bstreaming\b", re.IGNORECASE), "strimingue"),
    (re.compile(r"\bstream\b", re.IGNORECASE), "strime"),
    (re.compile(r"\bcloud\b", re.IGNORECASE), "claoude"),
    (re.compile(r"\bdebug\b", re.IGNORECASE), "débeug"),
    (re.compile(r"\bbugs?\b", re.IGNORECASE), "beug"),
    (re.compile(r"\bprompts?\b", re.IGNORECASE), "prompte"),
    (re.compile(r"\btokens?\b", re.IGNORECASE), "tô-kène"),
    (re.compile(r"\bwebhooks?\b", re.IGNORECASE), "ouèb-houk"),
    (re.compile(r"\bplugins?\b", re.IGNORECASE), "pleug-ine"),
    (re.compile(r"\bskills?\b", re.IGNORECASE), "skil"),
    (re.compile(r"\bbuild\b", re.IGNORECASE), "bilde"),
    (re.compile(r"\bscreenshot\b", re.IGNORECASE), "skrine-chote"),
    (re.compile(r"\bwebcam\b", re.IGNORECASE), "ouèb-kame"),
    (re.compile(r"\bsmartphone\b", re.IGNORECASE), "smarte-fone"),
    (re.compile(r"\bhardware\b", re.IGNORECASE), "harde-ouèr"),
    (re.compile(r"\bsoftware\b", re.IGNORECASE), "softe-ouèr"),
    (re.compile(r"\bendpoint\b", re.IGNORECASE), "ènde-poïnte"),
    (re.compile(r"\btimeout\b", re.IGNORECASE), "taïme-aoute"),
    (re.compile(r"\boffline\b", re.IGNORECASE), "ofe-laïne"),
    (re.compile(r"\bonline\b", re.IGNORECASE), "one-laïne"),
    (re.compile(r"\bupdate\b", re.IGNORECASE), "eup-déte"),
    (re.compile(r"\bdownload\b", re.IGNORECASE), "daone-lôde"),
    (re.compile(r"\bupload\b", re.IGNORECASE), "eup-lôde"),
    (re.compile(r"\blogin\b", re.IGNORECASE), "log-ine"),
    (re.compile(r"\bdesign\b", re.IGNORECASE), "dizaïne"),
    (re.compile(r"\bbenchmark\b", re.IGNORECASE), "bèntche-mark"),
    (re.compile(r"\bdrivers?\b", re.IGNORECASE), "draï-veur"),
]

FR_NON_LITERAL_LEXICON = [
    (re.compile(r"\boignons?\b", re.IGNORECASE), "ognon"),
    (re.compile(r"\bmessieurs\b", re.IGNORECASE), "méssieu"),
    (re.compile(r"\bfemmes?\b", re.IGNORECASE), "fame"),
    (re.compile(r"\baoût\b", re.IGNORECASE), "oût"),
    (re.compile(r"\bpaons?\b", re.IGNORECASE), "pan"),
    (re.compile(r"\bfaons?\b", re.IGNORECASE), "fan"),
    (re.compile(r"\btaons?\b", re.IGNORECASE), "ton"),
    (re.compile(r"\bpoêles?\b", re.IGNORECASE), "pouale"),
    (re.compile(r"\basthme\b", re.IGNORECASE), "asme"),
    (re.compile(r"\bbaptêmes?\b", re.IGNORECASE), "batême"),
    (re.compile(r"\bbaptiser\b", re.IGNORECASE), "batiser"),
    (re.compile(r"\bsculptures?\b", re.IGNORECASE), "sculture"),
    (re.compile(r"\bsculpteurs?\b", re.IGNORECASE), "sculteur"),
    (re.compile(r"\bautomne\b", re.IGNORECASE), "autone"),
    (re.compile(r"\bcondamner\b", re.IGNORECASE), "condaner"),
    (re.compile(r"\bsolennelle?s?\b", re.IGNORECASE), "solanel"),
    (re.compile(r"\bsecondaires?\b", re.IGNORECASE), "segondaire"),
    (re.compile(r"\bsecondes?\b", re.IGNORECASE), "segonde"),
    (re.compile(r"\bseconds?\b", re.IGNORECASE), "segond"),
    (re.compile(r"\btabac\b", re.IGNORECASE), "taba"),
    (re.compile(r"\bestomac\b", re.IGNORECASE), "estoma"),
    (re.compile(r"\bporcs?\b", re.IGNORECASE), "por"),
    (re.compile(r"\bclefs?\b", re.IGNORECASE), "clé"),
    (re.compile(r"\bboeufs\b", re.IGNORECASE), "beu"),
    (re.compile(r"\boeufs\b", re.IGNORECASE), "eu"),
    (re.compile(r"\bchaos\b", re.IGNORECASE), "kao"),
    (re.compile(r"\bchaotiques?\b", re.IGNORECASE), "kaotique"),
    (re.compile(r"\borchestres?\b", re.IGNORECASE), "orkestre"),
    (re.compile(r"\béchos?\b", re.IGNORECASE), "éko"),
    (re.compile(r"\bchorales?\b", re.IGNORECASE), "korale"),
    (re.compile(r"\bchoeurs?\b", re.IGNORECASE), "keur"),
    (re.compile(r"\bchronologies?\b", re.IGNORECASE), "kronologie"),
    (re.compile(r"\bchroniques?\b", re.IGNORECASE), "kronique"),
    (re.compile(r"\bpsychologies?\b", re.IGNORECASE), "psikologie"),
    (re.compile(r"\byachts?\b", re.IGNORECASE), "yote"),
    (re.compile(r"\bfuel\b", re.IGNORECASE), "fioul"),
    (re.compile(r"\bweek-?ends?\b", re.IGNORECASE), "ouik-ènde"),
    (re.compile(r"\bparkings?\b", re.IGNORECASE), "par-kingue"),
    (re.compile(r"\btee-?shirts?\b", re.IGNORECASE), "ti-cheurte"),
    (re.compile(r"\bmanagers?\b", re.IGNORECASE), "manadjeur"),
    (re.compile(r"\bleaders?\b", re.IGNORECASE), "lideur"),
    (re.compile(r"\bmeetings?\b", re.IGNORECASE), "mitingue"),
    (re.compile(r"\bchallenges?\b", re.IGNORECASE), "tchalendj"),
    (re.compile(r"\bplannings?\b", re.IGNORECASE), "planingue"),
    (re.compile(r"\bmarketing\b", re.IGNORECASE), "markétingue"),
    (re.compile(r"\bnewsletters?\b", re.IGNORECASE), "niouz-léteur"),
    (re.compile(r"\bpodcasts?\b", re.IGNORECASE), "pode-kaste"),
    (re.compile(r"\bbusiness\b", re.IGNORECASE), "bizness"),
    (re.compile(r"\b(?:e-?mail|emails?)\b", re.IGNORECASE), "i-méle"),
    (re.compile(r"\betc\.", re.IGNORECASE), "ète cétéra"),
    (re.compile(r"°C\b"), " degrés Celsius"),
    (re.compile(r"(\d+)\s*%"), r"\1 pour cent"),
]


try:
    from num2words import num2words as _num2words
except Exception:
    _num2words = None


def _verbalize_numbers_fr(text: str) -> str:
    if _num2words is None:
        return text

    def _replace_num(match: re.Match[str]) -> str:
        raw = match.group(0)
        try:
            val = float(raw.replace(",", ".")) if ("," in raw or "." in raw) else int(raw)
            return _num2words(val, lang="fr")
        except Exception:
            return raw

    return re.sub(r"\b\d+(?:[.,]\d+)?\b", _replace_num, text)


def _load_dynamic_phonetic_entries() -> List[Dict[str, Any]]:
    if not PHONETIC_LEXICON_FILE.exists():
        return []
    try:
        parsed = json.loads(PHONETIC_LEXICON_FILE.read_text(encoding="utf-8"))
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


def normalize_text_for_speech_fr(raw_text: str, use_english_phonetics: bool = False) -> str:
    clean = re.sub(r"```[\s\S]*?```", " bloc de code ", raw_text)
    clean = re.sub(r"`([^`]+)`", r"\1", clean)
    clean = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", clean)
    clean = re.sub(r"https?://[^\s]+", "lien", clean)
    clean = clean.replace("→", " vers ").replace("↔", " et ")
    clean = re.sub(r"[*_~#>|]+", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    clean = re.sub(r"\b([01]?\d|2[0-3])[:h]([0-5]\d)\b", lambda m: f"{m.group(1)} heures {'' if m.group(2) == '00' else m.group(2)}", clean)
    clean = re.sub(r"\bv(\d+)\.(\d+)(?:\.(\d+))?\b", lambda m: f"version {m.group(1)} point {m.group(2)}" + (f" point {m.group(3)}" if m.group(3) else ""), clean, flags=re.IGNORECASE)

    dynamic_entries = _load_dynamic_phonetic_entries()
    if dynamic_entries:
        # Apply custom entries first, then curated entries from JSON database
        ordered = [e for e in dynamic_entries if e.get("enabled", True) and e.get("category") == "custom"] + [
            e for e in dynamic_entries if e.get("enabled", True) and e.get("category") != "custom"
        ]
        for entry in ordered:
            pat = entry.get("pattern")
            repl = entry.get("phoneticEn") if use_english_phonetics else entry.get("phoneticFr")
            if pat and repl:
                try:
                    clean = re.sub(pat, str(repl), clean, flags=re.IGNORECASE)
                except Exception:
                    pass
    else:
        for pattern, repl in FR_TECHNICAL_LEXICON:
            clean = pattern.sub(repl, clean)
        for pattern, repl in FR_NON_LITERAL_LEXICON:
            clean = pattern.sub(repl, clean)

    clean = _verbalize_numbers_fr(clean)
    return re.sub(r"\s+", " ", clean).strip()


class VoiceEngine:
    def __init__(self, on_amplitude: Optional[Callable[[float, str], None]] = None):
        self.on_amplitude = on_amplitude
        self.wake_word = os.getenv("COPERNIC_WAKE_WORD", "copernic").lower()
        self.rate = 148
        self.volume = 1.0
        self.voice_id: Optional[str] = None
        self.english_accent: bool = True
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

    def configure(self, voice_id: Optional[str] = None, rate: int = 148, volume: float = 1.0, english_accent: bool = True) -> None:
        self.voice_id = voice_id
        self.rate = max(90, min(240, int(rate)))
        self.volume = max(0.0, min(1.0, float(volume)))
        self.english_accent = english_accent

    def speak(self, text: str) -> None:
        if text.strip():
            self._tts_queue.put(text)

    def _pick_calm_male_voice(self, engine: Any) -> Optional[str]:
        try:
            voices = engine.getProperty("voices") or []
            en_voices = [
                v
                for v in voices
                if any(tok in (getattr(v, "id", "") + " " + getattr(v, "name", "")).lower() for tok in ("en-gb", "en_gb", "en-us", "en_us", "english", "george", "daniel", "david", "ryan"))
            ]
            fr_voices = [
                v
                for v in voices
                if "fr" in (getattr(v, "id", "") + " " + getattr(v, "name", "")).lower()
                or "french" in getattr(v, "name", "").lower()
            ]
            pool = (en_voices or fr_voices or voices) if self.english_accent else (fr_voices or voices)
            male_hints = ("george", "daniel", "ryan", "paul", "thomas", "henri", "david", "claude", "male")
            female_hints = ("hortense", "julie", "amelie", "denise", "zira", "hazel", "susan", "female")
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

    def transcribe_audio_bytes(self, raw_bytes: bytes, lang: str = "fr", model_size: str = "base") -> str:
        import tempfile
        from faster_whisper import WhisperModel

        lang_code = lang.split("-")[0].lower() if lang else "fr"
        with tempfile.NamedTemporaryFile(suffix=".webm", delete=True) as tmp:
            tmp.write(raw_bytes)
            tmp.flush()
            whisper = WhisperModel(model_size, device="cpu", compute_type="int8")
            segments, _ = whisper.transcribe(tmp.name, language=lang_code, vad_filter=True)
            return " ".join(s.text.strip() for s in segments).strip()
