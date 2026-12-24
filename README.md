# React + TypeScript + Vite

The app is built to `dist/` and deployed to GitHub Pages from that folder; its asset URLs are relative, so it works from the repository subpath and at a Cloudflare root domain. This is a single-page app with tab-based navigation and no URL routes, so GitHub Pages does not need a root-path rewrite.

Run `npm run dev:frontend` for the Vite UI or run `npm run build` followed by `npm run dev` for the Cloudflare Worker and Static Assets preview. Cloud sync is off by default; see [CLOUDFLARE_SETUP.md](./CLOUDFLARE_SETUP.md) before enabling it.

## Target view

Tap the target to record an estimated score. Use the zoom buttons for a closer view; drag the target background to pan when zoomed. Hold and drag a mark to move it and recalculate its score; select a mark below the target to correct its score manually. Estimates use the mark's centre, not bullet diameter, so check the official scorecard.

Choose TR in Log or use **New TR Shoot** for the Bisley Target Rifle target. Its dimensions follow the [2026 NRA Handbook, Appendix V](https://nra.org.uk/wp-content/uploads/NRA-Handbook-2026-volumes-1-3-the-Bisley-bible-complete.pdf#page=119); 400-yard TR targets are not available at Bisley. TR sessions are included in full backups and have a separate CSV export.

Selecting 800, 900 or 1000 yards in TR opens the full target at 1×. The rings extend above and below the dashed hit rectangle. Marks outside that rectangle still count as misses.

## Dashboard

The Dashboard lists sessions, manual rounds and cleaning entries. Filter by type, rifle, date or search text, then select an entry to view its details and any saved target marks or photos. History remains available as before.

## Rifles

Archive a rifle from the Rifles screen to remove it from new shoot selections without deleting its history or DOPE card. Archived rifles remain visible on that screen and can be restored. Existing DOPE cards remain accessible; restore an archived rifle before creating a new card for it. Archive status is included in backups.

## Backups

Save each session or DOPE card before exporting. In Settings, choose **Export full backup** for a JSON file containing local records, target marks and photos; keep a copy on another device. Theme and other browser preferences are not included. The data-only backup omits photos, and CSV exports are summaries rather than restorable backups.

To restore, select the JSON file in Settings. **Replace all data** removes existing records, including photos missing from the backup, so export a current full backup first. **Merge / keep newer** retains local records without comparable update dates and keeps newer local versions on conflicts.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
