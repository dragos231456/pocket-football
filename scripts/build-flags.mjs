// Builds the bundled flag images and the country list from the MIT-licensed
// `flag-icons` package (https://github.com/lipis/flag-icons).
//
//   npm run build:flags
//
// Output:
//   assets/flags/<code>.png   192x192 square flags (rendered from the 1x1 SVGs,
//                             or re-centred from the 4x3 ones: see RECENTRE)
//   src/data/countries.ts     generated list with static require()s for Metro
import { copyFile, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = join(root, 'node_modules', 'flag-icons');
const outDir = join(root, 'assets', 'flags');
const outTs = join(root, 'src', 'data', 'countries.ts');
const SIZE = 192;

// The teams: the 193 UN member states, the UN observer states (Vatican City,
// Palestine), Kosovo and Taiwan, and the four UK nations, which play football
// separately. The rest of flag-icons (territories such as Antarctica or
// Svalbard, regions such as Catalonia, groups such as the EU or Arab League)
// is left out.
const UN_MEMBERS = `
  af al dz ad ao ag ar am au at az bs bh bd bb by be bz bj bt bo ba bw br bn bg bf bi cv kh cm ca cf
  td cl cn co km cg cr ci hr cu cy cz kp cd dk dj dm do ec eg sv gq er ee sz et fj fi fr ga gm ge de
  gh gr gd gt gn gw gy ht hn hu is in id ir iq ie il it jm jp jo kz ke ki kw kg la lv lb ls lr ly li
  lt lu mg mw my mv ml mt mh mr mu mx fm md mc mn me ma mz mm na nr np nl nz ni ne ng mk no om pk pw
  pa pg py pe ph pl pt qa kr ro ru rw kn lc vc ws sm st sa sn rs sc sl sg sk si sb so za ss es lk sd
  sr se ch sy tj tz th tl tg to tt tn tr tm tv ug ua ae gb us uy uz vu ve vn ye zm zw
`.trim().split(/\s+/);
const TEAMS = new Set([...UN_MEMBERS, 'va', 'ps', 'xk', 'tw', 'gb-eng', 'gb-sct', 'gb-wls', 'gb-nir']);
if (UN_MEMBERS.length !== 193 || new Set(UN_MEMBERS).size !== 193) throw new Error(`UN_MEMBERS has ${UN_MEMBERS.length} codes`);

// The everyday English name where flag-icons uses a formal or official one.
const RENAME = {
  bn: 'Brunei',
  cd: 'DR Congo',
  cg: 'Congo',
  ci: 'Ivory Coast',
  cv: 'Cape Verde',
  fm: 'Micronesia',
  ps: 'Palestine',
  tl: 'East Timor',
  tr: 'Turkey',
  us: 'United States',
  va: 'Vatican City',
  vc: 'Saint Vincent',
};

/**
 * Flags whose emblem sits off-centre in the square version, which shows once
 * it is cut to a round disc. These are cut from the full 4:3 flag instead,
 * centred on the emblem, with the flag's background colour filling in where
 * the square reaches past the flag's edge.
 *   cx, cy  emblem centre, as a fraction of the 4:3 flag's width and height
 *   side    the square's side, as a multiple of the flag's height
 */
const RECENTRE = {
  // Isle of Man (not one of the TEAMS at present). The triskelion's hub, where
  // its three legs meet (the point it turns about onto itself), sits above the
  // middle of the flag, as its feet reach down.
  im: { cx: 0.487, cy: 0.432, side: 1.15, background: '#ba0000' },
};

/** A square cut from the 4:3 flag, centred on its emblem (see RECENTRE). */
async function recentred(svg, { cx, cy, side, background }) {
  const big = SIZE * 4; // work larger, then shrink, for clean edges
  const { data, info } = await sharp(svg, { density: 300 })
    .resize({ height: Math.round(big / side) })
    .png()
    .toBuffer({ resolveWithObject: true });
  const pad = big;
  const padded = await sharp(data)
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background })
    .png()
    .toBuffer();
  return sharp(padded)
    .extract({
      left: Math.round(cx * info.width - big / 2) + pad,
      top: Math.round(cy * info.height - big / 2) + pad,
      width: big,
      height: big,
    })
    .resize(SIZE, SIZE);
}

const all = JSON.parse(await readFile(join(pkg, 'country.json'), 'utf8'));
const missing = [...TEAMS].filter((code) => !all.some((c) => c.code === code));
if (missing.length) throw new Error(`Not in flag-icons: ${missing.join(', ')}`);
const list = all
  .filter((c) => TEAMS.has(c.code))
  .map((c) => ({ code: c.code, name: RENAME[c.code] ?? c.name, svg: join(pkg, c.flag_1x1), svg4x3: join(pkg, c.flag_4x3) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));

await mkdir(outDir, { recursive: true });
await mkdir(dirname(outTs), { recursive: true });

let done = 0;
for (const c of list) {
  const image = RECENTRE[c.code]
    ? await recentred(c.svg4x3, RECENTRE[c.code])
    : sharp(c.svg, { density: 300 }).resize(SIZE, SIZE, { fit: 'cover' });
  await image
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toFile(join(outDir, `${c.code}.png`));
  done += 1;
}
await copyFile(join(pkg, 'LICENSE'), join(outDir, 'LICENSE-flag-icons.txt'));
// Remove flags left over from teams that are no longer in the list.
const keep = new Set(list.map((c) => `${c.code}.png`));
for (const file of await readdir(outDir)) {
  if (file.endsWith('.png') && !keep.has(file)) await unlink(join(outDir, file));
}

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const lines = list.map(
  (c) => `  { code: '${c.code}', name: '${esc(c.name)}', flag: require('../../assets/flags/${c.code}.png') },`,
);
const ts = `// AUTO-GENERATED by scripts/build-flags.mjs — do not edit by hand.
// Flags: flag-icons by Panayiotis Lipiridis, MIT licence (assets/flags/LICENSE-flag-icons.txt).
import type { ImageSourcePropType } from 'react-native';

export type Country = {
  code: string;
  name: string;
  flag: ImageSourcePropType;
};

export const COUNTRIES: Country[] = [
${lines.join('\n')}
];

export const COUNTRY_BY_CODE: Record<string, Country> = Object.fromEntries(
  COUNTRIES.map((c) => [c.code, c]),
);
`;
await writeFile(outTs, ts);
console.log(`Wrote ${done} flags to assets/flags and ${list.length} countries to src/data/countries.ts`);
