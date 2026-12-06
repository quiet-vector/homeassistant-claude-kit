# System Overview

> **Instructions:** Fill in each section to describe your actual Home Assistant setup.
> This file tells Claude what hardware, integrations, and entity IDs you have.
> The more detail here, the fewer guesses Claude makes.
> After the setup interview, this file will be populated for you. You can then keep it updated as your setup evolves.

## Home Layout

<!-- Describe your home: floor plan, rooms, which rooms have which sensors/devices -->

- Floors: _
- Rooms: _
- Areas configured in HA: _

## Integrations

<!-- List every integration you've installed and what it controls -->

| Integration | What it controls | Key entities |
|-------------|-----------------|--------------|
| _           | _               | _            |

## Climate System

<!-- Describe your heating/cooling setup -->

- Heating type: (boiler / heat pump / electric / other)
- Zones: _
- TRVs: _
- Thermostat entity: _
- Temperature sensors per room: _

## Lighting

<!-- Describe your lighting setup -->

- Bulb type: (Zigbee / Z-Wave / WiFi / Hue)
- Adaptive Lighting zones: _
- Motion sensors: _
- Scenes used: _

## Energy / Solar

- Whole-home energy monitor: Shelly Pro 3EM (split-phase North American panel; Phase A = L1, Phase C = L2, Phase B unused)
- Integration: native Shelly integration
- Source energy sensor: `sensor.shellypro3em_841fe8904ea0_energy` (lifetime kWh)
- Current power: `sensor.shellypro3em_841fe8904ea0_power` (W)
- Utility meters (package `config/packages/energy_tracking.yaml`):
  - `sensor.shelly_daily_energy` — resets midnight
  - `sensor.shelly_monthly_energy` — resets 1st of month
  - `sensor.shelly_billing_cycle_energy` — resets ~19th (offset: 18 days), next reset July 19
- Cost sensors: `sensor.home_daily_energy_cost`, `sensor.home_monthly_energy_cost`, `sensor.home_billing_cycle_energy_cost`
  - Billing cycle cost includes `input_number.ns_power_service_fee` ($20.08/month fixed charge)
- Rate: `input_number.ns_power_energy_rate` = 0.19128 CAD/kWh (effective 2026-05-01, NS Power)
- Service fee: `input_number.ns_power_service_fee` = 20.08 CAD/month

## Security / Cameras

<!-- Only fill in if you have cameras -->

- Camera integration: _
- Cameras: _
- Notification service: _

## Media

<!-- TVs, speakers, projectors -->

- Media players: _
- Remote entities: _

### Google Cast requires HA to be on the IoT VLAN

Cast devices live on **FLiP-IoT (VLAN 107)** while HA is on **FLiP-Control (VLAN
60)**. As of a Google firmware rollout on **2026-10-31**, Cast devices refuse to
serve their local API to clients on another subnet: the TCP connection to 8008 /
8009 is accepted, then no data flows and pychromecast reports
`_ssl.c:1064: The handshake operation timed out`. mDNS discovery still works, so
the devices appear in HA but every one of them sits at `unavailable`.

Rather than move the speakers out of IoT isolation, **HA is multi-homed onto VLAN
107** so Cast traffic is sourced on-subnet:

```
ha network vlan end0 107 --ipv4-method auto --ipv4-route-metric 1000 --ipv6-method disabled
```

This created `end0.107` (DHCP, currently 192.168.107.17). Two details matter:

- **`--ipv4-route-metric 1000`** keeps the `end0` default route (metric 100)
  primary. Without it the IoT VLAN's gateway could take over egress.
- **DHCP, not static** -- the FLiP-IoT pool spans `.2-.254`, so any static address
  could later be leased to another device.

VLAN 107 was already tagged on HA's switch port (USW Pro Max 16 PoE, port 2), so
no UniFi change was needed. Because Cast now runs on-subnet, it bypasses the
Internal -> IoT firewall rules entirely, and `IOT_GOOGLE_SPEAKERS` group
membership no longer affects it.

> Note: HA OS has no `nmcli` and `ha network` has no delete subcommand. To remove
> a VLAN interface, use the HA UI: Settings > System > Network.

## People / Presence

