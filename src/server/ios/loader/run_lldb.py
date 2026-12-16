"""Run the loader's LLDB commands without a background event handler."""

import argparse
import tempfile

import lldb


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("-o", dest="commands", action="append", required=True)
    commands = parser.parse_args().commands

    debugger = lldb.SBDebugger.Create()
    try:
        debugger.SetAsync(False)
        with tempfile.TemporaryFile(mode="w+") as stream:
            stream.write("\n".join(commands) + "\nquit\n")
            stream.seek(0)
            debugger.SetInputFile(lldb.SBFile(stream))
            options = lldb.SBCommandInterpreterRunOptions()
            options.SetStopOnError(True)
            # No auto event handler or interpreter thread: attach events are
            # drained by wait_for_process; synchronous Continue owns later stops.
            errors, _, stopped_for_crash = debugger.RunCommandInterpreter(
                False, False, options, 0, False, False
            )
            return 1 if errors or stopped_for_crash else 0
    finally:
        lldb.SBDebugger.Destroy(debugger)


if __name__ == "__main__":
    raise SystemExit(main())
