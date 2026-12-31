// All checks in one list, and how they are run.
import os from 'node:os';
import { within } from './browser.mjs';
import { fileChecks } from './files.mjs';
import { storyChecks } from './stories.mjs';
import { visitChecks } from './visits.mjs';

const AT_ONCE = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)));
const LONGEST = 60; // seconds. The slowest check waits for 14
const A_FEW = 10;

// The stories come before the visits: a few of them have to wait for up to 14 seconds.
export const allChecks = site => [...fileChecks(site), ...storyChecks(), ...visitChecks()];
export const idOf = check => `${check.page} · ${check.name}`;

// Runs checks side by side, a few at a time, and gives back [check, problems, seconds] in their order. The problems are
// null when Chrome was gone before the check had an answer.
export async function runAll(checks, browser, site) {
  const results = new Array(checks.length);
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (next < checks.length) {
      const i = next++;
      let problems;
      const began = Date.now();
      try {
        problems = await within(LONGEST * 1000, checks[i].run(browser, site), `no result after ${LONGEST} seconds: the page hangs`);
      } catch (error) { problems = [error.message]; }
      if (browser.stopped && !checks[i].readsFiles) problems = null;
      results[i] = [checks[i], problems, (Date.now() - began) / 1000];
    }
  }));
  return results;
}

// On a busy computer an answer can take too long, and a healthy page turns red by luck. So a few red checks are run
// once more, alone. A fault that is always there is red both times. One that only strikes now and then may not be, so
// what was red only once is given back as well, to be told.
export async function runAndLookAgain(checks, browser, site) {
  const results = await runAll(checks, browser, site);
  const red = results.filter(([check, problems]) => problems && problems.length && !check.readsFiles);
  const luck = [], many = red.length > A_FEW;
  for (const result of many ? [] : red) {
    const [[check, again]] = await runAll([result[0]], browser, site);
    if (!again || again.length) continue;
    luck.push([check, result[1]]);
    result[1] = [];
  }
  return { results, luck, many };
}