- `person.phillip`, `person.kristine`, `person.kennedy_breton` — tracked via
  mobile app GPS (primary) plus a UniFi `device_tracker` on the home network
  as a backup signal (2026-11-08):
  - Phillip: `device_tracker.phil_s_iphone_14_pro_max` +
    `device_tracker.unifi_default_de_b4_f2_8a_dd_2e`
  - Kristine: `device_tracker.kristines_iphone_14_pro_max_2` +
    `device_tracker.kristines_iphone_14_pro_max_apple_watch` +
    `device_tracker.kristines_iphone_wifi`
  - Kennedy: `device_tracker.kennedys_iphone` + `device_tracker.kennedys_iphone_wifi`
- `person.zavier` — **no tracking source configured.** No UniFi client could
  be confidently identified as his device among the unnamed entries; needs the
  UniFi app checked for his phone's name/MAC before wiring one in.

### UniFi device_tracker cleanup (2026-11-08)

The `unifi` integration creates a `device_tracker` for every network client
it's ever seen, named `unifi_default_<mac>` when the client's name in the
UniFi controller doesn't slugify cleanly (same underlying bug as the
mobile_app curly-apostrophe issue — a client literally named `Kennedy’s
iPhone 14` falls back to its MAC rather than a clean slug). This had
accumulated 22 such entities, only 2 of which were wired to a person.

Found and fixed in the process:
- Kennedy's person entity was tracking his **retired** iPhone 8 Plus; his
  current iPhone 14 had a tracker sitting unused the whole time. Renamed it
  to `device_tracker.kennedys_iphone_wifi`, swapped it into his person entity,
  disabled the stale 8 Plus tracker.
- Kristine's iPhone had no UniFi backup at all. Her tracker was labeled
  `Kristine’s iPhone 17` in UniFi (model number is stale — her actual current
  phone is an iPhone 18, see the notify-service note above with the same
  "label never updated after upgrade" pattern) but was clearly still her live
  device (the only candidate, actively connecting). Renamed to
  `device_tracker.kristines_iphone_wifi` deliberately *without* a model
  number, added as a third source on her person entity.
- The remaining 19 unused `unifi_default_*` trackers were disabled
  (`disabled_by: user`) rather than removed, so they can be re-enabled if ever
  needed without losing history.

### UniFi monitoring sensors enabled (2026-11-08)

The `unifi` integration had ~424 entities registered but 369 disabled by
default (standard HA behavior for integrations with this many diagnostic
entities) — only device trackers and a few switch-specific extras were on.
Enabled the monitoring layer: dual-WAN latency (Cloudflare/Google/Microsoft ×
WAN1+WAN2) and state/uptime/CPU/memory/temperature for the gateway (`Dream
Machine Special Edition`), plus state/uptime/CPU/memory/client-count for
every switch and AP (`USW Pro Max 16 PoE`, `USW Ultra`, the 3 `FlexMini`
switches, `U6-LR-MainFloor`, `U6-Mesh-MasterBedroom`), plus PoE-power and
link-speed for the critical infra riding on the main switch: the Zigbee
coordinator (`SLZB-06U`, port 15), `homebrainpi`, and the Ollama server.

