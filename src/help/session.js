export const connect = {
  summary: 'Connect to an installed MEU-enabled app on a device visible to ADB or Xcode.',
  selection: 'MEU automatically selects the only available device on the requested platform.',
  device: 'Android serial or iOS UDID. Required for multiple devices.',
  app: 'Android application ID or iOS bundle ID.',
  result: 'For the same app and device, MEU returns the existing sessionId and sets reused to true.',
  progress: 'Progress goes to stderr; enabled by default on iOS.',
};

export const list = {
  summary: 'List app sessions and their connection state.',
  result: 'Find your app by appId and deviceId. A ready entry has a sessionId; a connecting entry has no ID yet. An empty array means there are no sessions.',
};

export const close = {
  summary: 'Disconnect an app and release its session resources.',
  session: 'Use the sessionId from connect or list. Required when multiple sessions exist. Wait for a pending connection to finish before closing it.',
  result: 'True on close, or false if there is no matching session.',
};
