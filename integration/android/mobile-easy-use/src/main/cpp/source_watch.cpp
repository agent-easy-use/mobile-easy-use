#include "debugger.h"
#include <algorithm>
#include <atomic>
#include <condition_variable>
#include <cstring>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

namespace {
constexpr int kAmbiguousLine = -7;
struct Request {
    std::string file, packagePath, methods;
    int line, error = 0;
    OnHit hit;
    OnFinish finish;
    bool waiting = true, installing = false;
    jvmtiEnv* breakpoint = nullptr;
};
using Watch = std::shared_ptr<Request>;
JavaVM* vm;
jvmtiEnv* monitor;
std::mutex mutex;
std::condition_variable installed;
std::vector<Watch> pending;
std::atomic<size_t> waitingCount{0};

// 调用方须持有 mutex。将请求移出等待列表，同步更新 waiting 和供 ClassPrepare 快速检查的计数。
void removePending(const Watch& r) {
    pending.erase(std::remove(pending.begin(), pending.end(), r), pending.end());
    waitingCount.store(pending.size());
    r->waiting = false;
}

// 取得安装权的线程在锁外调用此方法，在 method 的目标源码行设置断点。
// 安装结束后在锁内写回断点句柄或错误码，再唤醒等待安装结果的 source_stop。
void install(const Watch& r, jmethodID method) {
    jvmtiEnv* breakpoint = nullptr;
    char* signature = nullptr;
    int error = monitor->GetMethodName(method, nullptr, &signature, nullptr);
    if (!error) {
        const char* result = std::strchr(signature, ')') + 1;
        error = meu_debug_open(vm, method, result, r->line, r->hit, r->finish, &breakpoint);
    }
    if (signature) monitor->Deallocate(reinterpret_cast<unsigned char*>(signature));
    std::lock_guard<std::mutex> lock(mutex);
    r->error = error;
    r->breakpoint = breakpoint;
    r->installing = false;
    installed.notify_all();
}

template<typename T> struct Table {
    T* data = nullptr;
    ~Table() { if (data) monitor->Deallocate(reinterpret_cast<unsigned char*>(data)); }
};

// 初次扫描和 ClassPrepare 回调都在文件名匹配后调用此方法。先核对类的包名，再查各方法的行号表。
// 一个类内多个方法命中时报歧义。唯一命中时，先在锁内移出等待列表，再在锁外安装。
// 返回 true 表示请求已处理，初次扫描可以结束匹配。
bool inspectClass(jclass cls, const Watch& r) {
    Table<char> owner;
    if (monitor->GetClassSignature(cls, &owner.data, nullptr)) return false;
    const std::string descriptor(owner.data);
    auto slash = descriptor.rfind('/');
    const std::string packagePath = slash == std::string::npos ? "" : descriptor.substr(1, slash - 1);
    if (packagePath != r->packagePath) return false;
    jmethodID candidate = nullptr;
    std::string label;
    Table<jmethodID> methods;
    jint count = 0;
    int error = monitor->GetClassMethods(cls, &count, &methods.data);
    for (int i = 0; !error && i < count; ++i) {
        auto method = methods.data[i];
        Table<jvmtiLineNumberEntry> lines;
        jint size = 0;
        auto e = monitor->GetLineNumberTable(method, &size, &lines.data);
        if (e == JVMTI_ERROR_ABSENT_INFORMATION || e == JVMTI_ERROR_NATIVE_METHOD) continue;
        if (e) { error = e; break; }
        bool match = false;
        for (int j = 0; j < size; ++j) if (lines.data[j].line_number == r->line) { match = true; break; }
        if (!match) continue;
        Table<char> name, sig;
        if ((error = monitor->GetMethodName(method, &name.data, &sig.data, nullptr))) break;
        const std::string next = std::string(owner.data) + "." + name.data + sig.data;
        if (candidate) {
            label += ", " + next;
            error = kAmbiguousLine;
            break;
        }
        candidate = method;
        label = next;
    }
    if (!candidate && !error) return false;
    {
        std::lock_guard<std::mutex> lock(mutex);
        if (!r->waiting) return true;
        removePending(r);
        r->methods = label;
        r->error = error;
        if (error) return true;
        r->installing = true;
    }
    install(r, candidate);
    return true;
}

// 类准备好时，若有等待请求，就在锁内复制同文件的请求；离开内层作用域后释放锁，再检查包名和行号。
void JNICALL prepared(jvmtiEnv*, JNIEnv*, jthread, jclass cls) {
    if (!waitingCount.load()) return;
    Table<char> file;
    if (monitor->GetSourceFileName(cls, &file.data) || !file.data) return;
    std::vector<Watch> matches;
    {
        std::lock_guard<std::mutex> lock(mutex);
        for (const auto& r : pending) if (r->file == file.data) matches.push_back(r);
    }
    for (const auto& r : matches) inspectClass(cls, r);
}
} // namespace

