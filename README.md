# homebridge-tapo-energy-monitor

Homebridge 2 plugin for importing Tapo energy history through the TP-Link cloud. The Homebridge host does not need to share a local network with the plugs.

## Beta 0.2.0-beta.30

- Promoted the cloud aggregate to one Matter `ElectricalSensor` endpoint with a new stable identity; the previous beta `ElectricalMeter` endpoint is removed only after the replacement is registered.
- Missing monthly data no longer writes `periodicEnergyImported: null` on each poll. Cumulative imported energy continues to update independently; periodic energy updates only when a verified monthly bucket exists.
- Kept unknown live power unavailable and added regression coverage for the sensor migration and unavailable monthly buckets.

## Beta 0.2.0-beta.29

- Verified the production Matter energy path on Homebridge 2.5.1 and added an independent Matter Controller test that commissions the bridge and reads cumulative and periodic energy from both test endpoints.
- Made the experimental `ElectricalSensor` comparison endpoint opt-in (`enableMatterSensorTest`, default `false`); normal installations publish only the configured production meter.
- Added a persistent monotonic cloud cumulative-energy counter independent of the rolling history window. Verified dates are counted once, positive corrections add only the difference, and archival/history expiry does not reduce the counter.
- Updated the Homebridge dashboard to show the cumulative cloud total across active and archived P110M plugs, and added a runtime UI rendering regression test.
- Kept unknown live power unavailable; no synthetic wattage is generated. Apple Home's final presentation still requires on-device validation.

## Beta 0.2.0-beta.27

- Fixed the plugin settings UI so Tapo credentials can be saved when Homebridge supplies a single scoped platform configuration without an explicit `platform` field.
- Kept the cloud diagnostic request read-only; MFA codes are not saved and credentials are handled by the existing Homebridge configuration flow.

## Beta 0.2.0-beta.26

- Added safe diagnostics for discovering live electrical fields in Tapo Cloud `rt-info` and `shadows` responses. Logs report only relevant electrical candidates and paths, not full cloud payloads or unrelated device identifiers.
- No changes to Homebridge JSON configuration, Matter meter publication, energy history calculations, or device control behavior.

## Beta 0.2.0-beta.25

- Corrected Matter periodic imported energy: it now publishes the verified authoritative current-month total from Tapo Cloud, rather than a delta between successive cloud polls.
- The current-month period starts at local midnight on the first day of the month in the device timezone.
- If any active cloud device has no verified current-month bucket, periodic energy is reported as unavailable instead of publishing a fabricated zero.
- Kept cumulative imported energy unchanged and added regression coverage for UTC and Europe/Moscow month-boundary handling.
- Extended the real Homebridge Matter runtime CI test to verify both cumulative and periodic energy readback.

## Beta 0.2.0-beta.24

- Hardened cloud Matter meter registration across Homebridge restarts: the endpoint is registered before any state update, transient registration failures are retried, and the previous simulation meter is removed only after cloud registration succeeds.
- Separated Matter state-update errors from readback diagnostics so a failed diagnostic cannot mask a successful publication; readback now reports a missing endpoint/cluster explicitly.
- Corrected daily history quality handling: trailing zero buckets that conflict with authoritative monthly totals are treated as unavailable rather than real zero consumption.
- Unavailable daily values are shown as `—`; valid earlier daily readings are retained.
- Archived-device daily values are limited to the actual current date instead of reusing the last historical date.
- The Matter `ElectricalMeter` endpoint now declares both required electrical power and energy measurement clusters. Since Tapo Cloud does not provide a verified live-power sample, active power is reported as unavailable (`null`), not as a fabricated zero.
- Corrected `cumulativeEnergyImported` and `periodicEnergyImported` timestamps to Unix epoch seconds, matching Matter.js validation for `epoch-s` attributes.
- Cloud meter registration is now verified against the actual Matter energy cluster before reporting success or removing the previous estimated meter; failed endpoint initialization keeps the fallback meter available.

## Current beta implementation

