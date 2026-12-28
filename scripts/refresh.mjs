import { readFile, writeFile } from 'node:fs/promises';
import { contributionSnake, publicContributionDays } from './contribution-snake.mjs';
import { telemetry } from './telemetry.mjs';

const root = new URL('../', import.meta.url);
const date = new Date().toISOString().slice(0, 10);
const readmeUrl = new URL('README.md', root);
const readme = await readFile(readmeUrl, 'utf8');

function replaceSection(text, section, contents) {
  const marker = new RegExp('<!-- ' + section + ':start -->[\\s\\S]*?<!-- ' + section + ':end -->', 'g');
  if ([...text.matchAll(marker)].length !== 1) throw new Error('Expected one ' + section + ' section');
  return text.replace(marker, '<!-- ' + section + ':start -->\n' + contents + '\n<!-- ' + section + ':end -->');
}

async function fetchPractice() {
  const response = await fetch('https://leetcode.com/graphql/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer:'https://leetcode.com/u/connor0595/', 'User-Agent':'Priyanshu0512-profile/1.0' },
    body: JSON.stringify({ query:'{ matchedUser(username:"connor0595") { username submitStatsGlobal { acSubmissionNum { difficulty count } } } }' }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('LeetCode returned HTTP ' + response.status);
  const {data, errors} = await response.json();
  if (errors?.length || data?.matchedUser?.username !== 'connor0595') throw new Error('Missing profile data');
  const counts = Object.fromEntries(data.matchedUser.submitStatsGlobal.acSubmissionNum.map(row => [row.difficulty, row.count]));
  return practiceCard(counts);
}

function practiceCard(counts) {
  const {All, Easy, Medium, Hard} = counts;
  if (![All, Easy, Medium, Hard].every(n => Number.isSafeInteger(n) && n >= 0) || Easy + Medium + Hard !== All) {
    throw new Error('Incomplete or inconsistent solved counts');
  }
  const groups = [
    { name:'Easy', count:Easy }, { name:'Medium', count:Medium }, { name:'Hard', count:Hard },
  ];
  const desc = All + ' solved. ' + groups.map(g => g.name + ' ' + g.count).join(', ') + '. Checked ' + date + ' UTC.';
  function graphic(compact) {
    const w = compact ? 380 : 820, h = compact ? 98 : 80;
    const left = compact ? 14 : 22;
    const groupX = compact ? 14 : 363, groupY = compact ? 85 : 57;
    const barX = compact ? 14 : 363, barY = compact ? 61 : 22;
    const barWidth = compact ? 351 : 424;
    let offset = barX;
    const bars = groups.map((g,i) => {
      const width = All ? g.count / All * barWidth : 0;
      const part = `<rect class="v${i}" x="${offset.toFixed(2)}" y="${barY}" width="${width.toFixed(2)}" height="7"/>`;
      offset += width;
      return part;
    }).join('');
    const labels = groups.map((g,i) =>
      `<text class="small" x="${groupX + i * (compact ? 124 : 147)}" y="${groupY}">${g.name} <tspan font-weight="bold">${g.count}</tspan></text>`
    ).join('');
    const meta = 'LEETCODE / @connor0595';
    const arrowX = left + (compact ? 172 : 186);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="title desc">
    <title id="title">LeetCode progress</title><desc id="desc">${desc}</desc>
    <style>:root{--paper:#0d1117;--ink:#f0f6fc;--easy:#e6edf3;--medium:#8b949e;--hard:#57606a}
    text{fill:var(--ink);font-family:Menlo,Consolas,monospace}.small{font-size:${compact ? 13 : 16}px}.v0{fill:var(--easy)}.v1{fill:var(--medium)}.v2{fill:var(--hard)}</style>
    <rect width="${w}" height="${h}" fill="var(--paper)"/>
    <text x="${left}" y="${compact ? 19 : 24}" font-size="${compact ? 12 : 13}">${meta}</text>
    <path d="M${arrowX} ${compact ? 18 : 23}l8 -8m-8 0h8v8" stroke="#a7b5c6" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <text x="${left}" y="${compact ? 46 : 60}" style="font:bold ${compact ? 24 : 31}px Menlo,Consolas,monospace">${All} solved</text>
    ${bars}${labels}</svg>\n`;
  }
  const markdown = '<a href="https://leetcode.com/u/connor0595/"><picture>' +
    '<source media="(max-width: 620px)" srcset="assets/leetcode-mobile.svg">' +
    '<img width="100%" src="assets/leetcode.svg" alt="LeetCode · connor0595 · ' + desc + '"></picture></a>';
  return { svg:graphic(false), mobileSvg:graphic(true), markdown };
}

// Keep last-known-good assets independently when one service is unavailable.
// Unexpected render or filesystem errors should still fail the workflow.
async function refresh(name, files, generate) {
  let output;
  try {
    output = await generate();
  } catch (error) {
    for (const file of files) {
      if (!(await readFile(new URL(file, root))).length) throw error;
    }
    const prefix = process.env.GITHUB_ACTIONS ? '::warning::' : '';
    console.warn(prefix + name + ' unavailable. Keeping saved graphics. ' + error.message.split('\n')[0]);
    return false;
  }
  if (output.length !== files.length || output.some(s => !s?.trim())) {
    throw new Error('Incomplete output for ' + name);
  }
  for (const [i,file] of files.entries()) {
    const url = new URL(file,root);
    const old = await readFile(url,'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (old !== output[i]) await writeFile(url,output[i]);
  }
  console.log(name + ' refreshed.');
  return true;
}

let days;
const calendar = await refresh('Snake', ['assets/contribution-snake.svg','assets/contribution-snake-mobile.svg'], async () => {
  days = await publicContributionDays();
  return [contributionSnake(days), contributionSnake(days,true)];
});
const github = await refresh('Telemetry', ['assets/telemetry.svg','assets/telemetry-mobile.svg'], async () => {
  const charts = await telemetry(days);
  return [charts.wide, charts.mobile];
});
const practice = await refresh('LeetCode', ['assets/leetcode.svg','assets/leetcode-mobile.svg','README.md'], async () => {
  const card = await fetchPractice();
  return [card.svg, card.mobileSvg, replaceSection(readme,'practice',card.markdown)];
});
if (!calendar && !github && !practice) throw new Error('All sources failed to refresh');
