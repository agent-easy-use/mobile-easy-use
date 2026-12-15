# Retained investigations

Ordinary SDK regression scripts have moved to [ApiDemo tests](../tests/), grouped by current SDK capabilities and executed through `test/e2e/run.mjs`.

`presets/` remains a separate real-App presets smoke check. This smoke check is not automatically run by the E2E suite; historical results do not establish current compatibility.

From the repository root, run `meu exec './fixtures/android/ApiDemo/probe/presets/probe.js#verifyPresets'` in a connected ApiDemo session.
