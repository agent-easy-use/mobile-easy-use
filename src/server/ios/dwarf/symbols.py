"""Runs inside Xcode's LLDB. All addresses are file addresses, before ASLR."""
import json
import os
import lldb


def open_module(image):
    # Let LLDB infer the platform from the Mach-O. Specifying an iOS triple
    # here would exclude simulator binaries with the same arm64 CPU type.
    spec = lldb.SBModuleSpec()
    spec.SetFileSpec(lldb.SBFileSpec(image["path"]))
    module = lldb.SBModule(spec)
    uuid = (module.GetUUIDString() or "").replace("-", "").lower()
    if not module.IsValid() or uuid != image["uuid"]:
        raise ValueError("Loaded image UUID mismatch: " + image["path"])
    return module


def object_files(image):
    # The Mach-O debug map groups symbols by compilation unit. Each group
    # starts with N_SO (source) and N_OSO (object or archive member). LLDB
    # exposes the next sibling index in the source symbol's size field.
    # Jump over the function symbols without opening every .o in the app.
    module = open_module(image)
    count = module.GetNumSymbols()
    i = 0
    while i < count and module.GetSymbolAtIndex(i).GetType() == lldb.eSymbolTypeASTFile:
        i += 1
    rows = []
    while i + 1 < count:
        source = module.GetSymbolAtIndex(i)
        if source.GetType() != lldb.eSymbolTypeSourceFile:
            break
        obj = module.GetSymbolAtIndex(i + 1)
        sibling = source.GetSize()
        if obj.GetType() != lldb.eSymbolTypeObjectFile or not i + 1 < sibling <= count:
            raise ValueError("Invalid debug map: " + image["path"])
        rows.append((source.name, obj.name))
        i = sibling
    return rows


def resolve(action, params):
    if action == "objectFiles":
        return [object_files(image) for image in params["images"]]
    raise ValueError("Unknown symbol query: " + action)


print("MEU_RESULT " + json.dumps(resolve(**json.loads(os.environ["MEU_REQUEST"]))))
