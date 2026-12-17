# Files changed

No original source files were removed. Existing routes, data and dependencies were retained.

## Modified

- `README.md`
- `app/api/satellite-tile/route.ts`
- `app/demand/substation/page.tsx`
- `app/demand/weather/page.tsx`
- `app/grid/page.tsx`
- `lib/demand/safe-store.ts`
- `next-env.d.ts`
- `package.json`
- `tsconfig.json`

## Added

- `FEEDER-FLEXIBILITY.md`
- `START-FEEDER.cmd`
- `app/grid/feeder-flex/FeederFlex.tsx`
- `app/grid/feeder-flex/FlowPanel.tsx`
- `app/grid/feeder-flex/feeder-flex.css`
- `data/feeder-flex/case33.json`
- `data/feeder-flex/config.json`
- `docs/feeder-flex/formula-reference.pdf`
- `docs/feeder-flex/mathematical-corrections.docx`
- `lib/feeder-flex/bfs.ts`
- `lib/feeder-flex/engine.ts`
- `lib/feeder-flex/statistics.ts`
- `lib/feeder-flex/types.ts`
- `scripts/feeder-flex/smoke.mjs`
- `scripts/feeder-flex/test.mjs`

The grid page mounts the new panel. Package scripts add local startup/build/test commands. Small existing-file fixes address export TypeScript errors; native Next.js typechecking excludes Vite imports absent from the supplied export. See FEEDER-FLEXIBILITY.md for exact behavior, test results and limitations.
