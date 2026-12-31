# Troubleshooting iOS source debugging

MEU automatically looks for the build running on your arm64 device or simulator. If a source command fails, start with the message below. Apply only the setting you need, then retry the command.

Save settings in `.meu/config.json` under the directory where you run MEU. For MCP, use the MCP server’s working directory.

## No matching Xcode build {#build}

Check that the installed app and local build match. If necessary, build and install the app again, then reconnect.

MEU searches `~/Library/Developer/Xcode/DerivedData/` and `<projectRootPath>/DerivedData/`. If your build is elsewhere, set `derivedDataPath` to the directory containing `Build/Products`. This replaces the default search locations.

```json
{ "ios": { "debugger": { "derivedDataPath": "ios/DerivedData" } } }
```

## Missing or mismatched symbols {#symbols}

If the original build files are incomplete, rebuild and install the app again. If you already have a matching dSYM, specify it directly. For code in a framework, use that framework’s dSYM from the same build.

```json
{ "ios": { "debugger": { "dsymPaths": ["./symbols/Cart.framework.dSYM"] } } }
```

A nonempty `dsymPaths` list replaces automatic discovery. Paths are relative to the configuration file, so this example uses `.meu/symbols/Cart.framework.dSYM`. Check the paths and build version if MEU cannot read or match the files. Remove the setting to resume automatic discovery.

## Source file not found in the build {#paths}

Check that the file belongs to the running build and the module containing it has loaded. If the build used a different checkout directory, map its path to your local project.

```json
{
  "ios": {
    "debugger": {
      "projectRootPath": "..",
      "sourceMap": { "/build/workspace": "." }
    }
  }
}
```

Here the project root is the parent of the working directory. MEU maps `/build/workspace/src/Cart.swift` to `src/Cart.swift` under that root. The first matching prefix wins.

`projectRootPath` defaults to the working directory. It anchors relative build paths, `derivedDataPath` and `sourceMap` destinations. The command’s `--file` stays relative to the working directory.

## Multiple matches for one file {#ambiguous}

If several modules include the same file, [specify only the target module’s dSYM](#symbols). If that dSYM still contains multiple matches, choose a source file unique to the code you want to test.

## A watch ID but no records {#empty}

A `watchId` confirms registration. Trigger the action in the app, then run `meu inspect current <watchId>`. If `data` is still empty, stop the watch with `meu inspect stop <watchId>`, start a new watch without `--condition-js` and confirm that the installed build runs this line. If records exist but a value is missing, check the snapshot’s `error`.

## A variable is readable but not writable {#read-only}

On iOS, method and function parameters are read-only. Check the [supported types](../cli/override/source.md) and choose an executable line after initialization and before the value is used. If the variable is still unavailable, try rebuilding and installing the app with optimizations disabled.

## An override ID but no visible change {#no-effect}

An `overrideId` confirms registration. Trigger the action, check the condition and see whether the app used the original value earlier. Remove the override with `meu override remove <overrideId>`, then use [inspect source](../cli/inspect/source.md) to verify that the line runs and the variable has the expected value.
