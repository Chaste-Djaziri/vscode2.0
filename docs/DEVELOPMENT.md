# Development workflow
Use Node 22+, npm and macOS. Run npm install, npm test, npm run build, npm start. For the renderer development server run npm run dev; in a separate terminal run STUDIO_DEV=1 npm start (development CSP may need a narrowly scoped adjustment for Vite HMR; packaged build is the supported starter workflow).
## Repository layout
electron/ main process, preload, AST engine; src/ React UI; examples/ demo JSX; tests/ source engine; docs/ design and roadmap.
## Contribution rules
Keep changes small. Add failing fixture tests before expanding edit capability. Do not rewrite whole source files for visual changes. Avoid generated runtime dependencies in user projects. Record architectural decisions in docs. Verify npm test and npm run build before each milestone.
## Known gaps
No actual dev-server rendering, framework mapping, CSS cascade, undo history, watcher, terminal, Git UI, deployment, animations or registry implementation yet. Structure preview approximates literal JSX only and does not execute user code. No production security review or packaging yet.
