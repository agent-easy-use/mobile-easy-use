# Run and retry

Run tests from the project directory.

## CLI-managed sessions

`meu test` connects once and **closes only the session it creates**. If it reuses an existing session, that session stays open even when tests fail. Use your app ID. Add `--device` only if several devices are available on that platform.

```sh
meu test --dir ./tests --platform android --app com.example.shop
```

Use `--file ./tests/cart.test.js` for one file. Directory mode recursively runs `*.test.js` and `*.test.mjs` in path order, calling each file’s exported `run` once.

Progress and errors go to stderr. stdout ends with a summary such as `3 passed, 0 failed`. Case, file, or cleanup failures produce a nonzero exit code. Hide progress with `--no-progress`.

## Get a detailed report with `meu exec`

In a [connected session](../cli/session/connect.md), open the required starting screen and run this command.

```sh
meu exec ./input-page.test.js#run
```

Check the report in `result` for case and assertion outcomes. Exit code 0 confirms that the script ran successfully. Each case has its own setup and cleanup. Failed setup skips the body. All cleanup hooks run, errors appear by phase in `errors`, and subsequent cases continue. Return to the home screen before retrying.

For iOS, use the same structure with accessibility identifiers. Extract shared actions into a [preset](../presets/).