extern "C" {
// Agent 附加到虚拟机时申请读取源文件名和行号表的能力，并启用 ClassPrepare 回调。
// 初始化成功返回 JNI_OK，无法取得 JVMTI 环境或启用监听时返回 JNI_ERR。
JNIEXPORT jint JNICALL Agent_OnAttach(JavaVM* java, char*, void*) {
    vm = java;
    if (vm->GetEnv(reinterpret_cast<void**>(&monitor), JVMTI_VERSION_1_2) != JNI_OK) return JNI_ERR;
    jvmtiCapabilities caps{};
    caps.can_get_source_file_name = caps.can_get_line_numbers = 1;
    jvmtiEventCallbacks events{};
    events.ClassPrepare = prepared;
    if (monitor->AddCapabilities(&caps) || monitor->SetEventCallbacks(&events, sizeof(events)) ||
        monitor->SetEventNotificationMode(JVMTI_ENABLE, JVMTI_EVENT_CLASS_PREPARE, nullptr)) {
        monitor->DisposeEnvironment();
        return JNI_ERR;
    }
    return JNI_OK;
}

// 用源文件名、包名和行号注册断点请求。先加入等待列表，再扫描已准备好的类，
// 这样扫描期间准备好的类也能通过 ClassPrepare 命中。命中后用 hit 和 finish 注册断点回调。
// 返回 0 表示已通过 out 交付 watch 句柄。断点的定位和安装结果由 source_info 或 source_stop 返回。
JNIEXPORT int meu_debug_source_open(const char* file, const char* packageName, int line, OnHit hit, OnFinish finish, Watch** out) {
    JNIEnv* jni;
    if (vm->GetEnv(reinterpret_cast<void**>(&jni), JNI_VERSION_1_6) != JNI_OK) return JVMTI_ERROR_UNATTACHED_THREAD;
    auto r = std::make_shared<Request>();
    r->file = file;
    r->packagePath = packageName;
    std::replace(r->packagePath.begin(), r->packagePath.end(), '.', '/');
    r->line = line;
    r->hit = hit;
    r->finish = finish;
    {
        std::lock_guard<std::mutex> lock(mutex);
        pending.push_back(r);
        waitingCount.store(pending.size());
    }
    Table<jclass> classes;
    jint count = 0;
    int error = monitor->GetLoadedClasses(&count, &classes.data);
    if (error) {
        std::lock_guard<std::mutex> lock(mutex);
        if (r->waiting) {
            removePending(r);
            r->error = error;
        }
    }
    bool searching = true;
    for (int i = 0; i < count; ++i) {
        auto cls = classes.data[i];
        jint status = 0;
        Table<char> source;
        if (searching && !monitor->GetClassStatus(cls, &status) && (status & JVMTI_CLASS_STATUS_PREPARED) &&
            !monitor->GetSourceFileName(cls, &source.data) && source.data && r->file == source.data)
            searching = !inspectClass(cls, r);
        jni->DeleteLocalRef(cls);
    }
    *out = new Watch(r);
    return 0;
}

// 在锁内读取 watch 的当前快照，可重复查询。返回定位或安装错误码，0 表示尚无错误。
// bound 表示断点是否已安装。methods 包含已匹配的方法（有歧义时包含冲突方法），
// 无方法信息时为 nullptr。调用方需用 meu_debug_free 释放非空字符串。
JNIEXPORT int meu_debug_source_info(Watch* watch, int* bound, char** methods) {
    std::lock_guard<std::mutex> lock(mutex);
    const auto& r = *watch;
    *bound = r->breakpoint != nullptr;
    *methods = r->methods.empty() ? nullptr : strdup(r->methods.c_str());
    return r->error;
}

// 取消等待中的请求。若断点正在安装，先等安装完成，再在锁外清除已安装的断点。
// 返回 0 时释放 watch，locationError 和 methods 给出最终定位结果，非空 methods 由调用方释放。
// handle 为空表示无需继续清理，否则调用方须等活动回调退出后再 dispose。清除失败时返回错误码并保留 watch 供重试。
JNIEXPORT int meu_debug_source_stop(Watch* watch, jvmtiEnv** handle, int* locationError, char** methods) {
    auto r = *watch;
    {
        std::unique_lock<std::mutex> lock(mutex);
        if (r->waiting) removePending(r);
        installed.wait(lock, [&] { return !r->installing; });
    }
    if (r->breakpoint) {
        int error = meu_debug_close(r->breakpoint);
        if (error) return error;
    }
    *handle = r->breakpoint;
    *locationError = r->error;
    *methods = r->methods.empty() ? nullptr : strdup(r->methods.c_str());
    delete watch;
    return 0;
}
}
