import ObjC from 'frida-objc-bridge';
import { prepareScalarWrite, stackSlot } from './scalar.js';
import { assignString } from './swift-string.js';

const foundation = ['NSString *', 'NSNumber *', 'NSArray *', 'NSDictionary *'];
const utf8 = 4; // NSUTF8StringEncoding
const fragmentsAllowed = 4; // NSJSONReadingFragmentsAllowed
let storeStrong;

// NSJSONSerialization creates real Foundation objects, including CFBoolean
// for JSON booleans. Top-level null means nil, nested null means NSNull.
function serialize(type, value) {
  if (value === null && type !== 'Swift::String') return null;
  const valid = type === 'NSNumber *' ? typeof value === 'boolean' || Number.isFinite(value)
    : type === 'NSArray *' ? Array.isArray(value)
    : type === 'NSDictionary *' ? value !== null && typeof value === 'object' && !Array.isArray(value)
    : typeof value === 'string';
  if (!valid) throw new TypeError('Unsupported value for ' + type);
  const json = JSON.stringify(value, (_, item) => {
    if (item === null || ['boolean', 'string'].includes(typeof item) || Number.isFinite(item)
      || Array.isArray(item) || (typeof item === 'object' && Object.getPrototypeOf(item) === Object.prototype)) return item;
    throw new TypeError('Expected JSON values for ' + type);
  });
  // A custom toJSON method must not turn a collection into the wrong class.
  if ((type === 'NSDictionary *' && json[0] !== '{') || (type === 'NSArray *' && json[0] !== '[')) {
    throw new TypeError('Unsupported JSON representation for ' + type);
  }
  return json;
}

function assign(address, type, json) {
  const pool = ObjC.classes.NSAutoreleasePool.alloc().init();
  try {
    let object = null;
    if (json !== null) {
      const data = ObjC.classes.NSString.stringWithUTF8String_(Memory.allocUtf8String(json)).dataUsingEncoding_(utf8);
      object = ObjC.classes.NSJSONSerialization.JSONObjectWithData_options_error_(data, fragmentsAllowed, NULL);
      if (!object) throw new Error('Invalid Foundation JSON value');
    }
    if (type.startsWith('Swift::')) return assignString(address, object, type.endsWith('?'));
    // The available debug information cannot reliably distinguish ARC ownership.
    // Treat supported Objective-C locals as strong. Writing weak or
    // unsafe_unretained references is unsupported.
    storeStrong ??= new NativeFunction(Module.getGlobalExportByName('objc_storeStrong'), 'void', ['pointer', 'pointer']);
    storeStrong(address, object?.handle ?? NULL);
  } finally {
    pool.drain();
  }
}

// Parameters are read-only. Plain scalars can use a direct stack slot or
// a supported integer register. Swift strings, optionals and Objective-C
// objects require a direct stack slot in an unoptimized build.
export function prepareWrite({ variables, language, optimized }, name, replacement) {
  if (!Object.hasOwn(variables, name)) throw new Error(`Unknown local: ${name}. Check the name and scope at this line.`);
  const variable = variables[name];
  if (variable.parameter) throw new Error('Cannot override a parameter: ' + name);
  const type = variable.type?.replace(/^Foundation::(?:\w+::)?/, '');
  const swiftString = type === 'Swift::String' || type === 'Swift::String?';
  const optional = type?.startsWith('Swift::') && type.endsWith('?');
  const foundationObject = foundation.includes(type);
  if (!swiftString && !optional && !foundationObject) return prepareScalarWrite(variable, name, replacement);

  // String, Optional and Foundation writes depend on the source language and ABI.
  const eligible = foundationObject ? ['objc', 'objc_plus_plus'].includes(language) : language === 'swift';
  const slot = stackSlot(variable);
  if (!eligible) throw new Error(`Cannot modify '${name}' with type ${type} in this language.`);
  if (optimized !== false) {
    throw new Error(`Cannot modify '${name}' in this build. Try a debug build without optimizations.`);
  }
  if (!slot) throw new Error(`Cannot modify '${name}' here. Try another line after initialization.`);
  if (optional && !swiftString) return prepareScalarWrite(variable, name, replacement);

  const dynamic = typeof replacement === 'function';
  const constant = dynamic ? undefined : serialize(type, replacement);
  return (context, get) => {
    const json = dynamic ? serialize(type, replacement({ get })) : constant;
    assign(slot(context), type, json);
  };
}
