import { useHass } from "@hakit/core";
import type { HassEntities } from "home-assistant-js-websocket";
import { Icon } from "@iconify/react";
import {
  parseNumericState,
  toWatts,
  formatPower,
  toWattHours,
  formatEnergy,
  formatCurrency,
} from "../../lib/format";
import { HOME_ENERGY_CONFIG } from "../../lib/entities";

export function HomeEnergyCard() {
  const entities = useHass((s) => s.entities) as HassEntities;
  const config = HOME_ENERGY_CONFIG;

  const powerNowE = entities[config.powerNow];
  const powerNowW = toWatts(powerNowE?.state, powerNowE?.attributes?.unit_of_measurement as string);

  const dailyCost = parseNumericState(entities[config.dailyCost]?.state);
  const cycleEnergyE = entities[config.cycleEnergy];
  const cycleEnergyWh = toWattHours(cycleEnergyE?.state, cycleEnergyE?.attributes?.unit_of_measurement as string);
  const cycleCost = parseNumericState(entities[config.cycleCost]?.state);

  const rate = parseNumericState(entities[config.rate]?.state);
  const serviceFee = parseNumericState(entities[config.serviceFee]?.state);
  const hstRate = parseNumericState(entities[config.hstRate]?.state);

  return (
    <div className="mx-auto max-w-2xl space-y-4 py-2">
      {/* Power now — headline */}
      <div className="rounded-2xl bg-bg-card p-4">
        <div className="flex items-center justify-center gap-2">
          <Icon icon="mdi:flash" width={20} className="text-accent-warm" />
          <span className="text-3xl font-semibold tabular-nums text-text-primary">
            {powerNowW !== null ? formatPower(powerNowW) : "—"}
          </span>
        </div>
        <p className="mt-1 text-center text-xs text-text-dim">Power right now</p>

        {/* Cost stats */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <StatTile label="Today" value={dailyCost !== null ? formatCurrency(dailyCost) : "—"} />
          <StatTile label="Cycle" value={cycleEnergyWh !== null ? formatEnergy(cycleEnergyWh) : "—"} />
          <StatTile label="Cycle Cost" value={cycleCost !== null ? formatCurrency(cycleCost) : "—"} />
        </div>
      </div>

      {/* Per-device breakdown */}
      <div className="rounded-2xl bg-bg-card p-4">
        <h2 className="mb-3 text-sm font-medium text-text-secondary">By Device</h2>
        <div className="space-y-2">
          {config.devices.map((device) => {
            const powerE = device.powerSensor ? entities[device.powerSensor] : undefined;
            const powerW = powerE
              ? toWatts(powerE.state, powerE.attributes?.unit_of_measurement as string)
              : null;
            const energyE = entities[device.energySensor];
            const energyWh = toWattHours(energyE?.state, energyE?.attributes?.unit_of_measurement as string);

            return (
              <div
                key={device.name}
                className="flex items-center justify-between gap-2 rounded-xl bg-bg-elevated px-3 py-2"
              >
                <span className="flex items-center gap-2 text-sm text-text-secondary">
                  <Icon icon={device.icon} width={16} className="text-text-dim" />
                  {device.name}
                </span>
                <span className="flex items-center gap-2 text-xs text-text-primary">
                  {powerW !== null && <span>{formatPower(powerW)}</span>}
                  {energyWh !== null && (
                    <span className="text-text-dim">
                      {powerW !== null && "· "}
                      {formatEnergy(energyWh)}
                      {!device.powerSensor && " today"}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Rate config */}
      <div className="rounded-2xl bg-bg-card p-4 text-xs text-text-dim">
        <div className="flex items-center justify-between">
          <span>Rate</span>
          <span className="text-text-secondary">{rate !== null ? `${formatCurrency(rate)}/kWh` : "—"}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between">
          <span>Service Fee</span>
          <span className="text-text-secondary">{serviceFee !== null ? `${formatCurrency(serviceFee)}/mo` : "—"}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between">
          <span>HST</span>
          <span className="text-text-secondary">{hstRate !== null ? `${(hstRate * 100).toFixed(1)}%` : "—"}</span>
        </div>
      </div>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-bg-elevated px-2.5 py-2 text-center">
      <div className="text-sm font-semibold tabular-nums text-text-primary">{value}</div>
      <div className="text-[10px] text-text-dim">{label}</div>
    </div>
  );
}
