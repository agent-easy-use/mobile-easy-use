import Java from 'frida-java-bridge';

function resolveResource(type, name) {
  let resourceId;
  Java.performNow(() => {
    const application = Java.use('android.app.ActivityThread').currentApplication();
    if (!application) {
      throw new Error('Application is unavailable');
    }
    const packageName = application.getPackageName().toString();
    resourceId = Number(application.getResources().getIdentifier(name, type, packageName));
  });
  return resourceId;
}

export function resolveResourceName(name) {
  const match = /^(android\.)?R\.id\.(\w+)$/.exec(name);
  if (!match) throw new Error('Expected R.id.<name> or android.R.id.<name>');
  const id = resolveResource('id', match[1] ? `android:id/${match[2]}` : match[2]);
  if (!id) throw new Error('Android resource not found: ' + name);
  return id;
}

function createResourceClass() {
  return new Proxy(Object.create(null), {
    get(_target, type) {
      if (typeof type !== 'string') {
        return undefined;
      }
      return new Proxy(Object.create(null), {
        get(_resourceType, name) {
          return typeof name === 'string' ? resolveResource(type, name) : undefined;
        },
      });
    },
  });
}

export const R = createResourceClass();
