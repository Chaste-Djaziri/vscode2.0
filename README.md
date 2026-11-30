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

Live preview runs the actual Next.js or Vite development server in a separate sandboxed Chromium view. Structure mode remains an AST-only fallback. Runtime DOM selection and mapping are not yet implemented. Explicit new-project setup runs the official generator and optional npm install (including permitted lifecycle scripts); no existing project development server is auto-run. Do not rely on the preview for production fidelity.

## Verification
The source-engine and generator orchestration unit tests passed (11/11). Run npm run test:generators for a separate network-enabled smoke test of both official starter generators (without installing generated dependencies); this test requires npm registry access. and TypeScript/Vite production build succeeded. Electron was upgraded to ^45.5.0 after npm audit flagged older versions; the subsequent install reported zero vulnerabilities. The build reports large Monaco chunks; desktop launch and UI smoke testing are separate checks.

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
