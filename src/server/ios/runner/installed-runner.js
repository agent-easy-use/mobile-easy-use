import { execFile as execFileCallback } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);

export async function installedRunnerArgs(deviceId, runnerId, appId, directory) {
  const { stdout } = await execFile('xcrun', ['devicectl', 'device', 'info', 'apps', '--device', deviceId,
    '--bundle-id', runnerId, '--timeout', '10', '--json-output', '-']);
  const { apps } = JSON.parse(stdout).result;
  if (!apps.some(app => app.bundleIdentifier === runnerId)) return null;

  const spec = join(directory, 'installed.xctestrun');
  await writeFile(spec, JSON.stringify({
    __xctestrun_metadata__: { FormatVersion: 1 },
    MEUStandaloneRunner: {
      BlueprintName: 'MEUStandaloneRunner',
      ProductModuleName: 'MEUStandaloneRunner',
      IsUITestBundle: true,
      IsXCTRunnerHostedTestBundle: true,
      UseDestinationArtifacts: true,
      TestHostBundleIdentifier: runnerId,
      TestBundleDestinationRelativePath: '__TESTHOST__/PlugIns/MEUStandaloneRunner.xctest',
      UITargetAppBundleIdentifier: appId,
      UseUITargetAppProvidedByTests: true,
      TestingEnvironmentVariables: {},
    },
  }));
  await execFile('plutil', ['-convert', 'xml1', spec]);
  return ['test-without-building', '-xctestrun', spec, '-destination', `platform=iOS,id=${deviceId}`,
    '-only-testing:MEUStandaloneRunner/MEUStandaloneRunner/testServeInputCommands'];
}
