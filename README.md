# Visual Studio Code 2.0
**Design visually. Edit real code. Own everything.**

An independent, private learning project exploring a source-first visual frontend IDE. Not affiliated with Microsoft or the official Visual Studio Code project. The working name is for personal use; do not distribute under this branding without a separate review.

## Quick start
Requires Node.js 22+ and npm on macOS.
```sh
npm install --cache .npm-cache
npm test
npm run build
npm start
```
On startup, the app opens a dedicated welcome screen with New project, Open project, recent projects and a demo. New project walks through React + Vite or Next.js, name, native destination picker and framework-specific settings. It runs the official create-vite@latest or create-next-app@latest generator, shows streamed setup output, optionally installs dependencies and initializes Git, then opens the independent project. Existing folders are never passed to the generator. Failed setup retains partial files for review. Internet access and a compatible external Node/npm installation are required. Newly created projects with installed dependencies automatically start their loopback development server. Existing projects require clicking Start live preview. Use Home to close a workspace.

Click **Try the demo workspace** to open an editable copy of the bundled React sample in Electron's user-data directory, or **Open** to select a trusted local project. Select a JSX layer, edit text or a supported inline CSS property, and inspect the patched TSX in Monaco. Save manual code changes with Save. Refresh to reload external changes.

## Current release: 0.1.0 foundation
- Electron desktop shell and isolated preload.
- Local project selection and source explorer.
- Monaco editor, AST layer tree and visual inspector.
- Source-range patches with revision conflict checks and atomic replacement.
- Static structural preview for literal JSX, not a running React application.
- Responsive preview widths and sample source.
- Unit tests for edits and unsupported constructs.

Live preview runs the actual Next.js or Vite development server in a separate sandboxed Chromium view. Structure mode remains an AST-only fallback. Design mode now supports experimental active-file DOM signature matching, visual selection, computed styles, source-backed sibling dragging and direct corner resizing. Explicit new-project setup runs the official generator and optional npm install (including permitted lifecycle scripts); no existing project development server is auto-run. Do not rely on the preview for production fidelity.

## Verification
The automated suite passed (35/35), including a real Electron Chromium smoke test for selection, dragging, resizing and double-click text editing. Run npm run test:generators for a separate network-enabled smoke test of both official starter generators (without installing generated dependencies); this test requires npm registry access. The TypeScript/Vite production build succeeded. Electron was upgraded to ^45.5.0 after npm audit flagged older versions; the subsequent install reported zero vulnerabilities. The build reports large Monaco chunks; desktop launch and UI smoke testing are separate checks.

