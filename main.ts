// LANTERN TIDE — the hand-in program (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop browser loads
// offline (game/index.html and its ES modules, no library, no network request). This
// program copies game/ and screenshots/ from beside itself to the output directory and
// writes /output/dossier.json, the summary the judge reads, with the vendored make.fun
// library. It writes nothing else and reads no clock, no randomness and no network, so
// two runs over the same files write byte-identical output.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; more than 993 files in game/ or 48 MiB of game files in all, or a path under
// game/ over 1000 bytes — game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Copy the game and its screenshots in, then hand the whole output directory to the
// dossier builder. A missing screenshots/ folder is itself a refusal, reported below.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list every one so a local run (above) shows
  // what to fix before submitting. The grader keeps a run's output from you.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: every cap the entry can break, one line each ----

/** One line per refusal this entry has under `caps`, read from the output directory. */
function findRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');

  // game/: every file and directory counts as one entry; the files' sizes are summed.
  const gameDir = join(dir, 'game');
  let gameEntries = 0;
  let gameBytes = 0;
  let indexBytes = -1;
  const stack: string[] = [''];
  let gameReadable = true;
  try {
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const at = rel === '' ? gameDir : join(gameDir, rel);
      for (const entry of readdirSync(at, { withFileTypes: true })) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
          found.push(`dossier cap: game/${path} is a path of ${n(Buffer.byteLength(path))} bytes (max ${n(caps.game_path_max_bytes ?? 1000)})`);
        }
        gameEntries += 1;
        const st = lstatSync(join(gameDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) {
          gameBytes += st.size;
          if (path === 'index.html') indexBytes = st.size;
        } else {
          found.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
      }
    }
  } catch {
    gameReadable = false;
    found.push('dossier: game/ is missing or cannot be read (it is a directory of static files, its index.html at its root)');
  }
  if (gameReadable) {
    if (gameEntries > (caps.game_max_files ?? 993)) {
      found.push(`dossier cap: game/ has ${n(gameEntries)} files and directories (max ${n(caps.game_max_files ?? 993)})`);
    }
    if (gameBytes > (caps.game_max_bytes ?? 50331648)) {
      found.push(`dossier cap: game/'s files come to ${n(gameBytes)} bytes (max ${n(caps.game_max_bytes ?? 50331648)})`);
    }
    if (indexBytes === -1) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (indexBytes > 1048576) found.push(`dossier cap: game/index.html is ${n(indexBytes)} bytes (max ${n(1048576)})`);
  }

  // screenshots/: plain PNG or JPEG files, the first by name the cover.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  }
  if (shots.length === 0 && found.every((line) => !line.includes('screenshots/ is missing'))) {
    found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  }
  if (shots.length > maxShots) {
    found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > maxShotBytes) {
      found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
    }
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal found, then buildDossier's own words. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = findRefusals(dir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
