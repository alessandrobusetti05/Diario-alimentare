# Schema del piano alimentare (versione 1)

Questo è il **contratto** tra le parti dell'app: editor del piano, import da PDF, calcoli, regole, pianificazione e lista della spesa. Chi produce un piano (l'import PDF o l'editor) deve rispettarlo; chi lo usa (calcoli, diario) può contarci.

Il controllo automatico è in [`js/core/schema.js`](../js/core/schema.js) (`validaPiano`). Un esempio completo è [`data/piano-esempio.json`](../data/piano-esempio.json).

## L'idea in una riga

> **Pasto** → scegli un'**opzione** → l'opzione è una somma di **parti** ("+") → ogni parte offre delle **scelte** ("oppure") → ogni scelta contiene delle **voci** (alimento + grammi).

Esempio dal testo di un piano:

```
140-150g di pasta oppure 280-300g di gnocchi oppure 160g di pane      ← parte "carboidrati", 3 scelte
+ 200g di legumi in scatola oppure 70g di legumi secchi               ← parte "proteine", 2 scelte
+ verdura consentita in quantità libera                               ← parte "verdura", 1 scelta
+ 3 cucchiaini di olio EVO (15g)                                      ← parte "olio", 1 scelta
```

Con questa sola struttura si descrivono: basi di carboidrati equivalenti, varianti (tonno al naturale o sott'olio), frutta a fine pasto, piani "a gruppi" (fonte di carboidrati + fonte di proteine + …) e menù settimanali.

## Piano

| Campo | Tipo | Obbligatorio | Significato |
|---|---|---|---|
| `formato` | `"diario-piano"` | sì | Riconosce il file |
| `versione` | `1` | sì | Versione di questo schema |
| `id` | testo | sì | Identificativo, es. `"piano-2026-09"` |
| `nome` | testo | sì | Nome mostrato, es. `"Ipercalorico autunno"` |
| `validoDal`, `validoAl` | data `AAAA-MM-GG` | no | Periodo di validità |
| `obiettivo` | oggetto | no | `{ kcal, p, c, g, fonte }`. `fonte`: `"nutrizionista"` o `"personale"`. Se manca, l'app **stima** l'obiettivo dalla media delle opzioni |
| `pasti` | lista di [Pasto](#pasto) | sì | Tutti i pasti del piano, in ordine |
| `giornate` | lista di [Giornata](#giornata) | sì | Tipi di giornata (normale, venerdì, pizza, lunedì…) |
| `regole` | lista di [Regola](#regola) | no | Frequenze e abbinamenti |
| `sostituzioni` | lista di testi | no | Tabella delle equivalenze, come nel piano |
| `note` | lista di testi | no | Note generali |
| `alimenti` | lista di [Alimento](#alimento) | no | Alimenti propri del piano, che si aggiungono (o sostituiscono) quelli del database |

Macro sempre con queste chiavi: `kcal`, `p` (proteine), `c` (carboidrati), `g` (grassi), in grammi.

## Pasto

| Campo | Tipo | Obbligatorio | Significato |
|---|---|---|---|
| `id` | testo | sì | Unico nel piano, es. `"pranzo"`, `"pranzo-venerdi"` |
| `nome` | testo | sì | Nome mostrato, es. `"Pranzo"` |
| `momento` | `colazione` \| `spuntino` \| `pranzo` \| `cena` \| `dopocena` | sì | Serve alle regole di abbinamento |
| `condizione` | `"allenamento"` | no | Il pasto compare solo nei giorni di allenamento (pre-workout) |
| `nota` | testo | no | Nota mostrata sotto il pasto |
| `opzioni` | lista di [Opzione](#opzione) | sì | Almeno una |

Più pasti possono avere lo stesso `nome` e `momento` (es. "Pranzo" normale e "Pranzo" del venerdì): li distingue l'`id`.

## Opzione

| Campo | Tipo | Obbligatorio | Significato |
|---|---|---|---|
| `id` | testo | sì | Unico nel pasto, es. `"A"`, `"3"` |
| `nome` | testo | sì | Nome breve, es. `"Legumi"` |
| `nota` | testo | no | Testo originale o spiegazioni |
| `categorie` | lista di testi | no | Categorie dell'intera opzione (es. piadina: `["piadina","affettato","formaggio"]`) |
| `libera` | `true` | no | Pasto libero (pizza…): le sue voci sono una stima e l'utente può cambiare le kcal; macro in proporzione |
| `parti` | lista di [Parte](#parte) | sì | Almeno una |

## Parte

| Campo | Tipo | Obbligatorio | Significato |
|---|---|---|---|
| `ruolo` | testo | no | `carboidrati`, `proteine`, `verdura`, `olio`, `frutta`, `condimento`, … (solo descrittivo) |
| `scelte` | lista di [Scelta](#scelta) | sì | Almeno una. Se ce n'è più di una, l'utente ne sceglie una; **la prima è quella predefinita** |

## Scelta

| Campo | Tipo | Obbligatorio | Significato |
|---|---|---|---|
| `id` | testo | no | Utile per riconoscerla, es. `"pasta"`, `"pane"` |
| `nome` | testo | sì | Nome mostrato, es. `"Pane"` |
| `categorie` | lista di testi | no | Per frequenze e abbinamenti, es. `["pesce"]`, `["pane"]` |
| `voci` | lista di [Voce](#voce) | sì | Almeno una |

## Voce

| Campo | Tipo | Obbligatorio | Significato |
|---|---|---|---|
| `alimento` | testo | sì | Id di un alimento del database o del piano |
| `grammi` | numero o `[min, max]` | * | Grammatura. Con un intervallo i calcoli usano il **valore centrale** |
| `pezzi` | numero o `[min, max]` | * | Numero di pezzi (uova, banane…). Se mancano i grammi, grammi = pezzi × peso dell'unità dell'alimento |
| `libera` | `true` | no | Quantità libera (verdura consentita): non conta nelle kcal |
| `nota` | testo | no | Es. `"280-300g da cotti"`, `"3 cucchiaini"` |

\* Serve `grammi` oppure `pezzi`, salvo voci libere. Se ci sono entrambi, valgono i grammi (i pezzi servono a contare, es. le uova).

## Giornata

| Campo | Tipo | Obbligatorio | Significato |
|---|---|---|---|
| `id` | testo | sì | Es. `"normale"`, `"venerdi"`, `"pizza"`, `"lunedi"` |
| `nome` | testo | sì | Nome mostrato |
| `pasti` | lista di id di pasti | sì | In ordine di giornata |
| `auto` | `{ giorni: [0..6] }` | no | Proposta in automatico in quei giorni (0 = domenica, 5 = venerdì) |

Un **menù settimanale** si descrive con una giornata per giorno (`auto: { giorni: [1] }` per il lunedì…), ciascuna con il proprio pasto di pranzo e cena (anche con una sola opzione).

## Regola

Tre tipi:

```json
{ "tipo": "frequenza", "nome": "Pesce", "categoria": "pesce", "min": 2, "max": 4, "conta": "volte" }
{ "tipo": "frequenza", "nome": "Uova", "categoria": "uova", "max": 6, "conta": "pezzi" }
{ "tipo": "nonInsieme", "nome": "Gnocchi a pranzo, niente patate a cena",
  "gruppi": [ { "momento": "pranzo", "categorie": ["gnocchi"] }, { "momento": "cena", "categorie": ["patate"] } ] }
{ "tipo": "diversi", "nome": "Spuntini mattutini diversi", "pasti": ["spuntino-1", "spuntino-2"] }
```

- `frequenza`: limiti **a settimana**. `conta: "volte"` (predefinito) conta i pasti con quella categoria; `"pezzi"` somma i pezzi delle voci (es. 3 uova).
- `nonInsieme`: nello stesso giorno non deve comparire una categoria del primo gruppo **e** una del secondo.
- `diversi`: nello stesso giorno quei pasti non devono avere la stessa opzione.

## Alimento

Stesso formato del database [`data/alimenti.json`](../data/alimenti.json):

```json
{ "id": "uovo", "nome": "Uovo", "per100": { "kcal": 143, "p": 12.5, "c": 1, "g": 9.5 },
  "unita": { "nome": "uovo", "grammi": 55 }, "fonte": "stima" }
```

- `per100`: valori per 100 g.
- `unita`: facoltativa, il peso di un pezzo.
- `libera: true`: alimento a quantità libera e 0 kcal (verdura consentita).
- `fonte`: chiave di `fonti` nel database; ogni numero deve poter essere ricondotto alla sua fonte.

## Registro di una giornata

```json
{ "data": "2026-12-10", "piano": "piano-esempio", "giornata": "normale", "allenamento": true,
  "pasti": {
    "pranzo": { "opzione": "1", "scelte": [2, 0, 0, 0] },
    "cena-libera": { "opzione": "P", "kcal": 1000 }
  },
  "extra": [ { "id": "x1", "nome": "Gelato", "kcal": 200, "p": 3, "c": 25, "g": 9 } ],
  "acqua": 6 }
```

- `piano`: il piano con cui è stato registrato il giorno (cambiando piano, i giorni passati non cambiano).
- `scelte`: per ogni parte dell'opzione, l'indice della scelta fatta (mancante = la prima).
- `kcal`: solo per le opzioni `libera`, la stima modificata.
- `extra`: alimenti fuori piano. `acqua`: bicchieri da 250 ml.

## Backup

File `diario-backup-AAAA-MM-GG.json`:

```json
{ "formato": "diario-backup", "versione": 1, "creato": "2026-12-10T20:15:00.000Z",
  "piani": [ ... ], "giorni": [ ... ], "impostazioni": { "pianoAttivo": "piano-esempio", "obiettivo": null } }
```

`impostazioni.obiettivo`, se presente, è l'obiettivo personale `{ kcal, p, c, g }` e vince sulla stima.
