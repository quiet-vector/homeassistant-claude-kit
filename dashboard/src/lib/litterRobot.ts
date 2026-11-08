// lib/litterRobot.ts — Litter-Robot 4 dashboard config

export interface CatConfig {
  name: string;
  weightSensor: string;
  visitsSensor: string;
}

export const LITTER_ROBOT = {
  vacuum: "vacuum.litter_robot_4_litter_box",
  wasteDrawer: "sensor.litter_robot_4_waste_drawer",
  drawerThreshold: "input_number.litter_drawer_threshold_pct",
  hopperStatus: "sensor.litter_robot_4_hopper_status",
  litterLevel: "sensor.litter_robot_4_litter_level",
  statusCode: "sensor.litter_robot_4_status_code",
  lastSeen: "sensor.litter_robot_4_last_seen",
};

export const CATS: CatConfig[] = [
  { name: "Caramello", weightSensor: "sensor.caramello_weight", visitsSensor: "sensor.caramello_visits_today" },
  { name: "Vesuvio", weightSensor: "sensor.vesuvio_weight", visitsSensor: "sensor.vesuvio_visits_today" },
];
