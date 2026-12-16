# Create a project function

Store reusable actions as ES modules under `.meu/presets/<platform>/<feature>/`. An agent can create them with `meu-presets`. This Android example keeps the input screen IDs in one function.

```js
// .meu/presets/android/input-page/index.js
export function isInputPageVisible() {
  return inspect.ui.isVisible(R.id.api_input_root)
}
```

Declare the signature in `index.d.ts` alongside the module.

```ts
export function isInputPageVisible(): Promise<boolean>
```

Create `check-input.js` at the project root and import the function relative to the script.

```js
import { isInputPageVisible } from './.meu/presets/android/input-page/index.js'

export default async function () {
  return { visible: await isInputPageVisible() }
}
```

Connect to Android ApiDemo, run `meu exec ./check-input.js`, and read `result.visible`. You can also [run a named export directly](./use.md).
