#pragma once
#include <jni.h>
#include <jvmti.h>

using OnHit = void (*)(void*);
using OnFinish = void (*)(void*, int);
extern "C" JNIEXPORT int meu_debug_open(JavaVM*, jmethodID, const char*, int, OnHit, OnFinish, jvmtiEnv**);
extern "C" JNIEXPORT int meu_debug_close(jvmtiEnv*);
