import asyncio
import fractions
import time
from typing import Dict, Set

import av
import cv2
import mss
import numpy as np
from aiortc import MediaStreamTrack, RTCPeerConnection, RTCSessionDescription


class WebcamVideoTrack(MediaStreamTrack):
    kind = "video"

    def __init__(self, camera_index: int = 0):
        super().__init__()
        self.cap = cv2.VideoCapture(camera_index)
        self._start = time.time()
        self._pts = 0

    async def recv(self) -> av.VideoFrame:
        await asyncio.sleep(1 / 24)
        self._pts += 1
        ok, frame = self.cap.read()
        if not ok:
            frame = np.zeros((480, 640, 3), dtype=np.uint8)
        video_frame = av.VideoFrame.from_ndarray(frame, format="bgr24")
        video_frame.pts = self._pts
        video_frame.time_base = fractions.Fraction(1, 24)
        return video_frame

    def stop(self) -> None:
        super().stop()
        if self.cap and self.cap.isOpened():
            self.cap.release()


class ScreenVideoTrack(MediaStreamTrack):
    kind = "video"

    def __init__(self):
        super().__init__()
        self.sct = mss.mss()
        self._pts = 0

    async def recv(self) -> av.VideoFrame:
        await asyncio.sleep(1 / 15)
        self._pts += 1
        shot = self.sct.grab(self.sct.monitors[1])
        img = np.array(shot)[:, :, :3]
        img = cv2.resize(img, (1280, 720))
        video_frame = av.VideoFrame.from_ndarray(img, format="bgr24")
        video_frame.pts = self._pts
        video_frame.time_base = fractions.Fraction(1, 15)
        return video_frame


class WebRTCManager:
    def __init__(self):
        self.pcs: Set[RTCPeerConnection] = set()

    async def handle_offer(self, sdp: str, offer_type: str, stream_mode: str = "webcam") -> Dict[str, str]:
        pc = RTCPeerConnection()
        self.pcs.add(pc)

        @pc.on("connectionstatechange")
        async def on_state_change():
            if pc.connectionState in ("failed", "closed"):
                await pc.close()
                self.pcs.discard(pc)

        if stream_mode == "screen":
            pc.addTrack(ScreenVideoTrack())
        else:
            pc.addTrack(WebcamVideoTrack())

        @pc.on("track")
        def on_incoming_track(track):
            # Incoming mobile microphone audio track routed during "Appeler Copernic"
            pass

        offer = RTCSessionDescription(sdp=sdp, type=offer_type)
        await pc.setRemoteDescription(offer)
        answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        return {"sdp": pc.localDescription.sdp, "type": pc.localDescription.type}

    async def close_all(self) -> None:
        await asyncio.gather(*(pc.close() for pc in list(self.pcs)), return_exceptions=True)
        self.pcs.clear()
