#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { access } from 'node:fs/promises';
import { join, resolve as resolvePath } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { IOSSigningError, resolveIOSSigning, signingFailureFromOutput, validateDevelopmentTeam } from './signing.mjs';

const command = fileURLToPath(new URL('./build-runner.sh', import.meta.url));

async function buildRunner(args) {
  await new Promise((resolve, reject) => {
    const child = spawn('/bin/bash', [command, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let tail = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
      process.stderr.write(chunk);
      tail = (tail + chunk.toString()).slice(-65536);
    });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(signingFailureFromOutput(tail) ?? new Error(`Runner preparation failed (${signal ?? code}). See build output.`));
    });
  });
}

export async function configureSigning({ deviceId, appId, runnerPath, developmentTeam, projectTeam }, {
  resolve = resolveIOSSigning, build = buildRunner,
} = {}) {
  if (!deviceId || !appId || !runnerPath) throw new Error('--device, --app and --runner are required');
  if (!/^(?:[0-9a-f]{8}-[0-9a-f]{16}|[0-9a-f]{40})$/i.test(deviceId)) {
    throw new Error('--device must be a physical iOS device UDID');
  }
  validateDevelopmentTeam(developmentTeam);
  validateDevelopmentTeam(projectTeam);
  runnerPath = resolvePath(runnerPath);
  await access(join(runnerPath, 'MEUStandaloneRunner.xcodeproj/project.pbxproj'));
  const signing = await resolve({ hardwareUdid: deviceId, appId, developmentTeam, projectTeam });
  await build(['--device', deviceId, '--team', signing.teamId, '--bundle-id', signing.bundleId, '--runner', runnerPath]);
  await signing.remember();
  return { verified: true, deviceId, teamId: signing.teamId, bundleId: signing.bundleId, source: signing.source };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: {
      device: { type: 'string' }, app: { type: 'string' }, runner: { type: 'string' },
      team: { type: 'string' }, 'project-team': { type: 'string' }, help: { type: 'boolean' },
    } });
    if (values.help) {
      process.stdout.write('Usage: node prepare-signing.mjs --device UDID --app BUNDLE_ID --runner PATH [--project-team TEAM_ID] [--team TEAM_ID]\n');
    } else {
      if (process.platform !== 'darwin') throw new Error('Runner signing requires macOS and Xcode.');
      const result = await configureSigning({ deviceId: values.device, appId: values.app, runnerPath: values.runner,
        developmentTeam: values.team, projectTeam: values['project-team'] });
      process.stdout.write(JSON.stringify(result) + '\n');
    }
  } catch (error) {
    process.stderr.write(JSON.stringify({ error: error.message, ...(error instanceof IOSSigningError ? { code: error.code, developmentTeams: error.developmentTeams } : {}) }) + '\n');
    process.exitCode = 1;
  }
}
