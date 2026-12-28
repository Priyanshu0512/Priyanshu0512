import { graphql, user } from './github.mjs';
const levels = ['#252c36', '#3b4b63', '#59779e', '#7fa4d4', '#a9ccfa'];

async function publicCalendar() {
  // Use the public profile calendar so the animation displays the same levels visitors can see.
  const response = await fetch('https://github.com/users/' + user + '/contributions', {
    headers: {'User-Agent':user + '-profile/1.0'},
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('GitHub calendar returned HTTP ' + response.status);
  const html = await response.text();
  const totals = new Map(Array.from(html.matchAll(/<tool-tip\b[^>]*\bfor="(contribution-day-component-[0-6]-\d{1,2})"[^>]*>\s*(No|[\d,]+) contributions? on [^<]+<\/tool-tip>/g),
    ([, id, count]) => [id, count === 'No' ? 0 : Number(count.replaceAll(',', ''))]));
  const days = Array.from(html.matchAll(/<td\b[^>]*\bdata-date="\d{4}-\d{2}-\d{2}"[^>]*>/g), ([tag]) => {
    const position = tag.match(/\bid="(contribution-day-component-([0-6])-(\d{1,2}))"/);
    const date = tag.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/);
    const level = tag.match(/\bdata-level="([0-4])"/);
    if (!position || !level || !date) throw new Error('Unexpected public calendar markup');
    return {row:Number(position[2]), column:Number(position[3]), level:Number(level[1]), date:date[1], contributions:totals.get(position[1])};
  });
  const columns = 1 + Math.max(...days.map(d => d.column));
  if (days.length < 350 || days.length > 372 || columns < 52 || columns > 54) {
    throw new Error('Incomplete public contribution calendar');
  }

  return days;
}

// The repository token sees the public profile. Use the anonymous calendar on
// a developer's machine so a personal login never reveals hidden contributions.
export async function publicContributionDays() {
  if (process.env.GITHUB_ACTIONS === 'true') {
    try {
      const {user:profile} = await graphql(`{
        user(login:"${user}") {
          contributionsCollection {
            contributionCalendar { weeks {
              contributionDays { date weekday contributionLevel contributionCount }
            } }
          }
        }
      }`);
      const names = ['NONE','FIRST_QUARTILE','SECOND_QUARTILE','THIRD_QUARTILE','FOURTH_QUARTILE'];
      const days = profile.contributionsCollection.contributionCalendar.weeks.flatMap(
        (week,column) => week.contributionDays.map(d => ({
          column, row:d.weekday, date:d.date, level:names.indexOf(d.contributionLevel),
          contributions:d.contributionCount,
        }))
      );
      if (days.length >= 350 && days.length <= 372 && days.every(d => d.level >= 0)) return days;
    } catch {
      console.warn('Using the public calendar as a fallback.');
    }
  }
  return publicCalendar();
}

export function contributionSnake(days, compact = false) {
  const width = compact ? 400 : 820;
  const weeks = 1 + Math.max(...days.map(d => d.column));
  const columns = compact ? 26 : weeks;
  const left = Math.floor((width - (columns - 1) * 14 - 10) / 2);
  const x = column => left + column * 14;
  const y = row => 42 + row * 14;
  const tiles = days.filter(d => d.column >= weeks - columns).map(day =>
    `<rect x="${x(day.column-weeks+columns)}" y="${y(day.row)}" width="10" height="10" rx="2" fill="${levels[day.level]}"/>`
  ).join('');

  // One closed path. Each dash pattern spans exactly one lap, including the
  // wraparound. Inline dash attributes keep a complete snake in still images.
  const last = columns-2;
  const start = Math.floor(columns * .23);
  const points = [
    [start,5], [last,5], [last,6], [0,6], [0,0], [last,0], [last,1],
    [1,1], [1,2], [last,2], [last,3], [1,3], [1,4], [start,4], [start,5],
  ];
  const route = 'M' + points.map(([c,r]) => (x(c)+5) + ' ' + (y(r)+5)).join('L') + 'Z';
  const lap = points.slice(1).reduce((n,[c,r],i) =>
    n + 14 * (Math.abs(c-points[i][0]) + Math.abs(r-points[i][1])), 0);
  const length = compact ? 95 : 132;
  const offset = compact ? 22 : 40;
  const stroke = (distance, size, color, shift = 0) =>
    `<path d="${route}" stroke="${color}" stroke-width="${size}" stroke-dasharray="${distance} ${lap-distance}"
      stroke-dashoffset="-${offset+shift}" style="--end:-${offset+shift+lap}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 151" role="img" aria-labelledby="title desc">
  <title id="title">Contribution Snake</title>
  <desc id="desc">A white snake crosses ${user}’s last ${columns} weeks on GitHub. Blue tiles show active days.</desc>
  <style>
    @keyframes cross { to {stroke-dashoffset:var(--end)} }
    @media (prefers-reduced-motion: no-preference) { .snake path {animation:cross ${compact ? 16 : 28}s linear infinite} }
  </style>
  <rect width="${width}" height="151" fill="#0d1117"/>
  <g font-family="ui-monospace,Menlo,Consolas,monospace">
    <text x="${left}" y="26" fill="#f0f6fc" font-size="17" font-weight="bold">CONTRIBUTION SNAKE</text>
    <text x="${x(columns-1)+10}" y="26" text-anchor="end" fill="#b1bac4" font-size="14">PLAY ↗</text>
  </g>
  <g>${tiles}</g>
  <g class="snake" fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${stroke(length,8.5,'#f0f6fc')}
    ${stroke(3,11.5,'#ffffff',length-3)}
    ${stroke(0.1,3.6,'#0d1117',length)}
  </g>
</svg>\n`;
}
