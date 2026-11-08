// Energy view — grid-only consumption + cost tracking (no solar, no EV
// charger). See lib/entities.ts HOME_ENERGY_CONFIG for the entity wiring.
// The solar/EV templates in docs/templates/cards/ (PowerFlowCard,
// EVChargerCard, SolarProductionChart) don't apply to this house.

import { HomeEnergyCard } from "../components/cards/HomeEnergyCard";

export function EnergyView() {
  return <HomeEnergyCard />;
}
