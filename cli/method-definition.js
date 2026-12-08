export function argumentTypes(source) {
  const types = JSON.parse(source);
  if (!Array.isArray(types) || !types.every(t => typeof t === 'string' && t.trim())) throw new Error('Expected an array of argument type names');
  return types;
}

export function methodDefinition(values) {
  if (!values.class?.trim()) throw new Error('--class is required');
  if ((values.method === undefined) === (values.selector === undefined) || !(values.method ?? values.selector)?.trim()) throw new Error('Provide --method or --selector');
  const definition = { className: values.class };
  if (values.method) definition.method = values.method;
  else definition.selector = values.selector;
  if (values['argument-types'] !== undefined) {
    if (!definition.method) throw new Error('--argument-types requires --method');
    definition.argumentTypes = argumentTypes(values['argument-types']);
  }
  return definition;
}
