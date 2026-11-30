# Architecture / ADR-001
## Decision
Electron + React + TypeScript + Vite; Babel AST for parsing and surgical source-range changes; Monaco for code. Electron is selected for bundled Chromium, Node tooling and future Chrome DevTools Protocol integration. Trade-off: larger memory and binary footprint than native macOS shells.

## Boundaries
Main process owns filesystem and future dev-server processes. Renderer owns UI only. Preload exposes narrowly scoped IPC. Source engine parses JSX without evaluating it. Source files are the authoritative model; optional .studio metadata must be removable. Current IDs are revision-specific source offsets.

## Visual edit transaction
Read source and revision -> parse AST -> map selected node -> validate operation -> construct minimal patch -> parse result -> check revision -> atomic write -> re-read. Reject dynamic expressions, stale revisions and unsupported changes. Current filesystem check does not eliminate all external-process race conditions. Future add watcher, diff preview, undo, backups and robust conflict policy.

## Runtime mapping (planned)
Run trusted project dev server only after explicit user action. Render loopback URL in isolated WebContentsView with sandbox, no Node or privileged preload. Instrument development JSX via framework adapter to attach ephemeral file/node metadata to host DOM. Resolve runtime occurrences to source ranges with revision validation. Repeated nodes from loops may share source and require explicit scope selection. Custom components expose registered props and slots; computed CSS must trace to an editable owner. Never rely on undocumented React Fiber fields as the only mapping. Next.js server components and client boundaries require separate adapter tests.

## Styles
Start with literal inline styles. Add CSS rules, CSS modules, Tailwind class conflict resolution, variables, responsive variants. Preserve comments and unrelated code; never regenerate entire arbitrary components.
