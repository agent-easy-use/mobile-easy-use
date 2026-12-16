# Third-party native component

The `Binaries` directories contain renamed official Frida Gadget binaries: `17.20.0` for physical
iOS devices and `17.9.11` for the iOS Simulator. The adjacent `MobileEasyUse.dylib` binaries are
built from this repository's Objective-C bridge sources and directly load those Gadget runtimes.
Frida source, releases, and license information are available from
<https://github.com/frida/frida>.

## Why the simulator uses Gadget 17.9.11

On the iOS 27.0 arm64 simulator, Gadget 17.20.0 crashes during initialization, before MEU can
load its SDK. Frida's Darwin symbol resolver follows only the first level of library re-exports
when looking up `_exit` through `libSystem`. The simulator exposes `_exit` through several
levels, so the lookup returns a null address and Gadget's exit monitor crashes with
`EXC_BAD_ACCESS`. We reproduced this by loading the official Gadget in a minimal simulator
program independently of the MEU loader. [Upstream issue #3800](https://github.com/frida/frida/issues/3800)

The simulator therefore stays on Gadget 17.9.11. We verified SDK loading, RPC, detach, and
reconnect with the Node host on 17.20.0. Revisit the pin when an official Gadget release
includes the resolver fix and passes those checks on the simulator.
[Upstream fix #1236](https://github.com/frida/frida-gum/pull/1236)