## Documentation
- [Product vision](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [MVP acceptance criteria](docs/MVP.md)
- [Security](docs/SECURITY.md)
- [Development workflow](docs/DEVELOPMENT.md)

No AI, cloud service or proprietary runtime is required. No publishing or remote repository creation is included.

## Editor diagnostics and bottom panel
Open the bottom panel with Cmd+J or its activity-bar button. Ctrl+` opens Terminal. Problems uses a background TypeScript compiler check for the active JS/TS file and its unsaved text, reading the actual workspace configuration and resolving installed dependencies. Output streams the managed dev server; Debug Console shows browser console messages (read-only); Ports shows the managed server address. The panel is resizable and can be maximized.

Terminal uses xterm.js with a local Python 3 POSIX PTY bridge and macOS zsh. Click New Terminal to explicitly start a shell in the selected workspace. Shell commands run with your normal OS account permissions, not inside a filesystem sandbox. One terminal per workspace is supported; switching panels does not stop it. Closing the workspace stops the managed shell. Full-project diagnostics, debugging breakpoints, terminal splitting and Windows support remain future work.

## Live Design mode
Open the JSX file corresponding to the current page, start Live preview, and select Design (the default). Click a uniquely matched element to select it; double-click visible literal text to edit it directly or use the inspector for inline styles. Enter saves, Escape cancels, Shift+Enter adds a line break and clicking away saves. For mixed static JSX, double-click an individual text segment; inline markup remains intact. Select a link or navigation button to edit its destination in Link / Action. Supported destinations include relative routes, anchors, HTTP(S), mailto and tel. Imported Next.js Link and simple literal router.push/window.location.assign handlers are supported. Plain non-form buttons without handlers can explicitly be converted into links. Drag a matched element before/after a direct JSX sibling; a green insertion line shows the drop location. Drag the selected element's lower-right handle to resize it; the edit writes width and height in px together. Select Interact to use the website normally. Visual changes save directly to the selected source file, with revision checks and atomic replacement; hot reload updates the website. Save manual code changes first.

This first implementation matches literal host JSX attributes/text against unique DOM elements in the active file. It is not authoritative compiler-generated source mapping: identical signatures elsewhere can still be misleading. Verify the selected file/layer before editing. Ambiguous/repeated matches, custom component internals, cross-parent drops, dynamic styles, ambiguous mixed text and arbitrary event handlers are unsupported. The isolated preview continues to block external navigation; test external destinations in a normal browser. Shared resizing uses inline pixel dimensions, which can override responsive styles. Device-specific Tailwind resizing is available; undo/redo is supported for saved edits in the current file. No preview instrumentation is written into the user's project. The browser test uses a controlled HTML fixture; a full Next.js/Vite project round-trip test is still needed.

## Redesigned visual workspace
The workspace uses the original Studio graphite and blue theme with a unified header containing Canvas, Structure and Code, saved-edit undo/redo and preview/panel controls. Canvas and Structure show Explorer and searchable JSX Layers together; Code dedicates the sidebar to Explorer. Drag the panel dividers (or focus them and use arrow keys) to resize the sidebar, Inspector and Explorer/Layers split. The Inspector has Design and Source tabs, grouped source-backed property controls and Reveal in code.

Canvas includes local route navigation, server state, reload and browser launch, plus framed desktop (1440×900), tablet (768×1024) and mobile (390×844) viewports and fit/zoom controls. Zoom is constrained to the available workbench. Changing routes disables Design until it is explicitly enabled again for the appropriate source file. Undo/redo stores a bounded history for the current open file and uses revision-checked writes; history clears on reopening or changing files. Inspector values write inline JSX in Shared mode and device-specific Tailwind utility classes in a device scope. The real Electron/Vite workspace smoke test runs after building the application and uses isolated temporary data. Component insertion, full Git workspace, settings and infinite-canvas panning remain future milestones.

### Free movement and in-place text editing
Canvas Design mode defaults to **Free move**. Drag a uniquely mapped static or relatively positioned direct JSX child inside its parent. The entire rendered border box is clamped to the parent's visible inner bounds at the current viewport. Snap guides align edges, corners and centers with the parent and sibling elements; hold Option/Alt during a drag to bypass snapping, or Escape to cancel. Choose **Reorder** to change sibling source order instead. Free movement writes revision-checked relative offsets from the original layout slot, preserving normal flow and JSX hierarchy. In supported Flexbox layouts, cross-axis edge/center snaps use `align-self` with a zero offset when a reversible DOM layout trial matches the drop without resizing or moving other elements. Other free moves still use offsets and do not automatically reparent elements or guarantee containment after responsive layout changes. Ambiguous mappings, transformed layouts, oversized children, absolute/fixed/sticky elements and dynamic positioning styles require Code mode. The Inspector exposes X/Y offsets. Double-click a supported static text block to edit it in place, including its inline JSX. Normal clicks and drags on inline words select the entire text block; Option-click (or select the inline element in Layers) to inspect its individual source properties. Select a word or range to apply typography, toggle inline code, or add/remove a link with the floating toolbar. Text alignment applies to the whole block. Command+A selects the whole text block, Enter saves, Shift+Enter inserts a line break, and Escape discards the draft. Existing static inline wrappers, attributes and links are retained for untouched ranges. Deleting a range also deletes its associated markup when no text remains. The editor temporarily renders draft children inside the existing element and restores the original DOM before a revision-checked source write. Dynamic expressions, ambiguous runtime mappings, unsupported inline components, complex nested link/code conversions and concurrent external DOM changes are not fully supported; use Code or the existing segment editor for those cases. The real Electron/Vite integration test verifies mixed text editing, actual source persistence and the updated page.

### Responsive editing
Tailwind 3 and 4 projects automatically scope visual style edits to the selected device: Desktop (1024px and up), Tablet (768px–1023.98px), Mobile (up to 767.98px). Choose Shared to change base styles; existing device overrides continue to take precedence. Dragging, resizing, crop positioning, Inspector layout and whole-block typography respect the scope. Text content, links, JSX order and insertion remain shared; selected-word rich text formatting also remains shared. Switching artboards resets the active scope and clears stale computed Inspector values. Non-Tailwind projects still use shared inline CSS, including supported semantic Flexbox snapping.

To recover older edits that used shared relative offsets, switch to Mobile or Tablet, then choose **Reset shared position offsets in this file** and confirm. This intentionally overrides both axes for matching static relatively positioned elements at the selected breakpoint, including manually authored offsets and previous local offsets on those elements; review the result and use Undo if necessary. It does not change other viewport styles or repair arbitrary fixed widths or complex layouts automatically. Desktop and mobile movement have been tested using actual Tailwind 4 compiled utilities rendered in Electron/Vite; the Next.js starter itself has not been modified. Tailwind 3 transformations are covered by source tests.

### Appearance inspector
The Canvas Design Inspector has separate Appearance, Fill, Stroke and Effects controls. Paint editing stays inside the Inspector (the native Electron website view is not obscured by a renderer popover). Set component opacity, uniform or individual corner radii and overflow. Add or edit a solid fill using the saturation/brightness picker, hue, hex/CSS color and alpha controls. Add layered linear or radial gradients with editable stops and positions, CSS dots/stripes/checker patterns, or image fills with fit, position and tiling. Reorder or remove background layers; the base color is behind the image stack. Paint changes are applied explicitly and participate in source undo/redo. Local image fills and strokes are copied to public/images; originals are preserved.

Stroke uses a CSS border, with weight, solid/dashed/dotted/double styles, color or CSS border-image gradient/pattern/image, image slicing and repeat. CSS border-image does not follow rounded corners and this release supports one native border rather than Figma's arbitrary stroke stacks. Effects include multiple drop/inner shadows, layer blur and background blur. Colors are a built-in palette, not synchronized Figma libraries; unsupported paint values and effects remain source-editable. In Tailwind projects, supported CSS properties respect the current breakpoint.

A video fill is a single native, muted autoplay looping decorative video behind content. Select a static rendered container in Design mode, choose Shared scope, then Add video fill. MP4/WebM files up to 100 MB are copied to public/videos. Replace/Remove operates on the managed video only; removing it leaves its asset and parent positioning/isolation styles intact to avoid disturbing authored code. Video strokes, device-specific video layers, shader/texture effects and arbitrary video compositing are not supported. Image imports support PNG/JPEG/GIF/WebP/AVIF up to 25 MB. The Electron/Vite workspace integration test exercises solid, gradient and pattern fills, local image import, gradient stroke, inner shadow and a Chromium-generated WebM loaded in the rendered page; the source tests also compile Tailwind 4 appearance utilities.
