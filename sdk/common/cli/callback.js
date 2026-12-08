export async function loadCallback(source, id, flag) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('--' + flag + ' requires a function expression');
  const module = await Script.load('/meu/' + id + '-' + flag + '.js', 'export default (\n' + source + '\n);');
  if (Object.prototype.toString.call(module.default) !== '[object Function]' || typeof module.default !== 'function') {
    throw new Error('--' + flag + ' must be a synchronous function');
  }
  return module.default;
}
