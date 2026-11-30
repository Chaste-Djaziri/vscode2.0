# MVP rollout and acceptance
0.1 acceptance: application opens; demo loads; plain text and inline style changes patch source; unsupported dynamic values are rejected; stale revisions fail; manual source saving works.
0.2 acceptance: open a trusted Vite project, explicitly run its dev server, render actual React in isolated Chromium, click a DOM element, resolve correct source, patch and hot reload. Next.js fixture passes independently.
0.3 acceptance: undo and redo across files; external edits do not get silently overwritten; insert/reorder/remove supported nodes; breakpoint styles are emitted as real CSS; diff visible before risky modifications.
0.4 acceptance: create an independent React/Next.js site, design a responsive landing page, use reusable components, run production build outside the IDE; verify keyboard/accessibility basics. Git integration is local by default. Remote publishing is optional, not needed for this private learning project.
## Test gates
Unit tests for AST mutations and errors; fixture tests for comments, spreads, loops, nested components and stale IDs; integration tests for IPC and file boundaries; end-to-end Electron tests for preview/source round trips. Do not mark a feature complete merely because UI controls exist.
