---
name: meu-presets
description: Write or update reusable JavaScript functions for an Android or iOS project using MEU. Use when an app-specific action or observation should be shared across scripts, probes, or tests.
---

# Write a project preset

1. Identify the platform, the app behavior to expose, and what the caller needs back. Look in `.meu/presets/<platform>/` for an existing feature to extend. Use the project's chosen location if one is given.
2. Consult `meu help js` for the script runtime and platform SDK declarations. When the function needs a UI target, consult `meu help target` and confirm the identifier against the app. Through MCP, request the same topics with the `help` tool.
3. Put related named exports in `<feature>/index.js`. Keep device operations inside the exported functions. Share code using relative imports with explicit file extensions.
4. Describe each export in the adjacent `index.d.ts`. Include parameters, return type, and relevant behavior such as a missing element or a required starting screen. Return serializable values for functions called directly through MEU. If a preset installs a watch or override, clean it up in `finally` or return its ID and document how the caller uses `inspect.stop(watchId)` or `override.remove(overrideId)` in the same session.
5. Give the caller the actual file path and export name. For example, from the project root:

   ```sh
   meu exec './.meu/presets/android/page-state/index.js#inspectPageState'
   ```

   MCP exec accepts the same file reference in `script`; use an absolute path if its working directory differs. Other scripts can import the function relative to their own file. When validating with a device, exercise the export in the intended app state and report what it returned. Otherwise identify the checks you could run locally.
