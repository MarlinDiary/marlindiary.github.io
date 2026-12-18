import { execSync } from 'node:child_process';

/**
 * When the site last changed, for the line in the footer.
 *
 * Taken from the last commit rather than the build clock: re-running a
 * workflow, or rebuilding locally, would otherwise advance the date while
 * nothing had actually changed. A commit date only moves when content does.
 *
 * Commits by a bot are passed over: Dependabot's monthly updates
 * (.github/dependabot.yml) change nothing a reader sees, and would otherwise
 * keep the date current whether anyone is still here or not. That means its
 * own commits, any commit merged by the workflows' bot, and a merged pull
 * request whose subject is still Dependabot's "Bump …".
 *
 * deploy.yml fetches the last 50 commits for this. If none of them is by a
 * person, or the history is shallower, the newest commit is used.
 * Falls back to the build time outside a git checkout.
 */
function lastChanged(): Date {
  try {
    const log = execSync('git log -50 --format=%an%x09%cI%x09%s', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const commits = log.split('\n').map((line) => line.split('\t'));
    const byPerson = commits.find(
      ([author = '', , subject = '']) => !/\[bot\]$/.test(author) && !/^Bump /.test(subject),
    );
    const date = new Date((byPerson ?? commits[0])[1]);
    if (!Number.isNaN(date.valueOf())) return date;
  } catch {
    // Not a git checkout, or git is unavailable.
  }
  return new Date();
}

export const siteUpdated = lastChanged();

/**
 * Month and year only. To the day it reads like a changelog entry and invites
 * the reader to work out how stale the site is; the month is enough to answer
 * the only question being asked, which is whether anyone is still here.
 *
 * Named in Auckland's time, where the site is written, not the build
 * machine's: GitHub's runners keep UTC, which on the morning of the 1st in
 * New Zealand is still the month before.
 */
export const siteUpdatedLabel = new Intl.DateTimeFormat('en-NZ', {
  month: 'long',
  year: 'numeric',
  timeZone: 'Pacific/Auckland',
}).format(siteUpdated);
