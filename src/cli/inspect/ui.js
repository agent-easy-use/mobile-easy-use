export const uiOptions = {
  target: { type: 'string', multiple: true },
  depth: { type: 'string' },
  space: { type: 'string' },
  'in-window': { type: 'boolean' },
};
export const uiHelp = `meu inspect ui <exists|visible|hidden|focused|enabled> --target <identifier|JSON-path> [--session <id>]
       meu inspect ui tree --target <target> [--depth <0..64, default 3>] [--session <id>]
       meu inspect ui layout --target <target> [--space <local|parent|window|screen>] [--session <id>]
       meu inspect ui screenshot [--target <target> [--in-window]] [--session <id>]
See meu help target for syntax and examples.`;
