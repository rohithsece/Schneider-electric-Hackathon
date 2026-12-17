# White theme update

The application now uses light surfaces across the grid, feeder simulation, wind and cloud views. The atlas, weather and demand modules keep their existing light presentation. Controls follow the light color scheme regardless of the operating system preference.

- White panels with dark text, light borders and teal accents.
- Light default vector basemaps for wind and clouds; satellite imagery retains its original data colors.
- White WebGL backgrounds, dark canvas labels and normal alpha blending for visible animated power flows.
- Feeder and bus diagrams, chart tooltips, selection and warning states adapted for light backgrounds.
- Electrical calculations, datasets, APIs and scenario behavior unchanged.

## Run

Extract this complete project into a new folder. In the folder containing package.json run:

```powershell
pnpm install
pnpm run dev:feeder
```

Open http://localhost:5173/grid or http://localhost:5173 for the national atlas. Stop an older server using Ctrl+C before starting this copy.

## Files changed for this update

- app/globals.css
- app/grid/grid.css
- app/grid/scene.tsx
- app/grid/flow-map.tsx
- app/grid/feeder-flex/feeder-flex.css
- app/grid/feeder-flex/FeederFlex.tsx
- app/grid/feeder-flex/FlowPanel.tsx
- app/wind/page.tsx
- app/clouds/page.tsx

Browser visual validation was not completed in this environment.

Validation: TypeScript check and production build passed. The initial sandbox build could not capture TypeScript child-process output; the build passed with normal process access.
