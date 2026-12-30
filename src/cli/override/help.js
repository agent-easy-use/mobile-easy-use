import { callbackSyntax } from '../../help/javascript.js';
import * as info from '../../help/override.js';

const session = 'Use --session <id> from meu session list when multiple sessions are ready.';
const cleanup = `Save overrideId. ${info.cleanup} Run meu override remove <overrideId> in the same session.`;
export const help = `Usage: meu override <action> [options]

Temporarily change behavior in a connected app.

Save overrideId when you install an override. ${info.cleanup}
Leaving an override active can affect later app behavior and results.

Install an override
  method   ${info.method.summary}
  field    ${info.field.summary}
  source   ${info.source.summary}

Example (Android, replace the class and method with your own)
  meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
  Exercise the app, then use the saved overrideId:
  meu override remove <overrideId>

Manage overrides
  list     ${info.list.summary}
  remove   ${info.remove.summary}

For arguments and platform examples, run: meu override <action> --help
${session}`;

const sourceHelp = `Usage: meu override source --file <path> --line <n> [options]

${info.source.summary}
Choose a line after the variable is initialized and before it is used.

Examples
  meu override source --file ./Cart.java --line 42 --values '{"count":0}'
  meu override source --file ./Cart.swift --line 42 --values '{"price":40}'

Options
  --values           Map local variable names to JSON values.
  --value-js         Compute replacements with JavaScript instead of --values.
  --condition        Apply changes only when the callback returns true.
  --early-return     Return a fixed JSON value immediately (Android only).
  --early-return-js  Compute the return value with JavaScript (Android only).

iOS
  ${info.source.ios}
  ${info.source.ownership}

${callbackSyntax}

Save overrideId, trigger the action and verify the effect. Always clean up in the same session.
  meu override remove <overrideId>`;

const actions = {
  method: `Usage: meu override method --class <name> (--method <name> | --selector <selector>) [options]

${info.method.summary}

Android
  meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
  Use the fully qualified Java class name. Use --argument-types with a JSON array to select an overload.

iOS
  meu override method --class Cart --selector='- allowsCount:' --return 0 --filter-js 'export default count => count > 10'
  Use the Objective-C class name and selector, including the instance (-) or class (+) prefix.

Choose --return for a fixed JSON value or --return-js for a callback. ${info.method.returnType}
  --return-js  ${info.method.returnJs}
  --filter-js  ${info.method.filterJs} Example: --filter-js './hooks.js#matches'

${callbackSyntax}

${cleanup}`,
  field: `Usage: meu override field --class <class> --field <field> (--value <JSON> | --value-js <module>)

${info.field.summary} ${info.field.writes}
${info.field.threading}
  meu override field --class com.example.CartSettings --field itemLimit --value 5

Use the fully qualified Java class and static field name.
  --value     Fixed JSON value, e.g. 0, false or '"test"'.
  --value-js  ${info.field.valueJs}
${callbackSyntax}

${cleanup}

${info.field.instances}
Example (iOS): save as ./cart-limit.js and substitute your app's model and property.
  export default async function () {
    const settings = ObjC.classes.CartSettings.sharedSettings();
    const overrideId = await override.field({ instance: settings, property: 'itemLimit' }, 5);
    return { overrideId };
  }

  meu exec ./cart-limit.js
  # Save overrideId. After the operation, even if it fails:
  meu override remove <overrideId>`,
  source: sourceHelp,
  list: `Usage: meu override list [--session <id>]

${info.list.summary}
  meu override list

Read the overrides array. ${info.list.entries}`,
  remove: `Usage: meu override remove <overrideId> [--session <id>]

${info.remove.summary}
  meu override remove <overrideId>

${info.remove.id} Success returns {"ok":true}.`,
};

export function helpFor([action]) {
  if (action === undefined) return help;
  if (!Object.hasOwn(actions, action)) throw new Error('Unknown override action: ' + action + '. Run meu override --help.');
  return actions[action] + '\n' + session;
}
