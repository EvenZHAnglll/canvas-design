# Repository Guidelines

For tasks that read or edit Canvas documents rather than the extension implementation, start with [docs/ai-agent-guide.md](docs/ai-agent-guide.md). It is the standalone guide for agents working in other projects; keep it accurate when file-format behavior, node references, or screenshot automation changes.

## Project Status & Scope

Canvas Design is a VS Code extension for visually editing JSON Canvas files alongside code and AI agents. The current release is an early MVP (`0.2.1`), with shapes, text, groups, connections, image/file references, nested Canvas previews, an Outliner, and a properties inspector.

Keep the extension identity (`EvenSo.canvas-design`), registered `canvasDesign.*` editor/command IDs, and `canvasDesign` file metadata stable when updating the Canvas Design display name.

Markdown rendering, image cropping, automatic layout, component instance overrides, multiplayer collaboration, and frontend code export are not implemented. Marketplace packaging uses the official `@vscode/vsce` tool. The publisher ID is `EvenSo`, registered by the developer. Upload releases under that publisher. See `docs/publishing.md` for the release workflow.

## Project Structure & Module Organization

- `src/extension.ts`: VS Code custom editor registration, document edits, Webview messaging, resource access, and diagnostics.
- Node context menus use `data-vscode-context` in `src/webview/flow.tsx` and the native `webview/context` contribution. `canvasDesign.copyNodePath` validates the active document URI and node ID before copying `workspace/relative.canvas#node=<encoded-id>` through the VS Code clipboard. Keep references stable across node ordering and group changes; use an absolute file path outside workspace folders.
- `src/file-insertion.ts`, `src/shared/file-drop.ts`, and `src/webview/file-drop.ts`: Explorer file drops and **Add to Current Canvas**. Prepare canonical-path-checked local file references, then commit one versioned `addNodes` operation through the Webview edit session. Preserve viewport drop coordinates, batch undo/redo, active-preview targeting, and the existing file picker workflow.
- `src/shared/`: JSON Canvas validation and operations (`canvas.ts`), versioned edit sessions (`edit-session.ts`), group hierarchy and ordering (`hierarchy.ts`), and path rules (`paths.ts`).
- `src/shared/colors.ts` and `src/webview/color-field.ts`: safe hex/RGBA conversion and compact Details color rows that open floating preset/RGBA pickers. Keep an open picker across document acknowledgements and close it when the inspected node changes. Authored alpha lives in `canvasDesign` as eight-digit hex; standard JSON Canvas `color` stays unchanged.
- `src/webview/main.ts`: header-free DOM editor shell, tools, left Outliner, full-height right Details inspector, and edit-session integration.
- `src/webview/number-field.ts`: Details numeric scrubbing. Preview locally during a drag, commit once on release, and cancel on Escape, pointer cancellation, focus loss, or inspector/document changes.
- `src/webview/flow.tsx`: React and `@xyflow/react` canvas renderer, node interactions, connections, and nested SVG previews; `style.css` contains editor styles.
- `src/webview/flow-nodes.ts`: source-to-renderer node synchronization. Keep explicit dimensions and existing React Flow measurements across preview updates to avoid hiding and remeasuring the whole canvas.
- `src/shared/html.ts` and `src/webview/html-preview.ts`: HTML cards are standard `text` nodes with `canvasDesign.type: "html"`, `html`, and `css`, plus fallback `text`. Render allowlisted static fragments in isolated Shadow DOM; preserve raw source, filter active content and resource URLs, and keep the Webview CSP unchanged. PNG export rasterizes live HTML previews before cloning, including nested SVG previews.
- `src/webview/screenshot.ts` and `src/shared/screenshot.ts`: actual-DOM PNG export and bounded full-canvas dimensions. Keep the offscreen positioning on a wrapper, preserve SVG descendant styles, and exclude editor controls without changing the live viewport.
- `src/screenshot.ts` and `src/screenshot-bridge.ts`: versioned Webview capture requests, PNG validation, and a local workspace file queue for terminal agents. `scripts/capture-canvas.mjs` requests a PNG and returns its path; it is included in the VSIX. See `docs/screenshots.md` for the protocol.
- `src/screenshot-command.ts`: shell-safe commands using the installed extension's absolute script path and the Canvas's workspace. Expose them with **Copy AI Screenshot Command** so other projects do not need this repository.
- `tests/`: Node.js unit and mocked-extension tests, the VS Code mock, and real VS Code integration tests.
- `scripts/`: esbuild build/watch automation, offline local VSIX packaging, Node.js test runner, and VS Code integration runner.
- `scripts/validate-package.mjs`: PNG icon size and dimension checks shared by the local packer and official prepublish hook. Keep the icon at least 128 × 128, square, and at most 1,024,000 bytes.
- `THIRD_PARTY_NOTICES.txt`: committed copyright and license texts for bundled runtime dependencies; generated by `scripts/third-party-notices.mjs` and included in the VSIX.
- `.vscodeignore`: allowlist for official Marketplace packages. Include the three runtime bundles, screenshot CLI, `docs/ai-agent-guide.md`, and release/license documents; exclude development files, source maps, examples, and generated reference images. Keep the agent guide in the local packer's file list too.
- `CHANGELOG.md`: user-facing release history, included in both local and Marketplace packages.
- `examples/`: empty and prototype `.canvas` files, nested components, and image assets for development and integration tests.
- `media/`: shipped extension assets, including the AI-generated Canvas Design PNG icon. Include the icon in both local and Marketplace VSIX packages.
- `output/imagegen/`: generated UI comparison images and generation prompts; these are reference artifacts, not extension runtime assets. The shipped icon is in `media/`.
- `docs/design.md`: architecture and file-format conventions; `README.md`: setup, usage, and current limitations.
- `docs/ai-agent-guide.md`: standalone agent-facing guide for locating, reading, editing, and screenshot-verifying Canvas documents, with cross-project instructions and retrieval options. Ship it in both VSIX packaging paths. `llms.txt` is the repository's public agent documentation index, not a guarantee that clients automatically load instructions.
- `.vscode/`: extension-host launch configuration, build task, and default `.canvas` editor association; `examples/.vscode/` sets the same association for the development workspace.
- `dist/`, `.test-build/`, `node_modules/`, and `logs/`: generated bundles, temporary test output, dependencies, and local diagnostics; do not commit generated output.
- `.canvas-design/screenshots/`: ignored local screenshots and transient automation requests/results within a target workspace.

