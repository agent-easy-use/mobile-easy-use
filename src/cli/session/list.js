export { listSessions as run } from '../../client/commands/session.js';
export const options = {};
export const help = `Usage: meu session list

List ready sessions. Each entry in sessions contains sessionId, platform, deviceId and appId.
With multiple ready sessions, pass the chosen sessionId as --session <id>.`;
export function params() { return {}; }

export function output(sessions) {
  return {
    sessions: sessions
      .filter(session => session.state === 'ready')
      .map(({ sessionId, platform, deviceId, appId }) => ({ sessionId, platform, deviceId, appId })),
  };
}
