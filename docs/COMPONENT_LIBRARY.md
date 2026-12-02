# Editable component library

Open **Components** in the Visual Studio Code 2.0 sidebar, then pick a category or search by name. Click a preset to add it to the selected container, or drag it onto the live canvas. Presets generate regular, editable JSX in the open project. Their named layers can be selected in Layers or on the canvas. Adding a preset inside a directional page section does not change the page's scroll path.

| Stage | Category | Designed presets |
| --- | --- | ---: |
| 1 | Headers & navigation | 10 |
| 2 | Sections & layouts | 24 |
| 3 | Containers & layout tools | 12 |
| 4 | Buttons & links | 10 |
| 5 | Typography | 10 |
| 6 | Forms & inputs | 11 |
| 7 | Cards | 10 |
| 8 | Images & media | 10 |
| | Total | 97 |

The legacy basic elements are still available and are not included in the 97.

- **Layout:** Edit flex wrapping, grid rows and columns, gaps, and grid placement in the Design inspector. Use a stack or grid to add more nested elements.
- **Forms:** Edit visible labels as text and field settings with **Form properties**. These designs use real inputs, but they do not send messages, subscribe users, or authenticate anyone until the project connects them to an implementation.
- **Media:** Starter images and posters are embedded illustrations. Replace images using the Image inspector. For video, set a public project path or an HTTP(S) URL in **Video properties**. The player starts with a poster and no media URL.
- **Content:** Button actions, prices, statistics, and other sample content are placeholders. Link destinations can be edited. Standard project-level responsive and theme controls still apply.

## Maintaining the library

The static design trees live in `src/component-library/`, in numbered files grouped by stage. Keep each file below 1,000 lines. Stage 1 is headers and stage 2 is the existing section catalog; stages 3–8 use the category in each entry. Preset IDs must be unique and stable. The Electron source engine and the Components previews read the same design files. Keep names on every editable layer, use accessible native elements, and avoid fixed-size children that overflow narrow artboards.

Run `npm run build` and `npm test` before calling a category complete. Catalog checks cover JSX insertion, layer mapping, editable form and media properties, responsive rendering, and click and drag insertion in Electron.
