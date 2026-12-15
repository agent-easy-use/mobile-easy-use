import { stripVTControlCharacters } from 'node:util';
import { createOutput } from '../output.js';

const output = createOutput(process.stderr, { color: true });

export function showProgress(event) {
  if (event.type === 'describe.start') {
    output.line(`  ${output.style(event.describe, '1')} (${event.total})`);
  } else if (event.type === 'test.end') {
    const mark = event.status === 'passed' ? output.style('✓', '32') : output.style('✗', '31');
    const time = output.style(`(${event.durationMs} ms)`, '2');
    output.line(`    ${mark} ${stripVTControlCharacters(event.test).replace(/\s+/g, ' ')} ${time}`);
    for (const failure of event.errors) {
      const message = failure.message.split('\n').filter(line => !/^\s+at /.test(line)).join('\n      ');
      output.line(`      ${output.style(failure.phase + ': ' + message, '31')}`);
    }
  }
}
