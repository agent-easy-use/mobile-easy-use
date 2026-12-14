export const click = {
  summary: 'Tap a control or screen point.',
  result: 'Success means the tap completed. To confirm navigation, wait for a control on the destination screen.',
};

export const longPress = {
  summary: 'Press and hold a control or screen point, for example to open a context menu.',
};

export const input = {
  summary: 'Clear any existing text in the target field, then type the supplied text.',
  text: 'The text to type into the target field. Pass an empty string to clear the field.',
};

export const scroll = {
  summary: 'Swipe within the target region.',
  direction: 'Direction of finger movement. Use up to reveal items farther down a typical list.',
};

export const wait = {
  summary: 'Wait for a control to reach a UI state.',
  result: 'Success means the requested state was observed.',
  state: 'Use exists to check that the control is in the UI tree, or visible to confirm it can be seen. Hidden requires an existing, invisible control. Focused checks input focus. Enabled checks whether the control is enabled.',
  timeout: 'Maximum wait in milliseconds.',
  interval: 'Time between checks in milliseconds.',
  defaultTimeoutMs: 5000,
  defaultIntervalMs: 100,
};
