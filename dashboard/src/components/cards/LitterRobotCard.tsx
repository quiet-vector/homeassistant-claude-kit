import { useHass } from "@hakit/core";
import type { HassEntities } from "home-assistant-js-websocket";
import { callService } from "home-assistant-js-websocket";
import { Icon } from "@iconify/react";
import { motion } from "framer-motion";
import { parseNumericState, formatRelativeTime } from "../../lib/format";
import { LITTER_ROBOT, CATS } from "../../lib/litterRobot";

/* ── Status-code grouping ────────────────────────────────────── */
/* Litter-Robot 4 status codes, grouped into display categories. */

const CYCLING_CODES = new Set(["cst", "csi", "ccc", "ccp", "cd", "p", "pd"]);
const DRAWER_FULL_CODES = new Set(["df1", "df2", "dfs"]);
const OFFLINE_CODES = new Set(["off", "offline", "pwrd", "pwru"]);
// Anything else (scf, sdf, spf, csf, hpf, otf, dpf, dhf, ec, br) is a fault code.

function statusMeta(code: string | undefined) {
  if (!code || code === "rdy") {
    return { label: "Ready", color: "text-accent-green", icon: "mdi:check-circle" };
  }
  if (CYCLING_CODES.has(code)) {
    return { label: "Cycling", color: "text-accent", icon: "mdi:refresh" };
  }
  if (DRAWER_FULL_CODES.has(code)) {
    return { label: "Drawer Full", color: "text-accent-red", icon: "mdi:delete-alert" };
  }
  if (OFFLINE_CODES.has(code)) {
    return { label: "Offline", color: "text-text-dim", icon: "mdi:power" };
  }
  return { label: "Fault", color: "text-accent-red", icon: "mdi:alert-circle" };
}

const HOPPER_META: Record<string, { label: string; color: string }> = {
  ready: { label: "OK", color: "text-accent-green" },
  enabled: { label: "OK", color: "text-accent-green" },
  litter_low: { label: "Low", color: "text-accent-warm" },
  empty: { label: "Empty", color: "text-accent-red" },
  disabled: { label: "Disabled", color: "text-text-dim" },
  jammed: { label: "Jammed", color: "text-accent-red" },
  offline: { label: "Offline", color: "text-text-dim" },
  motor_fault_short: { label: "Motor Fault", color: "text-accent-red" },
  motor_ot_amps: { label: "Motor Fault", color: "text-accent-red" },
  motor_disconnected: { label: "Motor Fault", color: "text-accent-red" },
};

export function LitterRobotCard() {
  const entities = useHass((s) => s.entities) as HassEntities;
  const connection = useHass((s) => s.connection);

  const vacuumState = entities[LITTER_ROBOT.vacuum]?.state;
  const statusCode = entities[LITTER_ROBOT.statusCode]?.state;
  const drawerPct = parseNumericState(entities[LITTER_ROBOT.wasteDrawer]?.state);
  const drawerThreshold = parseNumericState(entities[LITTER_ROBOT.drawerThreshold]?.state) ?? 85;
  const litterLevel = parseNumericState(entities[LITTER_ROBOT.litterLevel]?.state);
  const hopperState = entities[LITTER_ROBOT.hopperStatus]?.state;
  const lastSeenRaw = entities[LITTER_ROBOT.lastSeen]?.state;

  const isUnavailable = vacuumState === undefined || vacuumState === "unavailable";
  const isCycling = vacuumState === "cleaning";
  const meta = statusMeta(statusCode);
  const hopperMeta = hopperState ? HOPPER_META[hopperState] : undefined;

  const handleCycle = () => {
    if (!connection) return;
    callService(connection, "vacuum", isCycling ? "stop" : "start", {}, {
      entity_id: LITTER_ROBOT.vacuum,
    });
  };

  return (
    <div className={`rounded-2xl bg-bg-card p-4 ${isUnavailable ? "opacity-50" : ""}`}>
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon icon="mdi:paw" width={22} className={isCycling ? "text-accent" : "text-text-secondary"} />
          <span className="font-medium text-text-primary">Litter Robot</span>
        </div>
        <span className={`flex items-center gap-1.5 text-xs font-medium ${meta.color}`}>
          <Icon icon={meta.icon} width={14} />
          {meta.label}
          {isCycling && (
            <span className="relative ml-0.5 flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
            </span>
          )}
        </span>
      </div>

      {/* Waste drawer bar */}
      <div className="mb-3 flex items-center gap-3 rounded-xl bg-bg-elevated px-3 py-2">
        <Icon icon="mdi:gauge-full" width={16} className="text-text-secondary" />
        <div className="relative flex-1">
          <div className="h-2 overflow-hidden rounded-full bg-bg-primary">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                drawerPct !== null && drawerPct >= drawerThreshold
                  ? "bg-accent-red"
                  : drawerPct !== null && drawerPct >= drawerThreshold - 20
                    ? "bg-accent-warm"
                    : "bg-accent-green"
              }`}
              style={{ width: `${drawerPct ?? 0}%` }}
            />
          </div>
        </div>
        <span className="min-w-[3ch] text-right text-xs font-medium text-text-primary">
          {drawerPct !== null ? `${Math.round(drawerPct)}%` : "—"}
        </span>
      </div>

      {/* Controls + status chips */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <motion.button
          whileTap={{ scale: 0.93 }}
          onClick={handleCycle}
          disabled={isUnavailable}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-bg-elevated px-3 py-2.5 text-xs font-medium text-text-primary transition-colors hover:bg-bg-elevated/80 active:bg-accent/20 sm:flex-initial"
        >
          <Icon icon={isCycling ? "mdi:stop" : "mdi:play"} width={15} />
          {isCycling ? "Stop" : "Start Cycle"}
        </motion.button>

        <div className="flex items-center gap-2 text-xs sm:ml-auto">
          {hopperMeta && (
            <div className={`flex items-center gap-1.5 rounded-lg bg-bg-elevated px-2.5 py-1.5 ${hopperMeta.color}`}>
              <Icon icon="mdi:cup-water" width={13} />
              <span>Hopper: {hopperMeta.label}</span>
            </div>
          )}
          {litterLevel !== null && (
            <div className="flex items-center gap-1.5 rounded-lg bg-bg-elevated px-2.5 py-1.5 text-text-secondary">
              <Icon icon="mdi:terrain" width={13} />
              <span>{Math.round(litterLevel)}% litter</span>
            </div>
          )}
        </div>
      </div>

      {/* Cat weights */}
      <div className="mt-3 flex items-center gap-2 text-xs">
        {CATS.map((cat) => {
          const weight = parseNumericState(entities[cat.weightSensor]?.state);
          const visits = parseNumericState(entities[cat.visitsSensor]?.state);
          return (
            <div
              key={cat.name}
              className="flex flex-1 items-center justify-between gap-1.5 rounded-lg bg-bg-elevated px-2.5 py-1.5"
            >
              <span className="flex items-center gap-1.5 text-text-secondary">
                <Icon icon="mdi:cat" width={13} className="text-text-dim" />
                {cat.name}
              </span>
              <span className="text-text-primary">
                {weight !== null ? `${weight.toFixed(1)} lb` : "—"}
                {visits !== null && <span className="text-text-dim"> · {visits} visits</span>}
              </span>
            </div>
          );
        })}
      </div>

      {lastSeenRaw && (
        <div className="mt-2 text-right text-[11px] text-text-dim">
          Last seen {formatRelativeTime(new Date(lastSeenRaw))}
        </div>
      )}
    </div>
  );
}
