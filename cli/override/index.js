export const method = 'execCommand';
export const allowPositionals = true;
const methodFlags = ['method', 'selector', 'argument-types', 'return', 'return-js', 'filter-js'];
const fieldFlags = ['field', 'value', 'value-js'];
export const options = Object.fromEntries(['session', 'class', ...methodFlags, ...fieldFlags].map(key => [key, { type: 'string' }]));
export const help = `Usage: meu override method --class <name> (--method <name> [--argument-types <JSON-array>] | --selector <selector>)
           (--return <JSON> | --return-js <sync-function>) [--filter-js <sync-function>] [--session <id>]
       meu override field --class <Android-class> --field <name> (--value <JSON> | --value-js <sync-function>) [--session <id>]
       meu override list [--session <id>]
       meu override remove <overrideId> [--session <id>]`;

export function params(values, positionals) {
  const [action, overrideId] = positionals;
  const command = { name: 'override', action };
  if (values.session !== undefined && !values.session.trim()) throw new Error('--session must not be empty');
  if (action === 'method' && positionals.length === 1) {
    if (fieldFlags.some(key => values[key] !== undefined)) throw new Error('Field options require override field');
    if (!values.class?.trim()) throw new Error('--class is required');
    if ((values.method === undefined) === (values.selector === undefined) || !(values.method ?? values.selector)?.trim()) throw new Error('Provide --method or --selector');
    const definition = { className: values.class };
    if (values.method) definition.method = values.method;
    else definition.selector = values.selector;
    if (values['argument-types'] !== undefined) {
      if (!definition.method) throw new Error('--argument-types requires --method');
      const types = JSON.parse(values['argument-types']);
      if (!Array.isArray(types) || !types.every(t => typeof t === 'string' && t.trim())) throw new Error('Expected an array of argument type names');
      definition.argumentTypes = types;
    }
    command.definition = definition;
    if ((values.return === undefined) === (values['return-js'] === undefined)) throw new Error('Provide exactly one of --return and --return-js');
    if (values.return !== undefined) command.returnValue = JSON.parse(values.return);
    else command.returnJs = values['return-js'];
    if (values['filter-js'] !== undefined) command.filterJs = values['filter-js'];
  } else if (action === 'field' && positionals.length === 1) {
    if (methodFlags.some(key => values[key] !== undefined)) throw new Error('Method options require override method');
    if (!values.class?.trim() || !values.field?.trim()) throw new Error('--class and --field are required');
    if ((values.value === undefined) === (values['value-js'] === undefined)) throw new Error('Provide exactly one of --value and --value-js');
    command.definition = { className: values.class, field: values.field };
    if (values.value !== undefined) command.value = JSON.parse(values.value);
    else command.valueJs = values['value-js'];
  } else {
    if (['class', ...methodFlags, ...fieldFlags].some(key => values[key] !== undefined)) throw new Error(help);
    if (action === 'remove' && positionals.length === 2 && overrideId.trim()) command.overrideId = overrideId;
    else if (action !== 'list' || positionals.length !== 1) throw new Error(help);
  }
  return { sessionId: values.session, command };
}
