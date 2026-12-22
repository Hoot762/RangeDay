# React + TypeScript + Vite

## Target view

Tap the target to record an estimated score. Hold and drag a mark to move it and recalculate its score; select a mark below the target to correct its score manually. Estimates use the mark's centre, not bullet diameter, so check the official scorecard.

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