- **P110M cloud history:** Node.js account authentication, Thing Cloud discovery and read-only daily and monthly `/usage` requests.
- **Daily energy:** imports verified daily Wh buckets, aligned to the device's local timezone and reported local date.
- **Monthly/yearly energy:** uses the separate January-to-January monthly cloud series for month and year totals.
- **Idempotent storage:** repeated polling replaces the same date/month rather than double-counting it.
- **Persistence:** history is stored in `tapo-energy-history.json` in the Homebridge storage directory.
- **Dashboard:** displays available current power, today's energy, per-device and combined daily/monthly/yearly totals.
- **Watt CSV:** reference imports stay in `tapo-watt-imports.json` and are never mixed into cloud totals.
- **Simulation:** remains optional and isolated from real cloud readings.

The cloud collector currently supports **P110M only**. S112 and S110E are not yet supported. Current power (W) is independent of energy history and is shown only when a verified live sample is available; it is never calculated from daily Wh buckets.

## Matter test meter

With Matter enabled and Homebridge 2.5.0 or later, cloud mode registers one aggregate accessory named **Tapo Energy — Облако** as Matter `ElectricalSensor`. This is a virtual aggregate of individual P110M plugs, not a physical circuit or whole-home meter. It publishes cumulative imported cloud energy and verified periodic monthly energy. Active power is unavailable (`null`) because verified live W samples are not available; the plugin does not fabricate a zero-watt reading. On upgrade, the previous beta `ElectricalMeter` endpoint is removed only after the replacement sensor endpoint registers and its energy cluster is readable.

The Matter `cumulativeEnergyImported` value uses a persistent virtual counter seeded from retained verified daily records when tracking begins. Each verified daily date is counted once; later positive corrections add only the difference, while downward corrections and rolling-history expiry do not decrease the counter. This is a monotonic **since-tracking-start** value, not a verified lifetime/billing counter and not a reconstruction of the plug's lifetime consumption. Monthly aggregates are kept separate and are not added to this counter. `periodicEnergyImported` carries the authoritative current-month total, timestamped from local month start; it is not calculated as a difference between cloud polls. Treat this accessory as a beta presentation test, not as a billing meter. The simulation accessory remains separate and is not mixed with cloud values. When switching from simulation to cloud mode, the previous estimated meter is unregistered where Homebridge supports that operation.

The Matter meter is published through the Homebridge Matter bridge (a separate pairing from the HomeKit/HAP bridge); it is not a HomeKit accessory card in the Homebridge HAP accessory list. Apple Home may not display every Matter Electrical Meter attribute or expose it in the Energy view. Its actual presentation must be checked on the target iOS/Home hub version; the plugin dashboard remains the source for daily, monthly and yearly history.

## Tapo account and security

Configure the Tapo email and password in plugin settings. Homebridge stores the password in plain text in `config.json`; protect that file and its backups. MFA codes are requested only when TP-Link challenges authentication and are never saved. A stable, non-secret terminal UUID is stored in Homebridge storage so UI authentication and background polling use the same client identity. Session tokens remain in memory and are not written to logs or history files.

The Tapo cloud API is unofficial/reverse-engineered and may change if TP-Link changes its private endpoints. The plugin performs read-only cloud requests: it does not send relay, power, reboot, reset or configuration commands, and it does not fall back to local-IP polling.

## Homebridge setup

1. Add the **Tapo Energy Monitor** platform.
2. Leave **Simulation mode** off and enter the Tapo account credentials to enable cloud polling.
3. Cloud history polling starts at platform launch and repeats at the configured interval (minimum 5 minutes in cloud mode).
4. Enable Matter on the same Homebridge bridge if you want to test the cloud Electrical Meter. Homebridge 2.5.0 or later is required.
5. To test without a Tapo account, enable simulation and configure at least one simulated device. Simulation values are estimates and are not mixed with cloud history.

All persistent history is written under the Homebridge storage directory returned by the Homebridge API.

## Compatibility and limitations

- Node.js 22, 24 and 26 are tested in CI.
- Homebridge 2.5.0 or later is required for the Matter Electrical Sensor device type.
- P110M cloud daily/monthly history is implemented; real-account results still require verification on the target Homebridge installation.
- S112 and S110E cloud history are not implemented.
- Verified live cloud power (W) is not currently available.
- Missing/offline periods are not filled with invented values. Unverified daily date alignment is skipped.
- Beta releases are staged through the repository's npm approval workflow.

## Development

```sh
npm install
npm test
npm run lint
```

CI runs tests and lint on Node.js 22, 24 and 26, checks Homebridge 2 loading, and installs the packed plugin in isolated Homebridge 2.5.1 runtimes.
