import { useState } from "react";
import { useHass } from "@hakit/core";
import type { HassEntities } from "home-assistant-js-websocket";
import { callService } from "home-assistant-js-websocket";
import { DialogTitle, DialogDescription } from "@radix-ui/react-dialog";
import { Icon } from "@iconify/react";
import type { CameraConfig } from "../../lib/entities";
import { parseNumericState, formatRelativeTime } from "../../lib/format";
import { buildImageUrl } from "../../lib/camera-utils";
import { CameraStats } from "./CameraStats";
import { Go2RtcPlayer } from "../Go2RtcPlayer";
import { SnapshotHistory, DateNavigator } from "../cards/SnapshotHistory";
import { BottomSheet } from "./BottomSheet";

interface CameraPopupProps {
  camera: CameraConfig | null;
  open: boolean;
  onClose: () => void;
  gateLockEntity?: string;
}

export function CameraPopup({ camera, open, onClose, gateLockEntity }: CameraPopupProps) {
  return (
    <BottomSheet open={open && !!camera} onClose={onClose} className="flex flex-col overflow-hidden md:max-w-lg">
      {camera && <CameraContent camera={camera} gateLockEntity={gateLockEntity} />}
    </BottomSheet>
  );
}

function CameraContent({ camera, gateLockEntity }: { camera: CameraConfig; gateLockEntity?: string }) {
  const entities = useHass((s) => s.entities) as HassEntities;
  const connection = useHass((s) => s.connection);
  const [imgError, setImgError] = useState(false);
  const [viewingSnapshot, setViewingSnapshot] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());

  const battery = parseNumericState(entities[camera.batterySensor]?.state);
  const wifi = parseNumericState(entities[camera.wifiSensor]?.state);
  const charging = entities[camera.chargingSensor]?.state;
  const cameraState = entities[camera.entity]?.state;
  // UniFi Protect cameras are always live (continuously recording, state is
  // "recording" not "streaming") -- no start-stream service call needed,
  // unlike the Eufy Security setup this component was originally built for.
  const isStreaming = cameraState !== undefined && cameraState !== "unavailable";

  // Last person detection from HA history (person sensor last "on" state)
  const personIsOn = entities[camera.personSensor]?.state === "on";
  const personLastChanged = entities[camera.personSensor]?.last_changed;
  const lastPersonTime = personIsOn
    ? "Just now"
    : personLastChanged
      ? formatRelativeTime(personLastChanged)
      : null;

  // Live frame via the camera entity's own entity_picture (HA's native
  // camera_proxy), falling back to the event-image entity if that fails --
  // no saved-snapshot archive exists.
  const liveImageUrl = buildImageUrl(entities[camera.entity]);
  const eventImageUrl = buildImageUrl(entities[camera.eventImage]);
  const imageUrl = !imgError ? liveImageUrl : eventImageUrl;
  const showImage = !!imageUrl;

  const unlockGate = () => {
    if (!connection || !gateLockEntity) return;
    callService(connection, "switch", "turn_on", undefined, {
      entity_id: gateLockEntity,
    });
  };

  return (
    <>
      {/* Fixed top: preview + date nav (never scrolls) */}
      <div className="shrink-0 space-y-2 px-5 pt-5 pb-2">
        <DialogTitle className="text-lg font-semibold">
          {camera.name}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Live camera feed and snapshot history for {camera.name}
        </DialogDescription>

        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black/40">
          {viewingSnapshot ? (
            <>
              <img
                src={viewingSnapshot}
                alt="Historical snapshot"
                className="h-full w-full object-contain"
              />
              <button
                onClick={() => setViewingSnapshot(null)}
                className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm hover:bg-black/80 active:bg-black/80"
              >
                <Icon icon="mdi:arrow-left" width={14} />
                Back to live
              </button>
            </>
          ) : (
            <>
              {showImage && (
                <img
                  src={imageUrl}
                  alt={camera.name}
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={() => setImgError(true)}
                />
              )}
              {!showImage && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Icon icon="mdi:camera-off" width={48} className="text-text-dim" />
                </div>
              )}
              {isStreaming ? (
                <>
                  <Go2RtcPlayer
                    cameraEntity={camera.entity}
                    className="absolute inset-0 h-full w-full"
                  />
                  {/* Stream overlay buttons */}
                  {camera.hasGateLock && (
                    <button
                      onClick={unlockGate}
                      className="absolute bottom-2 left-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/80 active:bg-accent/80"
                    >
                      <Icon icon="mdi:lock-open-variant" width={18} />
                    </button>
                  )}
                </>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Icon
                    icon="mdi:loading"
                    width={32}
                    className="animate-spin text-white/60"
                  />
                </div>
              )}
            </>
          )}
        </div>

      </div>

      {/* Scrollable bottom: stats -> sticky date nav -> snapshot grid */}
      <div className="flex-1 overflow-y-auto px-5 pb-5">
        <CameraStats
          battery={battery}
          wifi={wifi}
          charging={charging}
          lastPersonTime={lastPersonTime}
        />

        {/* Date nav -- sticky within this scroll container */}
        <div className="sticky -top-1 z-10 -mx-5 bg-bg-card px-5 pt-3 pb-2">
          <DateNavigator selectedDate={selectedDate} onDateChange={setSelectedDate} />
        </div>

        <SnapshotHistory
          cameraId={camera.id}
          selectedDate={selectedDate}
          onSelect={(url) => setViewingSnapshot(url)}
        />
      </div>
    </>
  );
}
