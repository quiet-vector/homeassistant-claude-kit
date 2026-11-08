import { useEffect, useRef, useState } from "react";
import { useHass } from "@hakit/core";
import type { Connection } from "home-assistant-js-websocket";
import { RETRY_DELAY, MAX_RETRIES, safePlay } from "../components/go2rtc-constants";

interface UseGo2RtcStreamOptions {
  /** Camera entity ID — HA signs the WebRTC path and resolves the stream from this. */
  cameraEntity: string;
  onPlaying?: () => void;
}

/**
 * Manages the go2rtc WebRTC stream connection lifecycle.
 *
 * go2rtc runs as HA Core's own bundled `go2rtc` integration (not exposed on
 * any external port — confirmed via `config_entries` on this instance) — so
 * every client, desktop included, goes through HA's own authenticated
 * `/api/webrtc/ws` signaling on port 8123 (the AlexxIT VideoRTC approach:
 * trickle ICE, webrtc/offer + webrtc/answer message types). There is no
 * separate MSE/direct-port-1984 path here; that requires a standalone go2rtc
 * instance, which this installation doesn't run.
 */
export function useGo2RtcStream({ cameraEntity, onPlaying }: UseGo2RtcStreamOptions) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const connection = useHass((s) => s.connection) as Connection | null;
  const [status, setStatus] = useState<"connecting" | "playing" | "error">(
    "connecting",
  );

  useEffect(() => {
    if (!videoRef.current) {
      setStatus("error");
      return;
    }
    const video = videoRef.current;

    let disposed = false;
    let retryCount = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ws: WebSocket | null = null;
    let pc: RTCPeerConnection | null = null;

    async function connect() {
      if (disposed) return;
      setStatus("connecting");

      if (!connection || !cameraEntity) {
        setStatus("error");
        return;
      }
      try {
        const data = await connection.sendMessagePromise<{ path: string }>({
          type: "auth/sign_path",
          path: "/api/webrtc/ws",
        });
        if (disposed) return;

        const haUrl = window.location.origin;
        const wsUrl = `${haUrl.replace(/^http/, "ws")}${data.path}&entity=${cameraEntity}`;
        ws = new WebSocket(wsUrl);
        ws.binaryType = "arraybuffer";
        connectWebRtc(ws, video);
      } catch (e) {
        console.error("go2rtc: failed to sign WebSocket path", e);
        scheduleRetry();
      }
    }

    // Replicates AlexxIT VideoRTC: trickle ICE, webrtc/offer + webrtc/answer
    // message types, signed WebSocket through HA's HTTP server.
    function connectWebRtc(socket: WebSocket, vid: HTMLVideoElement) {
      let handled = false;

      socket.onopen = async () => {
        if (disposed) return;
        try {
          pc = new RTCPeerConnection({
            bundlePolicy: "max-bundle",
            iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
          });

          pc.addTransceiver("video", { direction: "recvonly" });
          pc.addTransceiver("audio", { direction: "recvonly" });

          // Trickle ICE — send candidates as they arrive
          pc.onicecandidate = (ev) => {
            if (socket.readyState !== WebSocket.OPEN) return;
            const candidate = ev.candidate ? ev.candidate.toJSON().candidate : "";
            socket.send(JSON.stringify({ type: "webrtc/candidate", value: candidate }));
          };

          pc.ontrack = (ev) => {
            if (disposed) return;
            if (ev.streams.length > 0) {
              vid.srcObject = ev.streams[0];
              safePlay(vid);
            }
          };

          pc.onconnectionstatechange = () => {
            if (disposed) return;
            if (pc?.connectionState === "connected") {
              setStatus((prev) => {
                if (prev !== "playing") onPlaying?.();
                return "playing";
              });
            }
            if (pc?.connectionState === "failed" || pc?.connectionState === "disconnected") {
              if (!handled) { handled = true; scheduleRetry(); }
            }
          };

          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          // Send offer immediately — don't wait for ICE gathering
          if (disposed) return;
          socket.send(JSON.stringify({
            type: "webrtc/offer",
            value: offer.sdp,
          }));
        } catch (e) {
          console.error("go2rtc: WebRTC offer failed", e);
          if (!handled) { handled = true; scheduleRetry(); }
        }
      };

      socket.onmessage = async (ev) => {
        if (disposed || typeof ev.data !== "string") return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "webrtc/answer") {
            await pc?.setRemoteDescription({ type: "answer", sdp: msg.value });
          } else if (msg.type === "webrtc/candidate") {
            if (msg.value) {
              await pc?.addIceCandidate({ candidate: msg.value, sdpMid: "0" });
            }
          } else if (msg.type === "error") {
            console.log("go2rtc:", msg.value);
            if (!handled) { handled = true; scheduleRetry(); }
          }
        } catch (e) {
          console.error("go2rtc: WebRTC message error", e);
        }
      };

      socket.onerror = () => {
        if (!disposed && !handled) { handled = true; scheduleRetry(); }
      };
      socket.onclose = () => {
        if (!disposed && !handled) { handled = true; scheduleRetry(); }
      };
    }

    function scheduleRetry() {
      cleanup();
      if (disposed) return;
      retryCount++;
      if (retryCount <= MAX_RETRIES) {
        setStatus("connecting");
        timer = setTimeout(connect, RETRY_DELAY);
      } else {
        setStatus("error");
      }
    }

    function cleanup() {
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        ws.close();
        ws = null;
      }
      if (pc) {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;
        pc.close();
        pc = null;
      }
      video.srcObject = null;
    }

    connect();

    // Reset retry counter and reconnect when returning from background.
    // iOS kills WebRTC/WS connections aggressively; without this the
    // stream gets stuck in "error" after exhausting retries.
    function onVisibility() {
      if (document.visibilityState !== "visible" || disposed) return;
      if (pc?.connectionState === "connected") return;
      retryCount = 0;
      cleanup();
      connect();
    }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer) clearTimeout(timer);
      cleanup();
    };
  }, [cameraEntity, connection]);

  return { status, videoRef };
}
