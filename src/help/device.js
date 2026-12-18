export const deviceHint = {
  cli: 'Run "meu help device" for device setup.',
  mcp: 'Call help with {"topic":"device"} for device setup.',
};

export function guideDeviceError(response, surface) {
  const { error } = response;
  if (error?.code === 'MULTIPLE_DEVICES') {
    const option = surface === 'cli' ? '--device' : 'device';
    return { ...response, error: { ...error, message: error.message + ' Specify ' + option + ' to select one.' } };
  }
  if (error?.code !== 'DEVICE_UNAVAILABLE') return response;
  return { ...response, error: { ...error, message: error.message.trimEnd() + '\n' + deviceHint[surface] } };
}

export const deviceGuide = `Prepare a device for MEU

Install the app with MEU integrated. Run the commands below on the computer
hosting MEU. Replace angle-bracket placeholders with your own values.
MEU starts or reuses the app. Device pairing and authorization happen outside MEU.

Android
  Emulator    Start an AVD in Android Studio's Device Manager.
  USB         Enable USB debugging, unlock the phone and approve the computer.
  Wi-Fi       On Android 11+, use the same Wi-Fi network. In Developer options,
              enable Wireless debugging and choose Pair device with pairing code.
              Run adb pair <ip>:<pairing-port> and enter the code at the prompt.
              If the device does not appear automatically, run
              adb connect <ip>:<connection-port> using the address on the main
              Wireless debugging screen. The two ports can differ.

  Verify      adb devices -l
              Use the first column of a row in state "device" as the device ID.
              For "unauthorized", approve debugging on the phone. For "offline",
              reconnect and check the device list again.
              adb -s <device-id> get-state
              Expected output: device.

iOS Simulator
  Start       Open Simulator, or find the UDID and boot a stopped simulator:
              xcrun simctl list devices available
              xcrun simctl boot <simulator-udid>
  Verify      xcrun simctl list devices booted
              Use the booted simulator UDID.

iPhone or iPad
  USB         Pair with Xcode, trust the Mac and enable Developer Mode.
              Install a development-signed app that allows LLDB attachment.
              Configure development signing for the XCTest Runner on this device.
  Wi-Fi       After pairing, enable network debugging in Xcode if required.
              Keep both devices on the same Wi-Fi network with IPv6 enabled.
  Verify      xcrun devicectl list devices
              xcrun devicectl device info details --device <udid>
              Use the connected device’s hardware UDID. If unavailable, unlock it
              and check pairing, Developer Mode and connectivity in Xcode.

If LLDB cannot attach, check the app's debug entitlement and detach any other
debugger. If the Runner fails to install, check its signing and device profile.`;
