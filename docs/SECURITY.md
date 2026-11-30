# Security and trust
This is an experimental local IDE, not a security-reviewed product.
- Treat opened repositories as untrusted until explicitly trusted. Running npm scripts gives project code user-level access; never auto-run them.
- Use isolated sandboxed renderer, context isolation, no Node integration. Keep privileged IPC limited to selected workspace.
- Realpath-check file boundaries, reject symlink escapes, restrict file types; future harden against TOCTOU, oversized files and sensitive paths. Current picker can select broad directories: select only a project root.
- Never expose IDE preload to preview content. Use a separate sandbox, deny unexpected navigation and downloads.
- Store secrets in OS keychain only when integrations are implemented; never persist tokens in project JSON.
- Source mutation uses revision validation, parser validation and atomic replacement; future add backups and undo.
- No IDE telemetry. Explicit new-project setup downloads and runs official npm generators with a user-data npm cache, and optional npm installation may execute permitted lifecycle scripts. No existing project is automatically executed. Arguments are validated and passed without shell interpolation; an exclusive new directory protects existing projects. Failed setup preserves partial files. Latest generators may change behavior.
