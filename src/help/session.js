export const connect = {
  summary: 'Open or reuse a connection to a MEU-enabled app.',
  device: 'Android device serial, iOS Simulator UDID, or physical iOS CoreDevice ID.',
  app: 'Android application ID or iOS bundle ID.',
  endpoint: 'App address reachable from this computer, e.g. 127.0.0.1:28484. Set up any required device port forwarding first.',
  result: 'Reconnecting to the same device, app, and endpoint returns the same sessionId and sets reused to true.',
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
