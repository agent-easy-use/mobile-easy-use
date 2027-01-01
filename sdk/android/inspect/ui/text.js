export function isPasswordField(textView, PasswordTransformationMethod) {
  const transformation = textView.getTransformationMethod();
  if (transformation !== null && PasswordTransformationMethod.class.isInstance(transformation)) return true;
  const inputType = Number(textView.getInputType());
  const inputClass = inputType & 0x0f;
  const variation = inputType & 0x0ff0;
  if (inputClass === 0x01 && (variation === 0x80 || variation === 0x90 || variation === 0xe0)) return true;
  return inputClass === 0x02 && variation === 0x10;
}
