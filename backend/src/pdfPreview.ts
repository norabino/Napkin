import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

// Aperçu des rapports Renpho : chaque page du PDF devient une image PNG (pdftoppm, paquet poppler-utils de
// l'image Docker), affichée dans la visionneuse du patient. Une image s'affiche partout, y compris sur
// téléphone où un PDF dans la page ne s'ouvre pas toujours.
const MAX_PAGES = 8;
const DPI = 110;

export async function renderPdfPages(pdf: Buffer): Promise<Buffer[]> {
  const dir = await mkdtemp(path.join(tmpdir(), 'napkin-pdf-'));
  try {
    const input = path.join(dir, 'in.pdf');
    await writeFile(input, pdf);
    await run('pdftoppm', ['-png', '-r', String(DPI), '-f', '1', '-l', String(MAX_PAGES), input, path.join(dir, 'page')], { timeout: 30_000 });
    // page-1.png, page-2.png… (ou page-01.png selon le nombre de pages) : tri numérique
    const files = (await readdir(dir))
      .filter((f) => f.startsWith('page-') && f.endsWith('.png'))
      .sort((a, b) => Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, '')));
    return Promise.all(files.map((f) => readFile(path.join(dir, f))));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
