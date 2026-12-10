// Funzioni di appoggio per i test: lettura dei file JSON del progetto.
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const RADICE = resolve(import.meta.dirname, '..');
export const percorso = (...p) => join(RADICE, ...p);
export const esiste = (...p) => existsSync(percorso(...p));
export const leggiJson = (...p) => JSON.parse(readFileSync(percorso(...p), 'utf8'));
export const alimentiDb = () => leggiJson('data', 'alimenti.json');
