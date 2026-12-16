import { callbackSyntax } from '../../help/javascript.js';
import * as info from '../../help/override.js';

const session = 'Use --session <id> from meu session list when multiple sessions are ready. Use --port <port> to select the server (default: 48484).';
const cleanup = `Save result.overrideId. ${info.cleanup} Run meu override remove <overrideId> in the same session.`;
const jsGuide = `${callbackSyntax}
Relative paths resolve from your current directory.
For the JavaScript guide, run: meu help js`;

export const help = `Usage: meu override <action> [options]

Temporarily change behavior in a connected app.

Save result.overrideId when you install an override. ${info.cleanup}
Leaving an override active can affect later app behavior and results.

Install an override
  method   ${info.method.summary}
  field    ${info.field.summary}
  source   ${info.source.summary} (Android and iOS)

Example (Android, replace the class and method with your own)
  meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
  Exercise the app, then use the saved result.overrideId:
  meu override remove <overrideId>

Manage overrides
  list     ${info.list.summary}
  remove   ${info.remove.summary}

For arguments and platform examples, run: meu override <action> --help
${session}`;

const sourceHelp = `Usage: meu override source --file <path> --line <n> [options]

${info.source.summary}
${info.source.location}
${info.source.options}

Android
  meu override source --file ./Cart.java --line 42 --values '{"count":0}'

  --values           JSON object mapping local names to replacement values.
  --early-return     JSON return value, e.g. '0' for a number or '"ok"' for a string.
  --condition        Apply only on matching hits, e.g. 'export default ({ get }) => get("count") > 0'.
  --value-js         Alternative to --values. ${info.source.valueJs}
  --early-return-js  Alternative to --early-return. ${info.source.earlyReturnJs}

${jsGuide}

iOS
  meu override source --file ./Cart.m --line 42 --early-return 'price + 1' --condition 'count > 0'

  --values           JSON object mapping locals to LLDB expressions, e.g. '{"count":"limit - 1"}'.
  --early-return     LLDB expression for the return value, compatible with the function's return type.
  --condition        LLDB expression evaluated in the current frame on each hit.

${info.source.registration}
${cleanup}`;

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

${jsGuide}

${cleanup}`,
  field: `Usage: meu override field --class <class> --field <field> (--value <JSON> | --value-js <module>)

${info.field.summary} ${info.field.writes}
${info.field.threading}
  meu override field --class com.example.CartSettings --field itemLimit --value 5

Use the fully qualified Java class and static field name.
  --value     Fixed JSON value, e.g. 0, false or '"test"'.
  --value-js  ${info.field.valueJs}
${jsGuide}

${cleanup}

${info.field.instances}
Example (iOS): save as ./cart-limit.js and substitute your app's model and property.
  export default async function () {
    const settings = ObjC.classes.CartSettings.sharedSettings();
    const overrideId = await override.field({ instance: settings, property: 'itemLimit' }, 5);
    return { overrideId };
  }

  meu exec ./cart-limit.js
  # Save result.overrideId. After the operation, even if it fails:
  meu override remove <overrideId>`,
  source: sourceHelp,
  list: `Usage: meu override list [--session <id>]

${info.list.summary}
  meu override list

result is an array. ${info.list.entries}`,
  remove: `Usage: meu override remove <overrideId> [--session <id>]

${info.remove.summary}
  meu override remove <overrideId>

${info.remove.id} Success returns the removed ID.`,
};

export function helpFor([action]) {
  if (action === undefined) return help;
  if (!Object.hasOwn(actions, action)) throw new Error('Unknown override action: ' + action + '. Run meu override --help.');
  return actions[action] + '\n' + session;
}
