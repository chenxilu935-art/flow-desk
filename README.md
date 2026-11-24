# Flow Desk

Personal Program Office Workbench for Obsidian. Markdown is the sole business source; native editing, links and Bases remain available.

This repository contains plugin sources and reviewed development resources only. Test Vaults, local profiles, student records, mail, credentials and generated bundles are excluded.

The existing implementation is restricted to the dedicated local Obsidian 1.12.7 test Vault. Production installation is not supported by this development build.

Baseline: Warm Aviation Atlas cockpit v1. Cockpit v2 follows Aviation Field Notes, with manual daily beacons and a clock-driven 09:00–21:00 skyline. No habit tracker, invented schedule or focus timer.

Local checks: `node src/flow-desk/records.test.cjs` and (after v2) `node src/flow-desk/cockpit.test.cjs`.

Local existing test Vault rebuild: `python src/flow-desk/refresh_bundle.py`. It preserves native business services and writes only the allowlisted test plugin application files. See source guards before running. No dependencies are downloaded by this command.
