# Mobile Native Library Example (Android / OHOS / iOS)

Zero-external-toolchain cross-compilation of a Lin shared library for mobile platforms:

```bash
# Android ARM64 (16KB ELF segment aligned, Bionic libc.so, DT_SONAME)
lin build --target aarch64-android examples/mobile_lib -o libmobile_lib_android.so

# OpenHarmony / HarmonyOS NEXT ARM64 (musl libc.so, DT_SONAME)
lin build --target aarch64-ohos examples/mobile_lib -o libmobile_lib_ohos.so

# iOS ARM64 (Mach-O 64 MH_DYLIB, PLATFORM_IOS, @rpath/libmobile_lib.dylib)
lin build --target aarch64-ios examples/mobile_lib -o libmobile_lib.dylib

# iOS Simulator ARM64 (PLATFORM_IOSSIMULATOR, Ad-hoc signed)
lin build --target aarch64-iossim examples/mobile_lib -o libmobile_lib_sim.dylib
```

Exported C ABI symbols (`lin_mobile_add`, `lin_mobile_platform`) can be loaded directly from Android JNI, OpenHarmony NAPI, or iOS Swift/ObjC frameworks.
