import { useState } from "react";
import { useHass } from "@hakit/core";
import type { HassEntities } from "home-assistant-js-websocket";
import { motion } from "framer-motion";
import { Icon } from "@iconify/react";
import type { CameraConfig } from "../../lib/entities";
import { parseNumericState } from "../../lib/format";
import { buildImageUrl } from "../../lib/camera-utils";

interface CameraCardProps {
  camera: CameraConfig;
  onTap: () => void;
}

export function CameraCard({ camera, onTap }: CameraCardProps) {
  const entities = useHass((s) => s.entities) as HassEntities;
  const [liveImgFailed, setLiveImgFailed] = useState(false);
  const [eventImgFailed, setEventImgFailed] = useState(false);

  const battery = parseNumericState(
    entities[camera.batterySensor]?.state,
  );

  // Live frame via the camera entity's own entity_picture (HA's native
  // /api/camera_proxy/<id>?token=... with a built-in rotating token) --
  // there's no saved-snapshot archive, so this is always "now", not a
  // historical capture.
  const liveImageUrl = buildImageUrl(entities[camera.entity]);
  const eventImageUrl = buildImageUrl(entities[camera.eventImage]);
  const imageUrl = !liveImgFailed && liveImageUrl
    ? liveImageUrl
    : !eventImgFailed && eventImageUrl
      ? eventImageUrl
      : null;

  const batteryColor =
    battery === null
      ? "text-text-dim"
      : battery < 20
        ? "text-accent-red"
        : battery < 50
          ? "text-accent-warm"
          : "text-accent-green";

  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      onClick={onTap}
      className="contain-card relative flex flex-col overflow-hidden rounded-2xl bg-bg-card text-left transition-colors hover:bg-bg-elevated active:bg-bg-elevated"
    >
      {/* Snapshot / event image */}
      <div className="relative aspect-video w-full bg-black/40">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={camera.name}
            className="h-full w-full object-cover"
            loading="lazy"
            onError={() => {
              if (!liveImgFailed) setLiveImgFailed(true);
              else setEventImgFailed(true);
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Icon icon="mdi:camera-off" width={32} className="text-text-dim" />
          </div>
        )}

        {/* Battery overlay — top right */}
        {battery !== null && (
          <div className="absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-full bg-black/60 px-1.5 py-0.5 text-xs backdrop-blur-sm">
            <Icon icon="mdi:battery" width={12} className={batteryColor} />
            <span className={`tabular-nums ${batteryColor}`}>
              {Math.round(battery)}%
            </span>
          </div>
        )}
      </div>

      {/* Name */}
      <div className="px-3 py-2">
        <span className="text-sm font-medium">{camera.name}</span>
      </div>
    </motion.button>
  );
}
