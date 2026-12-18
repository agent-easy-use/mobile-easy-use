export const connect = {
  summary: 'Open or reuse a session on a debug-ready device with a MEU-enabled app installed.',
  device: 'Optional when one device is available. Use an Android serial or iOS UDID.',
  app: 'Android application ID or iOS bundle ID.',
  result: 'Reconnecting to the same device and app returns the same sessionId and sets reused to true.',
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
