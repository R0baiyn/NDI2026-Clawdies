// Aide commune des tests de bout en bout : ils parlent au site en ligne, jamais à un faux.
// Un flux = un fichier `tests/e2e/<flux>.e2e.ts` qui importe ce module.

const ESC = String.fromCharCode(27);
const ANSI = new RegExp(String.raw`${ESC}\[[\d;]*[A-Za-z]`, 'g');

export interface Reply {
  status: number;
  type: string;
  text: string;
  ms: number;
  location: string;
}

/** Adresse du site (variable SITE_URL), toujours terminée par « / ». */
export function siteUrl(): string {
  const url = process.env.SITE_URL;
  if (!url) {
    throw new Error('SITE_URL manquante : SITE_URL=https://…/NuitInfo/ npm run e2e');
  }
  return url.endsWith('/') ? url : `${url}/`;
}

/** Appelle un chemin du site sans suivre les redirections, pour les voir. `fields` = POST de formulaire. */
export async function call(path: string, fields?: Record<string, string>): Promise<Reply> {
  const start = performance.now();
  const response = await fetch(new URL(path, siteUrl()), {
    method: fields ? 'POST' : 'GET',
    body: fields ? new URLSearchParams(fields) : undefined,
    redirect: 'manual',
  });
  const text = await response.text();
  return {
    status: response.status,
    type: response.headers.get('content-type') ?? '',
    text,
    ms: performance.now() - start,
    location: response.headers.get('location') ?? '',
  };
}

/** Largeur affichée de chaque ligne, sans les séquences ANSI. */
export function lineWidths(text: string): number[] {
  return text.split('\n').map((line) => [...line.replace(ANSI, '')].length);
}

/** État partagé lu sur `api/etat/`. */
export async function readState(): Promise<{ hqMessage: string }> {
  const reply = await call('api/etat/');
  return JSON.parse(reply.text) as { hqMessage: string };
}
