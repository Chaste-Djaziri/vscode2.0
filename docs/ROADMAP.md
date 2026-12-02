# Roadmap

## Component catalog
All eight catalog stages are available in the Components panel: 97 editable JSX presets. See [Editable component library](COMPONENT_LIBRARY.md) for categories, usage, and how to maintain the smaller catalog files.

## 0.1 — Foundation (seeded)
Desktop shell, local workspace, Monaco, Babel parser, static structure canvas, literal text/style patches, tests. Dependency install, 10 unit tests and production build verified. Desktop runtime and UI smoke tests pending.
### Startup workflow
Dedicated welcome screen, recent projects, native destination selection, official Vite and Next.js generators, framework configuration, real-time CLI output, optional dependency installation and Git initialization, and automatic editor transition. Dev-server execution remains explicit.
## 0.2 — Real live canvas
Implemented: trusted dev-server lifecycle, separate sandboxed Chromium preview, active-file literal DOM matching, hit testing, selection overlays, Design/Interact modes, computed style inspector, safe direct-sibling drag reorder, pixel resizing and error console. Chromium smoke test passes. Remaining: authoritative compiler-generated mapping for Vite and Next.js; full framework round-trip and responsive editing tests.
## 0.3 — Safe bidirectional editing
File watcher, stable source mapping, external conflict handling, transaction history, undo/redo, diff review, element insertion/deletion, cross-parent movement with semantic checks, imports, component palette, responsive CSS and Tailwind. Direct sibling reorder and pixel resize are already implemented with revision checks.
## 0.4 — MVP
Next.js/Vite project creation, pages, assets, reusable sections, component registry, design tokens, responsive controls, local build, Git diff and commit. End-to-end test: visually build a responsive landing page that runs without the IDE.
## 0.5 — Creative motion
Timeline, keyframes, easing, CSS and Motion adapters, scroll effects, reduced-motion support. No GSAP integration unless licensing is reviewed.
## 0.6 — Ecosystem
shadcn registry, variants, slots, reusable templates, shaders, 3D, plugin API, optional GitHub/Vercel integrations with explicit authorization.
## 1.0 — Full personal product
Robust arbitrary React support within documented editability limits, accessibility, keyboard commands, terminal, Git branches, multi-project sessions, crash recovery, performance, local packaging. Later: backend/data binding and other frameworks.
Each rollout requires tests, documented limitations and a working demo. Versions are targets, not claims of completed work.
