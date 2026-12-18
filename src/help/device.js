const deviceHint = {
  cli: 'Run "meu help device" for device setup.',
  mcp: 'Call help with {"topic":"device"} for device setup.',
};

export const deviceSetupHint = {
  cli: 'If your device is not listed, run "meu help device".',
  mcp: 'If no device is available, call help with {"topic":"device"}.',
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

export const deviceChecks = `  Platform        Command                            Expected state
  Android         adb devices -l                     device
  iOS Simulator   xcrun simctl list devices booted   Booted
  iPhone or iPad  xcrun devicectl list devices       connected`;

export const deviceGuide = `Prepare a device for MEU

Integrate MEU into your app and install it on the target device before connecting.

Android
  Emulator    Start an Android emulator.

  USB         Enable USB debugging in Developer options. Connect the phone
              with a data cable, unlock it and approve the debugging prompt.

  Wi-Fi       On Android 11+, use the same Wi-Fi network. In Developer options,
              enable Wireless debugging and select Pair device with pairing code.
              Run adb pair <ip>:<pairing-port> and enter the code.
              If needed, run adb connect <ip>:<connection-port> using the
              address on the main Wireless debugging screen.

  Verify      adb devices -l
              Look for "device" in the second column. The first is the ID.
              If "unauthorized", approve the prompt on the phone.
              If "offline", reconnect and check again.

iOS Simulator
  Start       Start an iOS simulator, or boot one from the command line:
              xcrun simctl list devices available
              xcrun simctl boot <udid>

  Verify      xcrun simctl list devices booted
              Find the simulator marked "Booted" and copy its UDID.

iPhone or iPad
  USB         Connect the unlocked device to your Mac and trust the Mac.
              Pair it in Xcode and enable Developer Mode on the device.

  Wi-Fi       After pairing, connect both devices to the same Wi-Fi network
              with IPv6 enabled. Unplug USB and check the state again.

  Verify      xcrun devicectl list devices
              Look for "connected" and copy the hardware UDID from Identifier
              without the (UDID) label. If unavailable, unlock the device
              and check its pairing in Xcode.

If only one device is available on the requested platform, MEU selects it
automatically. If several are available, use --device (CLI) or device (MCP)
to select one.`;
