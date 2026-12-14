## Change

The Archive Manager's right-click (context) menu now includes **Restore** alongside the existing **Edit** and **Export** entries. Previously, editors could only trigger a restore from the item's Content Actions (three-dot) menu — the right-click was inconsistent with it.

Implementation: `restoreArchive` added to `addContextMenuTargetToActions` for the accordion's `myCustomContextMenu` target.

## Compatibility

Same as 1.1.0 / 1.1.1 — requires Jahia DX 8.2.3+ and jContent 3.7+. `@jahia/data-helper` remains pinned to `~1.0.12` for shared-scope compatibility with the 8.2.3.x app-shell.

## Install

Deploy `archive-1.1.2.jar` via Jahia's Module Manager or drop it into `digital-factory-data/modules/`. If 1.1.1 (or 1.1.0) is currently installed it will be upgraded in place.
