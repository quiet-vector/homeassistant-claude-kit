import { useEffect, useRef, useState } from "react";
import { useHass } from "@hakit/core";
import type { Connection } from "home-assistant-js-websocket";
import { RETRY_DELAY, MAX_RETRIES, safePlay } from "../components/go2rtc-constants";

interface UseGo2RtcStreamOptions {
  /** Camera entity ID. */
  cameraEntity: string;
  onPlaying?: () => void;
}

interface CandidateInit {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
}

type WebRtcEvent =
  | { type: "session"; session_id: string }
  | { type: "answer"; answer: string }
  | { type: "candidate"; candidate: CandidateInit }
  | { type: "error"; code: string; message: string };

interface ClientConfig {
  configuration: RTCConfiguration;
}

/**
 * Manages a camera's live stream via HA Core's own native WebRTC API
 * (`camera/webrtc/*` websocket commands — NOT the AlexxIT/go2rtc-direct
 * signed-path protocol, which this installation doesn't register at all).
 * The backing media is still go2rtc (HA Core's bundled `go2rtc` integration,
 * confirmed loaded via config_entries), just reached through HA's own
 * signaling rather than talking to it directly.
 */
export function useGo2RtcStream({ cameraEntity, onPlaying }: UseGo2RtcStreamOptions) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const connection = useHass((s) => s.connection) as Connection | null;
  const [status, setStatus] = useState<"connecting" | "playing" | "error">(
    "connecting",
  );

  // onPlaying is an inline arrow function from the caller (new reference on
  // every render — HA entity updates make CameraPopup re-render often).
  // Read it via ref instead of a dependency, or the effect below tears down
  // and reconnects on every render, killing the stream before any frame can
  // display (confirmed: logs showed dozens of reconnects/minute, each one
  // reaching "connected" + ontrack and then being discarded).
  const onPlayingRef = useRef(onPlaying);
  onPlayingRef.current = onPlaying;

  useEffect(() => {
    if (!videoRef.current || !connection || !cameraEntity) {
      setStatus("error");
      return;
    }
    const video = videoRef.current;

    let disposed = false;
    let retryCount = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pc: RTCPeerConnection | null = null;
    let unsubscribe: (() => Promise<void>) | null = null;
    let sessionId: string | null = null;
    let handled = false;
    // ICE gathering starts as soon as setLocalDescription runs, before the
    // server has assigned a session_id — queue candidates until it arrives.
    let pendingCandidates: CandidateInit[] = [];

    function sendCandidate(candidate: CandidateInit) {
      if (!sessionId) return;
      connection!
        .sendMessagePromise({
          type: "camera/webrtc/candidate",
          entity_id: cameraEntity,
          session_id: sessionId,
          candidate,
        })
        .catch((e) => console.error("camera webrtc: candidate send failed", e));
    }

    function cleanup() {
      unsubscribe?.();
      unsubscribe = null;
      pc?.close();
      pc = null;
      sessionId = null;
      pendingCandidates = [];
      video.srcObject = null;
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

    async function connect() {
      if (disposed) return;
      setStatus("connecting");
      handled = false;
      try {
        const config = await connection!.sendMessagePromise<ClientConfig>({
          type: "camera/webrtc/get_client_config",
          entity_id: cameraEntity,
        });
        if (disposed) return;

        pc = new RTCPeerConnection(config.configuration);
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.addTransceiver("audio", { direction: "recvonly" });

        pc.ontrack = (ev) => {
          if (disposed) return;
          if (ev.streams.length > 0) {
            video.srcObject = ev.streams[0];
            safePlay(video);
          }
        };

        pc.onconnectionstatechange = () => {
          if (disposed) return;
          if (pc?.connectionState === "connected") {
            retryCount = 0;
            setStatus((prev) => {
              if (prev !== "playing") onPlayingRef.current?.();
              return "playing";
            });
          }
          if (pc?.connectionState === "failed" || pc?.connectionState === "disconnected") {
            if (!handled) { handled = true; scheduleRetry(); }
          }
        };

        pc.onicecandidate = (ev) => {
          if (!ev.candidate) return;
          const candidate: CandidateInit = {
            candidate: ev.candidate.candidate,
            sdpMid: ev.candidate.sdpMid,
            sdpMLineIndex: ev.candidate.sdpMLineIndex,
          };
          if (sessionId) sendCandidate(candidate);
          else pendingCandidates.push(candidate);
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (disposed) return;

        unsubscribe = await connection!.subscribeMessage<WebRtcEvent>(
          async (event) => {
            if (disposed) return;
            if (event.type === "session") {
              sessionId = event.session_id;
              pendingCandidates.forEach(sendCandidate);
              pendingCandidates = [];
            } else if (event.type === "answer") {
              await pc?.setRemoteDescription({ type: "answer", sdp: event.answer });
            } else if (event.type === "candidate") {
              if (event.candidate.candidate) {
                await pc?.addIceCandidate(event.candidate);
              }
            } else if (event.type === "error") {
              console.error("camera webrtc:", event.code, event.message);
              if (!handled) { handled = true; scheduleRetry(); }
            }
          },
          {
            type: "camera/webrtc/offer",
            entity_id: cameraEntity,
            offer: offer.sdp,
          },
        );
      } catch (e) {
        console.error("camera webrtc: failed to connect", e);
        if (!handled) { handled = true; scheduleRetry(); }
      }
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