Two things worth knowing if you touch this again:
- Enabling a `unifi` entity that's disabled with `disabled_by: integration`
  isn't enough by itself if its **parent device** is also disabled
  (`disabled_by: device` cascades from there) — you'll get `invalid_info:
  Device is disabled` until the device itself is re-enabled first
  (`ha-ws device update <device_id> disabled_by=none`).
- Newly-enabled entities don't instantiate until the `unifi` config entry is
  reloaded — `ha-ws raw config_entries/reload entry_id=...` doesn't exist;
  use the REST endpoint instead: `ha-api post
  config/config_entries/entry/<entry_id>/reload '{}'`.

**Deliberately left disabled:** the integration also exposes ~100 firewall
ALLOW/BLOCK rule switches (e.g. `ALLOW - Kids to Internet`,
`BLOCK - IoT External DNS`) and ~135 total switch entities, mostly per-client
block toggles and per-port PoE control. These let you flip real firewall
rules from HA, which is a materially different risk than read-only
monitoring — not enabled without an explicit ask.

### UniFi U5G LTE backup / WAN3 failover (2026-12-06)

A UniFi U5G LTE gateway was added, connected via the `USW Ultra` switch, and
configured in the UniFi Network controller as **WAN3** with Failover policy
(confirmed by user in the controller UI — primary is still WAN1). It's
adopted and visible to HA through the `unifi` integration as its own device:
`sensor.u5g_backup_state` (device connection state, currently `connected`),
`sensor.u5g_backup_uptime`, `sensor.u5g_backup_uplink_mac`,
`device_tracker.u5g_backup`, `button.u5g_backup_restart`.

**Monitoring gap:** HA's `unifi` integration (via `aiounifi`) only models
WAN1 and WAN2 latency sensors (`sensor.dream_machine_special_edition_*_wan_latency`
/ `*_wan2_latency`) — there is no WAN3 equivalent. Confirmed by searching
entities and reloading the `unifi` config entry (`entry_id:
01KK9XWNJQR6V5Q86339S0P1AQ`) after the WAN3 config change; no new entities
appeared. This is a library limitation, not a stale-entity issue.

Practical effect: HA has no way to tell whether WAN3/the U5G is actively
carrying traffic (an actual failover event), only whether the U5G *device
itself* is online (`sensor.u5g_backup_state`).

**Failover alerting (2026-12-06), `config/packages/wan_failover.yaml`:**
Since there's no WAN3 sensor, this infers a failover from WAN1 going dark —
two automations watch all three WAN1 latency probes
(Cloudflare/Google/Microsoft) together, since a single probe target
flaking is far more likely than all three dropping at once:
- `automation.wan1_failover_suspected` — fires when all three go
  `unavailable`/`unknown` and stay that way past the alert delay; turns on
  `input_boolean.wan_failover_active` and notifies `notify.household` ("WAN1
  appears down... should have failed over to WAN3").
- `automation.wan1_failover_recovered` — fires once all three report real
  numbers again (same delay, for debounce symmetry) while
  `wan_failover_active` is on; clears the latch and sends a recovery
  notification.
- Both alerts (2026-12-06) also push + speak through `notify.household`
  and TTS to `media_player.living_room_display` /
  `media_player.family_room_wifi` — same shape as Washer/Dryer Done and
  the Litter Robot alerts — gated on `input_boolean.quiet_hours`. Because
  the whole automation (push included) is gated, each has a second
  trigger that re-arms on `quiet_hours` turning `off`, with the "WAN1 is
  actually down/up right now" check duplicated into `conditions:` —
  otherwise a failover that happened *during* quiet hours would never get
  reported at all once morning comes, since nothing about the WAN
  sensors changes just because quiet hours ends. Same pattern as the
  litter-robot drawer reminder's re-arm trigger.
- `input_boolean.wan_failover_alerts_enabled` (default on) and
  `input_number.wan_failover_alert_delay` (minutes, default 3) are both in
  the dashboard Settings view under "WAN Failover" — per the no-hardcoded-
  thresholds rule, the delay is tunable there rather than baked into the
  automation.
- This only detects "WAN1 is fully down," not "WAN3 is actually passing
  traffic" — if WAN1 drops and the UniFi failover *doesn't* kick in for some
  reason, this still fires (correctly flagging that something needs
  attention), it just can't distinguish that case from a clean failover.

## Notifications / Alerts

All personal push alerts go through a single legacy notify group defined in
`configuration.yaml`:

- `notify.household` → members: `mobile_app_phil_s_iphone_14_pro_max`,
  `mobile_app_kristines_iphone_14_pro_max`
- To add/remove a recipient for **every** alert at once, edit the `services:`
  list of that group. **A HA Core restart is required** — legacy notify groups
  load only at startup (there is no `notify.reload` service).

> **Do not "fix" the `_14_pro_max` in Kristine's service name.** Her phone is now an
> iPhone 18 (device renamed to "Kristine's iPhone 18", entities `kristines_iphone_18_*`),
> but the **legacy notify service name is derived from the config entry's stored
> `device_name`, not the device-registry name** — renaming the device does *not* rename
> the service. `mobile_app_kristines_iphone_14_pro_max` is the correct, live target for
> her iPhone 18. It can only be changed by renaming the device inside the companion app
> (App Configuration → Device Name) so it re-registers.

Consumers of `notify.household`:
- `config/automations.yaml` — Oven Left On, Fridge Door Left Open, Washer Done,
  Dryer Done.
- `config/packages/litter_robot.yaml` — Litter Drawer Full and Hopper Empty.
  Unlike the others these **repeat** on
  `input_number.litter_drawer_reminder_minutes` until resolved; see
  "Litter-Robot drawer and hopper alerts" below.
- `config/packages/health_check.yaml` — daily silent-failure scan.
- `config/packages/wan_failover.yaml` — WAN1-down-suspected and
  WAN1-recovered alerts (see "UniFi U5G LTE backup / WAN3 failover" above).
- `config/node-red/flows.json` — security posture alerts (Push Critical /
  Warning / Clear). The Node-RED **add-on** (`a0d7b954_nodered`) must be
  restarted to pick up flow changes; a Core restart does not restart add-ons.

`notify.notify` (JARVIS night/exit-mode status messages) is intentionally left
on the default target, not the household group.

## Key Helpers Registry

<!-- Once the setup interview runs, this section will list all helpers created -->

### Input Booleans
<!-- e.g. input_boolean.night_mode — Night Mode -->
- `input_boolean.health_check_enabled` — Health Check Enabled
- `input_boolean.wan_failover_alerts_enabled` — WAN Failover Alerts Enabled (default on)
- `input_boolean.wan_failover_active` — WAN1 Failover Active (internal latch, not shown in Settings)

### Input Selects
<!-- e.g. input_select.climate_mode — Climate Mode (Winter/Summer/Off) -->

### Input Numbers
<!-- e.g. input_number.target_temperature — Target Temperature -->
- `input_number.litter_drawer_threshold_pct` — Litter Drawer Alert Threshold (%)
- `input_number.litter_drawer_reminder_minutes` — Litter Drawer Reminder Interval
- `input_number.health_stale_hours` — Health Check Stale Threshold (h)
- `input_number.wan_failover_alert_delay` — WAN Failover Alert Delay (min, default 3)

### Input Datetimes
<!-- e.g. input_datetime.morning_work_day — Morning Wake Time (Work Day) -->

### Litter-Robot drawer and hopper alerts

`config/packages/litter_robot.yaml` follows the Washer Done / Dryer Done shape
(push via `notify.household`, TTS to `media_player.living_room_display` and
`media_player.family_room_wifi`, gated on `input_boolean.quiet_hours`) but
**repeats** until the underlying condition clears.

**Drawer** (`litter_robot_drawer_full`) — two independent "full" signals,
whichever fires first:

- `sensor.litter_robot_4_waste_drawer` crossing
  `input_number.litter_drawer_threshold_pct` — early warning, tunable
- `sensor.litter_robot_4_status_code` reporting `df1` / `df2` / `dfs` — the
  robot's own verdict (~2 cycles left / ~1 left / stopped). Catches the case
  where it refuses to cycle at an unexpected fill level.

**Hopper** (`litter_robot_hopper_empty`) — `sensor.litter_robot_4_hopper_status`
reporting `litter_low` (early warning) or `empty` (can't refill the globe).
Reuses `input_number.litter_drawer_reminder_minutes` for its reminder
cadence rather than adding a second tunable for the same robot. Note:
`binary_sensor.litter_robot_4_hopper_connected` exists in the entity registry
but is disabled by the integration and returns "Entity not found" from the
API — not usable as a trigger.

Repetition is a `repeat … while` loop with a templated `delay`, rather than a
`time_pattern` trigger, because a time pattern cannot take its interval from a
helper. The `while` is re-evaluated each pass, so the condition clearing or
entering quiet hours ends the reminders with no second automation.

Two triggers exist purely to re-arm that loop: `input_boolean.quiet_hours`
going `off` (the loop exits when quiet hours start) and `homeassistant` start
(a restart cancels any in-flight loop). `max_exceeded: silent` keeps triggers
that land while the loop is already running out of the log.

## Automation Design Decisions

<!-- Explain non-obvious automation design choices here.
     Example: "Bedroom motion light has a 30s stairs-motion guard to avoid
     sleep disturbance from bed movements." -->

## Known Issues / Workarounds

<!-- Document quirks specific to your hardware here.
     Example: "Dishwasher WiFi dies after cycle end (EU ecodesign) — state
     machine uses input_select that persists independently." -->

- **`make push` was unsafe (fixed 2026-10-11, commit `4e6f93a`).** `rsync
  --delete` against `/homeassistant` would have deleted `claude-code-ha/`,
  `.env`, and `CLAUDE.md`, and overwritten `zigbee2mqtt/` state and
  `.HA_VERSION` with stale local copies. `.rsync-excludes-push` now covers
  `claude-code-ha/`, `.env*`, `CLAUDE.md`, `zigbee2mqtt/`, `esphome/`,
  `node-red/`, `.cache/`, `*.bak-*`, and the HA runtime files. Verified with
  `make diff` on 2026-11-02 — reports zero deletions.

- **`packages/lighting.yaml` existed live on HA but never in this repo**
  (discovered 2026-12-06 via `make diff` before pushing the WAN-failover
  package — it showed up as a deletion). Pulled down first with a
  single-file `scp` (a full `make pull` would have wiped the *new*,
  not-yet-pushed `wan_failover.yaml` sitting locally at the same time),
  inspected, then deleted entirely (2026-12-06): it held one orphaned
  helper, `input_number.lr_day_lux_off_cutoff` (300 lx, created
  2026-07-06), which nothing ever read. The living room's actual
  day-mode "bright enough to skip lights" logic is the newer
  `sensor.lr_light_pressure` template sensor (`configuration.yaml`) +
  Node-RED's "40 - Lighting" hysteresis bands — a hard raw-lux cutoff on
  top of that would have reintroduced the oscillation-near-boundary
  problem the hysteresis exists to prevent, so the helper was removed
  rather than wired in. General lesson: **always check `make diff` for
  unexpected
  deletions before `make push`** — a config file created directly on the
  live instance (outside this workflow) and never pulled down will
  otherwise get silently deleted the next time anyone pushes.

## HA-Native Lovelace Dashboards (2026-11-08)

These are HA's built-in storage-mode dashboards (`.storage/lovelace.*`),
separate from the custom React panel in `dashboard/`. Edited directly via the
`lovelace/config` / `lovelace/config/save` WS commands over SSH (see
`config/CLAUDE.md`'s Lovelace section) — none of this lives in git.

- **Outpost C2** (`outpost-c2`) — security/command-center view. Was already
  accurate; upgraded "Internet Status" from raw ping checks
  (`binary_sensor.1_1_1_1`/`8_8_8_8`) to the real Uptime Kuma reachability
  sensors (`sensor.internet_reachability_status`,
  `sensor.udm_se_reachability_status`, response time, 30-day uptime), and
  added gateway state/uptime/CPU/WAN-latency to "System Health".
- **Family View** (`family-view`) — had 11 dead entity references: 5 routine
  scripts that were never built (`good_morning`, `leave_home`, `arrive_home`,
  `movie_mode`, `kids_bedtime` — only `good_night` actually exists), 2 locks
  (no smart locks installed), `cover.garage_door` (no opener control, contact
  sensor only), `climate.home` (zero `climate.*` entities exist anywhere in
  this instance), and 2 TVs under the wrong entity_id
  (`media_player.living_room_tv`/`family_room_tv` → actually
  `media_player.living_room_display`/`family_room_wifi`). Removed the dead
  tiles/sections, fixed the TV refs.
- **Areas** (`dashboard-areas`) — was templated placeholder content, never
  adapted to the real house: every room used an identical
  Lights/Occupancy/Climate/Media pattern regardless of what that room
  actually has, and ~15 of ~20 entity references were dead. Rebuilt from the
  authoritative area/device/entity registry (not name-guessing) to show only
  what each room actually has. Real area list differs from the old room list
  — e.g. "Family Room" is a basement area; Kitchen has no lights or occupancy
  sensor at all (appliance-only card instead); Kennedy's real speaker is
  `media_player.kennedys_bedroom`, not `kennedy_room_speaker`; Zavier's room
  has no light, only `media_player.zaviers_bedroom_speaker`; "Exterior" was
  split into the real Front Entry and Back Yard areas; added Office, Laundry
  Room, and a Litter Robot (Basement Bathroom) card that didn't exist before.
  Dining Room area exists in the registry but has zero smart entities —
  skipped.
- **Energy dashboard** (native page, not Lovelace cards — configured via
  `energy/get_prefs` / `energy/save_prefs`) — added washer and dryer
  (`sensor.laundry_room_washer_energy_today`/`dryer_energy_today`) to
  `device_consumption`, alongside the existing wine fridge, garage fridge
  plug, and server plug.
