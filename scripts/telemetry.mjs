import { publicStats, user } from './github.mjs';

const fmt = n => n.toLocaleString('en-US');
const xml = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const sorted = map => [...map].sort(([a,x],[b,y]) => y-x || a.localeCompare(b));
const pct = n => n < .01 && n > 0 ? '<1%' : Math.round(n*100) + '%';
const short = name => name === 'Jupyter Notebook' ? 'Jupyter' : name;
const white = '#ffffff';

function metrics({ year, stats, total, original }, days) {
  // The upper bars compare byte counts. The lower bars count each repository
  // once per language, so repositories with multiple languages can appear in several rows.
  const bytes = new Map(), counts = new Map();
  let size = 0;
  for (const repo of original) {
    size += repo.languages.totalSize;
    for (const { size:n, node:{name} } of repo.languages.edges) {
      bytes.set(name, (bytes.get(name) || 0) + n);
      counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  if (!size || !bytes.size) throw new Error('Missing language data');
  const bySize = sorted(bytes).slice(0,5);
  const rest = size - bySize.reduce((sum,[,n]) => sum+n, 0);
  if (rest > 0) bySize.push(['Other',rest]);
  const byRepo = sorted(counts).slice(0,5);
  const times = Array.from({length:7}, (_,i) => Date.UTC(year-2,6*i,1));
  const trend = times.map(t => original.filter(r => Date.parse(r.createdAt) < t).length);
  const fullCalendar = days?.length && days.every(d => Number.isSafeInteger(d.contributions));
  const highlights = [
    [total,'REPOSITORIES'],
    ...(fullCalendar ? [
      [days.reduce((sum,d) => sum + d.contributions,0),'CONTRIBUTIONS'],
      [days.filter(d => d.contributions > 0).length,'ACTIVE DAYS'],
    ] : [[original.length, 'ORIGINAL REPOS'],[bytes.size,'LANGUAGES']]),
    ['∞','SNAKE REPLAYS'],
  ];
  const summary = highlights.slice(0,3).map(([n,k]) => fmt(n)+' '+k.toLowerCase()).join(', ') +
    (fullCalendar ? ' (public contribution calendar through '+days.map(d => d.date).sort().at(-1)+').' : '.') +
    ' ' + stats.map(([k,n]) => k.toLowerCase()+' '+fmt(n)).join(', ') +
    '. Public non-fork repository counts by half-year from January ' + (year-2) + ' to date ' + trend.join(', ') +
    '. Language share by bytes ' + bySize.map(([name,n]) => name+' '+pct(n/size)).join(', ') +
    '. Languages present in '+original.length+' original repositories ' +
    byRepo.map(([name,n]) => name+' '+n).join(', ') + '.';
  return {year, stats, highlights, size, trend, bySize, byRepo, count:original.length, summary};
}

function text(x,y,value,font,tracking=0,anchor='start',weight=400) {
  return `<text x="${x}" y="${y}" font-size="${font}" letter-spacing="${tracking}" text-anchor="${anchor}" font-weight="${weight}">${xml(value)}</text>`;
}
const line = (x,y,end) => `<path d="M${x} ${y}H${end}" stroke="${white}" stroke-width="1.7"/>`;
const group = (x,y,body,scale=1) => `<g transform="translate(${x} ${y}) scale(${scale})">${body}</g>\n`;
function header(mobile) {
  const title = 'TELEMETRY — WHAT THE HANDS ARE DOING';
  if (mobile) {
    return text(13,44,'04',39) + text(75,36,'TELEMETRY',16,2.7) + line(201,31,260) +
      text(386,35,'~/04-telemetry',12,1,'end') +
      text(14,78,title,11,1.2) + text(386,78,'FIG. 02',11,1,'end') + line(14,90,386);
  }
  return text(46,105,'04',90,-1) + text(181,88,'TELEMETRY',26,8.5) + line(435,80,1314) +
    text(1554,88,'~/04-telemetry',20,3,'end') +
    text(46,204,title,20.5,4.9) + text(1554,204,'FIG. 02',20.5,4.9,'end') + line(46,225,1554);
}

function distribution(data) {
  const { bySize, size } = data;
  return text(0,24,'LANGUAGE DISTRIBUTION · EST.',18.5,3.3) +
    bySize.map(([lang,n],i) => {
      const y = 75 + i*320/Math.max(1,bySize.length-1);
      const width = Math.max(3,388*n/bySize[0][1]);
      return text(0,y,lang.toLowerCase(),20) +
        `<rect y="${y+13}" width="${width.toFixed(1)}" height="10"/>` +
        text(width+16,y+25,pct(n/size),19);
    }).join('');
}

function growth({trend,year}) {
  const points = trend.map((n,i) => [i*446/6, 298-250*n/Math.max(1,trend.at(-1))]);
  const path = points.map(([x,y]) => x.toFixed(1)+','+y.toFixed(1)).join(' ');
  return text(0,24,`PROJECT GROWTH · ${year-2} → ${year}`,18.5,3.35) +
    `<polyline points="${path}" stroke="${white}" stroke-width="2.5" fill="none"/>` +
    points.slice(1,-1).map(([x,y]) => `<circle cx="${x}" cy="${y}" r="4.6"/>`).join('') +
    line(0,318,446) +
    [year-2,year-1,year].map((label,i) => text(223*i,353,"'"+String(label).slice(-2),18,2,['start','middle','end'][i])).join('') +
    text(0,399,`${trend[0]} → ${trend.at(-1)} original repos`,18,2.3);
}

function figures({highlights},mobile) {
  return highlights.map(([n,label],i) => {
    const s = fmt(n);
    if (mobile) {
      const x = 14+(i%2)*193, y = 835+Math.floor(i/2)*80;
      return text(x,y,s,36) + text(x,y+23,label,12,1.5);
    }
    const y = 92 + i*101;
    return text(0,y,s,Math.min(76,192/s.length),-1) + text(125,y-11,label,18.5,3.3);
  }).join('');
}

function card(data,languages,mobile) {
  const width = mobile ? 370 : 742, height = mobile ? 245 : 441;
  const pad = mobile ? 19 : 45, divider = mobile ? 49 : 85;
  const title = languages ? 'LANGUAGES BY REPOSITORY' : 'GITHUB STATS';
  const rows = languages ? data.byRepo : data.stats;
  const body = rows.map(([name,n],i) => {
    const y = (mobile ? 82 : 148) + i*(mobile ? 33 : 59);
    const font = mobile ? 13 : languages ? 18 : 20;
    if (!languages) {
      return text(pad,y,name,font,mobile ? .25 : 1.4) +
        text(width-pad-24,y,fmt(n),mobile ? 15 : 22,0,'end');
    }
    const x = mobile ? 127 : 228, w = mobile ? 220 : 438, h = mobile ? 11 : 20;
    const label = short(name).toUpperCase();
    const barY = y - (mobile ? 10 : 17);
    return text(pad,y,label,Math.min(font,(x-pad-10)/(.62*label.length))) +
      `<rect x="${x}" y="${barY}" width="${w}" height="${h}" fill="none" stroke="${white}" stroke-width="${mobile ? 1 : 1.65}"/>` +
      `<rect x="${x}" y="${barY}" width="${(w*n/data.count).toFixed(2)}" height="${h}"/>`;
  }).join('');
  return `<rect width="${width}" height="${height}" fill="none" stroke="${white}" stroke-width="${mobile ? 1 : 1.7}" rx="3"/>` +
    text(pad,mobile ? 33 : 62,title,mobile ? 15 : 26,mobile ? 1.3 : 2.5,'start',700) +
    line(pad,divider,width-pad) + body;
}

function render(data,mobile) {
  const [w,h] = mobile ? [400,1496] : [1600,1280];
  const layout = mobile ?
    group(15,110,distribution(data),.77) + group(15,462,growth(data),.76) +
    line(15,445,385) + line(15,787,385) + figures(data,true) +
    group(15,968,card(data,false,true)) + group(15,1231,card(data,true,true)) :
    '<path d="M573 265V658M1127 265V658" stroke="#777" stroke-width="1.6"/>' +
    group(46,265,distribution(data)) + group(627,265,growth(data)) + group(1176,265,figures(data,false)) +
    group(30,790,card(data,false,false)) + group(828,790,card(data,true,false));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="title desc">
  <title id="title">04 Telemetry · ${user}</title>
  <desc id="desc">${xml(data.summary)}</desc>
  <rect width="${w}" height="${h}" fill="#0d1117"/>
  <g font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" fill="${white}" style="font-variant-numeric:slashed-zero tabular-nums">
  ${header(mobile)}
  ${layout}</g>
</svg>\n`;
}

export async function telemetry(days) {
  const data = metrics(await publicStats(new Date().getUTCFullYear()), days);
  return { wide:render(data,false), mobile:render(data,true) };
}