Keep reusable automation in `scripts/`. Update this guide and relevant documentation when adding directories, workflows, or changing architecture.

For every Marketplace release, follow `docs/publishing.md` as the canonical release SOP. Complete the source, package, authentication, upload, verification, and release-record steps in order. Keep the tested VSIX and its checksum unchanged through upload, and associate the release tag with the recorded source commit.

## Build, Test, and Development Commands

Run commands from the repository root. Prerequisites: Node.js 22+, pnpm 10+, and VS Code 1.95+ for extension development.

| Command                    | Purpose                                                                                                                                                                                                               |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`             | Install dependencies using `pnpm-lock.yaml`; `pnpm-workspace.yaml` permits esbuild's dependency build script.                                                                                                         |
| `pnpm build`               | Run `scripts/build.mjs` to bundle the extension and Webview, including CSS and source maps, into `dist/`.                                                                                                             |
| `pnpm package`             | Build and run `scripts/package.mjs` to generate `dist/canvas-design-<version>.vsix` for local installation. Requires the system `zip` CLI; no network access is needed after dependencies are installed.              |
| `pnpm package:marketplace` | Build, regenerate dependency notices, and package `dist/canvas-design-<version>.vsix` using official `vsce` validation. Use this artifact for Marketplace uploads. Replaces any local package with the same filename. |
| `pnpm validate:package`    | Validate PNG icon dimensions and the Marketplace file size limit before packaging.                                                                                                                                    |
| `pnpm licenses:generate`   | Regenerate `THIRD_PARTY_NOTICES.txt` from production source maps after `pnpm build`. Packaging also regenerates and includes this file.                                                                               |
| `pnpm watch`               | Run the build script in watch mode.                                                                                                                                                                                   |
| `pnpm typecheck`           | Check source and tests with strict TypeScript; emit no files.                                                                                                                                                         |
| `pnpm test`                | Run `scripts/test.mjs`: bundle `tests/*.test.ts` with esbuild, run Node.js tests with a mocked VS Code API, and remove `.test-build/`.                                                                                |
| `pnpm test:integration`    | Build and run `scripts/integration.mjs` in a real VS Code extension host. On Linux it reruns itself under `xvfb-run`, so no window opens on your desktop. It fails when no test prints a `PASS` line.                 |
| `pnpm test:browser`        | Run `tests/html-preview.browser.ts` in headless Chrome/Chromium with a temporary profile and private debugging pipe. Detection tries Google Chrome first. Set `CHROME_EXECUTABLE` to override it.                     |
| `pnpm check`               | Run type checking, unit/mocked-extension tests, and build, in that order. Excludes formatting and real VS Code integration tests.                                                                                     |
| `pnpm format`              | Format the source, tests, scripts, docs, VS Code configuration, README, package manifest, and TypeScript configuration with Prettier.                                                                                 |
| `pnpm format:check`        | Check formatting for the same paths without rewriting files.                                                                                                                                                          |

Open this directory in VS Code and press **F5** with **Run Canvas Design** selected. The launch configuration builds first and opens `examples/` in an extension development window. Open `prototype.canvas` to exercise the editor. After code changes, rebuild (or use `pnpm watch`) and reload the development window.

For normal VS Code windows, install the generated VSIX using **Extensions: Install from VSIX…** or `code --install-extension dist/canvas-design-0.2.1.vsix --force`, then reload the window. Default editor resolution relies on the installed extension's `customEditors` contribution (`priority: default`) and any `workbench.editorAssociations` overrides. Keep explicit JSON source opening available.

Browser tests require Chrome/Chromium and use `CHROME_EXECUTABLE` to override detection. Set `CANVAS_BROWSER_QA_PATH` to retain a PNG of the editor after the HTML regression checks.

Marketplace uploads require a Microsoft account and ownership of the manifest's Publisher ID. Release 0.2.0 is published; 0.2.1 adds the bundled AI agent guide. Use CLI publishing with a verified VSIX, or Update in the existing Marketplace entry; see docs/publishing.md. `@vscode/vsce` is a development-only dependency and is not included in the extension. Its optional signing postinstall script is disabled because packaging and Marketplace uploads do not require local signing. `vscode:prepublish` rebuilds and regenerates third-party notices so official packaging includes current license texts.

Integration tests need a VS Code app binary. The runner looks in the default macOS app and in `/usr/share/code/code`, `/opt/visual-studio-code/code` and the snap on Linux. It never uses the `code` command, because that command exits before the tests run. Set `VSCODE_EXECUTABLE` to the app binary to override detection. On Linux the runner starts VS Code on an `xvfb-run` display, removes `WAYLAND_DISPLAY` and `XDG_SESSION_TYPE`, and passes `--ozone-platform=x11`. A test window on the desktop can show itself and read your real clipboard. Without `xvfb-run` the runner refuses to start; set `CANVAS_INTEGRATION_DESKTOP=1` to run on the desktop anyway. It uses a temporary profile, extensions directory, and copy of `examples/`, stops the run after 90 seconds, and fails when VS Code exits without a `PASS` line. Example: `pnpm test:integration`.

## Coding Style & Naming Conventions

- Use strict TypeScript for application code, TSX for React components, and ESM `.mjs` for development scripts.
- Follow `.editorconfig` and `.prettierrc.json`: UTF-8, LF line endings, two-space indentation, final newlines, single quotes, trailing commas, and a 100-column Prettier print width.
- Use descriptive filenames, camelCase functions and variables, and PascalCase types and React components. Keep modules small and focused.
- Keep shared data logic independent of VS Code and browser APIs so it can be tested directly.
- Prettier and TypeScript are configured; no separate lint command is currently defined.
- Keep README.md concise and reader-facing: purpose, features, installation, usage, limitations, contributions, and license. Keep agent instructions, detailed commands, and repository conventions in this file.

## Dependency Licenses

- Keep the project's MIT license separate from third-party licenses. Preserve upstream copyright notices, license conditions, and disclaimers in distributed bundles and packages.
- After dependency or bundling changes, run `pnpm build && pnpm licenses:generate`, review and commit `THIRD_PARTY_NOTICES.txt`, and check that the VSIX contains it. The generator reads all three production source maps, so build first; do not hand-edit the generated texts.
- The current bundled packages use MIT, ISC, and BSD-3-Clause. The BSD-3-Clause terms also prohibit implying author or contributor endorsement without permission. Recheck licenses when adding or updating dependencies.
- Direct build/type dependencies use MIT, except TypeScript (Apache-2.0). They are not bundled in the current extension; recheck their distribution obligations if shipping those tools or copying their code.
- Confirm rights and attribution requirements for any added images, fonts, icons, or other non-code assets; npm package notices do not establish those rights.

## Canvas & Editor Invariants

- Preserve JSON Canvas 1.0 standard nodes (`text`, `file`, `link`, `group`) and edges, stable IDs, and unknown root/node/edge/extension fields. Put editor-specific visual and hierarchy metadata under `canvasDesign`.
- Keep VS Code's text document as the source of truth. Apply visual edits through `WorkspaceEdit`, preserving save, undo, and redo behavior.
- Use the versioned edit protocol and `EditSession`; reject stale operations rather than overwrite newer source or AI edits. Invalid JSON must remain recoverable through the source editor and must not be replaced by visual edits.
- Preserve source indentation, line endings, and final-newline conventions when serializing Canvas edits.
- Keep group hierarchy acyclic, preserve absolute coordinates when changing membership, and maintain node-array order as visual stacking order. Group deletion removes descendants and incident edges.
- Keep nested Canvas references as file references instead of copying their contents into the parent. Detect cycles, cap expansion at four levels, and open the child file for editing. File `subpath` is preserved but not expanded.
- Use VS Code theme variables for editor UI, inputs, and viewport helpers, including dark and high-contrast themes. Preserve authored node and image colors when the host theme changes. Keep Outliner and Details in separate left and right sidebars.

## Testing Guidelines

- Use `node:test` and `node:assert/strict` in `tests/<feature>.test.ts`; `scripts/test.mjs` discovers these files automatically.
- Cover new behavior and bug regressions in the appropriate format, edit-session, hierarchy, path, or extension suite. Use descriptive behavior-based test names. No coverage threshold is configured.
- Extension tests use `tests/vscode-mock.ts`; passing these tests does not establish actual Webview rendering or desktop interaction behavior.
- Run `pnpm check` for application changes. Run real integration tests for changes affecting extension activation, Webview initialization, resource rendering, or source/preview synchronization when VS Code is available.
- To validate the packaged extension in a separate project, run `pnpm package`, then `CANVAS_INTEGRATION_VSIX=dist/canvas-design-0.2.1.vsix pnpm test:integration`. This optional mode requires `unzip`, extracts the VSIX into the temporary test area, and launches that package's contents instead of the source checkout.
- `tests/vscode.integration.ts` checks mounting the prototype, nested Canvas and image rendering, PNG export (including nonblank pixels), terminal screenshot requests, source/preview switching, external document edits, and invalid-JSON recovery. Set `CANVAS_SCREENSHOT_QA_PATH` to retain a test PNG for visual inspection. Manually verify drag/resize, connections, Outliner interactions, and inspector changes for affected UI behavior.
- Report checks performed and any unavailable integration or manual validation. Documentation-only changes need relevant content and formatting checks, without rerunning unrelated application tests.

## Commit & Pull Request Guidelines

Use concise, imperative subjects, such as `Add group hierarchy regression coverage`, and keep commits focused. Do not assume Git metadata or a configured remote is available in this workspace.

Pull requests should describe the change, its purpose, and validation performed. Link relevant issues when available and include screenshots for visual changes. Call out new dependencies or configuration requirements.

## Security & Configuration

- Keep credentials, tokens, and private data out of source files, fixtures, and logs. Provide placeholder configuration examples and document any new environment variables.
- Resolve file references relative to the current Canvas first, then workspace roots. Restrict resource access to the current Canvas directory or opened workspace roots, including canonical-path checks to prevent symlink escapes.
- Preserve Webview content-security restrictions and use VS Code Webview resource URIs for local assets. Treat Canvas contents and extension metadata as untrusted input.
- Screenshot export may fetch only the Webview's already-authorized local resource origin. Keep terminal requests and generated outputs inside the requesting workspace after canonical-path checks; reject stale captures and never follow pre-existing output symlinks.
- Avoid modifying generated bundles directly; change source files and rebuild. Avoid committing local logs, temporary test profiles, or packaged `.vsix` files.
