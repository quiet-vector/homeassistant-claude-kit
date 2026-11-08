import { Icon } from "@iconify/react";
import { useGo2RtcStream } from "../hooks/useGo2RtcStream";

interface Go2RtcPlayerProps {
  /** Camera entity ID — HA signs the WebRTC path and resolves the stream from this. */
  cameraEntity: string;
  className?: string;
  onPlaying?: () => void;
}

/**
 * Plays a live camera stream via go2rtc WebRTC, signed through HA's own
 * HTTP server (port 8123) — see useGo2RtcStream for why this is the only
 * path (no standalone go2rtc instance runs on this installation).
 *
 * Only mount when camera entity state === "streaming".
 */
export function Go2RtcPlayer({ cameraEntity, className, onPlaying }: Go2RtcPlayerProps) {
  const { status, videoRef } = useGo2RtcStream({ cameraEntity, onPlaying });

  return (
    <div className={`relative ${className ?? ""}`}>
      <video
        ref={videoRef}
        className="h-full w-full object-cover"
        autoPlay
        playsInline
        muted
      />
      {status === "connecting" && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Icon
            icon="mdi:loading"
            width={32}
            className="animate-spin text-white/60"
          />
        </div>
      )}
      {status === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <Icon icon="mdi:video-off" width={32} className="text-text-dim" />
          <span className="text-xs text-text-dim">Stream unavailable</span>
        </div>
      )}
    </div>
  );
}
