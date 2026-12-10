---
name: meu-cli
description: Use the local meu CLI to inspect and interact with Android or iOS apps integrated with Mobile Easy Use.
---

# MEU CLI

Run `meu --help` to discover commands. Use `meu <command> --help` for subcommands and options supported by the installed version.

For commands that require a session, use `meu session list` to find the requested device and app, then pass the matching ID with `--session`. If you need to connect first, see `meu session connect --help`.

Read JSON from stdout. Use `result` on success and `error.code` and `error.message` on failure. Connection progress goes to stderr.
