"""Runs inside Xcode's LLDB. All addresses are file addresses, before ASLR."""
import json
import os
import lldb


def check_uuid(module, image):
    uuid = (module.GetUUIDString() or "").replace("-", "").lower()
    if not module.IsValid() or uuid != image["uuid"]:
        raise ValueError("Loaded image UUID mismatch: " + image["dsymPath"])


def in_epilogue(address):
    # SBLineEntry 没有公开的尾声标志访问器。LLDB 只在尾声的第一条行记录
    # 标记 epilogue_begin，因此从当前函数入口检查到断点，覆盖后续行。
    row = address.GetFunction().GetStartAddress()
    while row.GetFileAddress() <= address.GetFileAddress():
        context = row.GetSymbolContext(lldb.eSymbolContextLineEntry)
        if "is_epilogue_begin = TRUE" in str(context):
            return True
        end = context.GetLineEntry().GetEndAddress()
        if not end.IsValid() or end.GetFileAddress() <= row.GetFileAddress():
            raise ValueError("Incomplete breakpoint line table")
        row = end
    return False


def resolve_breakpoint(image, line):
    source = image["source"]
    # 仅创建离线 Target，不启动进程，也不加载依赖库。
    error = lldb.SBError()
    target = lldb.debugger.CreateTarget(image["dsymPath"], None, None, False, error)
    if not target.IsValid():
        raise ValueError(str(error))
    check_uuid(target.GetModuleAtIndex(0), image)

    # 即使关闭 move_to_nearest_code，跳过函数序言仍可能把断点移到下一行。
    bp = target.BreakpointCreateByLocation(lldb.SBFileSpec(source), line, 0, 0, lldb.SBFileSpecList(), False)
    if bp.GetNumLocations() > 1:
        raise ValueError(f"Multiple executable locations at {source}:{line}. Choose a line with a single statement.")
    if not bp.GetNumLocations():
        raise ValueError(f"No executable statement at {source}:{line}. Choose a line that runs code.")
    address = bp.GetLocationAtIndex(0).GetAddress()
    entry = address.GetLineEntry()
    if not address.GetFunction().IsValid() or entry.GetLine() != line:
        raise ValueError(f"No executable statement at {source}:{line}. Choose a line that runs code.")
    if in_epilogue(address):
        raise ValueError(f"Cannot use {source}:{line} at the end of the function. Choose an earlier executable line.")

    return dict(address=hex(address.GetFileAddress()), file=str(entry.GetFileSpec()))


try:
    result = resolve_breakpoint(**json.loads(os.environ["MEU_REQUEST"]))
except ValueError as error:
    result = {"error": str(error)}
print("MEU_RESULT " + json.dumps(result))
