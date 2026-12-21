import { deviceSetupHint } from './device.js';

const introduction = 'Use MEU to exercise a scenario in an Android or iOS app, observe what happens, and, when needed, test how the app responds to a change.';

const steps = [
  {
    title: 'Connect',
    purpose: 'Open or reuse a session with your app.',
    cli: [
      'meu session connect --platform <android|ios> --app <app-id> [--device <device-id>]',
      deviceSetupHint,
    ],
    mcp: `Call session.connect with platform and app, or session.list to find existing sessions. ${deviceSetupHint}`,
  },
  {
    title: 'Drive',
    purpose: 'Navigate to the screen you want to test.',
    cli: [
      'meu drive click --target <button-id>',
      'meu drive wait --target <screen-root-id> --state visible',
    ],
    mcp: 'Use drive.click to tap a control, then drive.wait to wait for a control on the destination screen to become visible.',
  },
  {
    title: 'Inspect',
    purpose: 'Observe your app at runtime. For example, read the UI hierarchy or monitor logs, method calls, and source-line hits.',
    cli: [
      'meu inspect ui tree --target <screen-root-id>',
      'To capture logs, start the watch before the action and stop it afterward:',
      'meu inspect log --tag <app-log-tag>',
      'meu inspect stop <watchId>    # use watchId to retrieve the captured logs',
    ],
    mcp: 'Use inspect.ui.tree to read the UI tree, or call inspect.log before an action and inspect.stop afterward to retrieve the logs.',
  },
  {
    title: 'Override (optional)',
    purpose: 'Temporarily change app behavior, then repeat the action to observe the effect.',
    cli: [
      'For example, make an Android boolean method return true:',
      'meu override method --class <class-name> --method <method-name> --return true',
      'meu override remove <overrideId>',
    ],
    mcp: 'Use override.method to change a method’s return value. Save overrideId and pass it to override.remove in the same session after testing.',
  },
];

export function formatWorkflow(surface) {
  const lines = [];
  if (surface === 'mcp') {
    lines.push('The app must have MEU integrated and be installed on the target device. For first-time integration, run "meu integrate --help".', '');
  }
  lines.push('Typical workflow', introduction);
  if (surface === 'cli') lines.push('Replace <...> with values for your device and app.');
  for (const [index, step] of steps.entries()) {
    const heading = (index + 1) + '. ' + step.title + ' — ' + step.purpose;
    if (surface === 'cli') {
      lines.push('', '  ' + heading, ...step.cli.map(line => '     ' + line));
    } else {
      lines.push('', heading + ' ' + step.mcp);
    }
  }
  return lines.join('\n');
}
