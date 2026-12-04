# Versioning & Documentation Policy

DataPro Admin Panel follows **Semantic Versioning** (`MAJOR.MINOR.PATCH`):

- **Major (`x.0.0`)**: Breaking architectural changes, contract changes, or major milestone releases.
- **Minor (`0.x.0`)**: New features, new database adapters, new pages, or non-breaking API/UI additions.
- **Patch (`0.0.x`)**: Setup updates, refactors, bug fixes, dependency maintenance, and configuration updates.

## Mandatory Documentation Rule

Every change that bumps **any** version segment (`x.*.*`, `*.x.*`, or `*.*.x`) **must** include documentation updates in the same change:

1. Update `CHANGELOG.md` with the new version, date, and categorized changes (`Added`, `Changed`, `Fixed`, `Removed`, `Security`).
2. Update the version field in root `package.json` (and affected workspace `package.json` files).
3. Update relevant documentation under `docs/` (for example `docs/architecture/`, `docs/api/`, `docs/adapters/`, or `docs/development/`) and `README.md` if scripts or workspace layout changed.
