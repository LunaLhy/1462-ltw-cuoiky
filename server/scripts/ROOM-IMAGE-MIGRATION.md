# Room image migration

## Mapping

`room-image-mapping.demo.json` maps the 300 asset groups to the 300 room IDs in the demo fixture exported at Production commit `5c58dc4`. The fixture has no original photo-group key. The mapping therefore uses a stable natural sort of room `code` (prefix, building sequence, room sequence, then `_id`), from `A1-101` through `T1-115`. This is a demo-data assignment and must be approved before any database write.

Each manifest row contains the room `_id`, code, room number, title, building/block IDs, and four public URLs. The script refuses to dry-run or apply unless the live `rooms` collection contains exactly the same 300 `_id`s. It only writes `image` and `images`.

## Commands

Run these from the repository root:

```sh
node server/scripts/room-image-migration.js --validate
node server/scripts/room-image-migration.js --inspect
node server/scripts/room-image-migration.js --dry-run
```

`--inspect` and `--dry-run` ask for `MONGO_URI` in a no-echo terminal prompt. They never print or save the URI. The read-only inventory is written under `server/.room-image-private/`, which Git ignores.

Only after the demo mapping is approved and the live ID set has been verified, run:

```sh
node server/scripts/room-image-migration.js --apply --approved-demo-mapping
```

The script asks for `APPLY` in a hidden prompt, saves only the old `image` and `images` fields plus `_id` to a mode-0600 backup, then writes the 300 documents. The backup is under `server/.room-image-private/backups/` and is excluded from Git.

Rollback with the backup path printed by the script:

```sh
node server/scripts/room-image-migration.js --rollback server/.room-image-private/backups/room-image-fields-TIMESTAMP.json
```

Rollback restores only documents whose current image fields still match this migration's values. It skips documents whose images have since changed.
