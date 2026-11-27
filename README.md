# MongeLab — Proiezioni Ortogonali 3D/2D

**MongeLab** è un laboratorio web CAD didattico interattivo dedicato al Disegno Tecnico e alla Geometria Descrittiva secondo il metodo di Gaspard Monge. Permette di costruire solidi 3D nel triedro di Monge e di generare in tempo reale le proiezioni ortogonali 2D sui piani **PO** (Piano Orizzontale), **PV** (Piano Verticale) e **PL** (Piano Laterale), complete di sezioni, vera forma e tavole di verifica pronte per la stampa.

L'applicazione è completamente autonoma, funziona come **Progressive Web App (PWA)** installabile anche offline e può essere pubblicata staticamente su **GitHub Pages** senza alcun backend obbligatorio.

---

## Funzionalità principali

- **Vista 3D interattiva nel Triedro di Monge**: creazione e composizione di prismi, piramidi, cilindri, coni, sfere, tronchi e solidi compositi con trasformazioni parametriche in millimetri.
- **Vista 2D tecnica (ISO 128)**: proiezioni ortogonali automatiche su PO, PV e PL, spigoli visibili/nascosti, linee di proiezione, archi di ribaltamento, quotature, facce colorate e gestione interattiva delle lettere dei vertici (inclusi i vertici coincidenti).
- **Sezioni e Vera Forma**: piano secante orizzontale, verticale o inclinato con tratteggio di sezione, tracce del piano secante e ribaltamento rigido in vera forma (scala 1:1).
- **Animazione di apertura del triedro**: passaggio graduale dalla configurazione 3D al piano della tavola 2D.
- **Scheda «Verifica»**: composizione e personalizzazione di tracce scolastiche A4 (singola o doppia copia), vista 3D calibrata per stampa in bianco e nero, gestione testi/simboli greci ed esportazione PDF vettoriale ad alta fedeltà.
- **Generazione da traccia testuale**: motore geometrico deterministico integrato lato client (funziona anche offline e su GitHub Pages), con supporto opzionale lato server tramite `server.ts`.
- **Salvataggio e esportazioni**: file progetto `.mongelab`, esportazione **PDF** (con font TrueType Unicode incorporati), **PNG**, **JPEG**, **SVG** e **DXF**.
- **PWA Offline**: installabile su PC, tablet e smartphone con Service Worker e aggiornamento controllato.

---

## Stack tecnologico

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons
- **Motore 3D**: Three.js
- **Esportazione vettoriale e stampa**: `jsPDF`, `svg2pdf.js`, font Unicode TrueType (`Liberation Sans`)
- **PWA**: `vite-plugin-pwa` (Workbox)
- **Backend opzionale (facoltativo)**: Node.js + Express (`server.ts`) per endpoint opzionale `/api/ai/generate-plate`

---

## Requisiti locali

- **Node.js** `>= 20` (consigliato Node.js 22 LTS)
- **npm** `>= 10`

---

## Installazione delle dipendenze

```bash
npm install
```

---

## Avvio in sviluppo locale

### 1. Modalità solo frontend (consigliata per sviluppo statico / GitHub Pages)

```bash
npm run dev:frontend
```

Per abilitare l'Hot Module Replacement (HMR) in locale:

```bash
VITE_ENABLE_HMR=true npm run dev:frontend
```

### 2. Modalità full-stack con server Express locale (porta `3000`)

```bash
npm run dev
```

L'applicazione sarà raggiungibile su `http://localhost:3000`.

---

## Build di produzione e anteprima

### Build standard (per dominio root `/`)

```bash
npm run build
npm run preview
```

### Build statica per GitHub Pages (sottopercorso `/<nome-repository>/`)

```bash
VITE_BASE_PATH="/<nome-repository>/" VITE_STATIC_ONLY="true" npm run build
```

### Verifica TypeScript

```bash
npm run lint
```

### Rigenerazione icone PWA (opzionale)

Se sostituisci l'immagine sorgente `assets/icon-source.png`, rigenera tutte le icone e il file `public/favicon.ico` con:

```bash
npm run generate:icons
```

---

## Variabili d'ambiente

Consulta il file [`.env.example`](./.env.example). **Non caricare mai file `.env` reali né chiavi API sul repository GitHub.**

| Variabile | Obbligatoria | Valore predefinito | Descrizione |
| --- | --- | --- | --- |
| `VITE_BASE_PATH` | No | `/` | Percorso base dell'app (`/<nome-repo>/` su GitHub Pages di progetto). |
| `VITE_STATIC_ONLY` | No | `false` | Se `true`, usa direttamente il motore geometrico locale senza inviare richieste POST a `/api/ai/generate-plate`. |
| `VITE_API_BASE_URL` | No | *(vuoto)* | URL base opzionale di un backend esterno separato dal frontend. |
| `VITE_ENABLE_HMR` | No | `false` | Abilita HMR durante lo sviluppo locale standalone. |
| `PORT` | No | `3000` | Porta HTTP del server Express opzionale (`server.ts`). |
| `GEMINI_API_KEY` | No | *(vuoto)* | Chiave API lato server **opzionale** (mai esposta al browser). Se assente, il server usa automaticamente il motore locale. |
| `GEMINI_MODEL` | No | `gemini-4-hydrogen` | Modello usato dal server opzionale quando `GEMINI_API_KEY` è configurata. |

---

## Pubblicazione su GitHub e GitHub Pages

Il repository include già il workflow automatico [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml).

1. Crea un nuovo repository su GitHub (es. `mongelab`).
2. Carica il codice sul branch `main`.
3. Nel repository GitHub vai su **Settings → Pages**.
4. Nella sezione **Build and deployment → Source**, seleziona **GitHub Actions**.
5. A ogni `push` su `main` (o tramite esecuzione manuale dalla scheda **Actions**), GitHub compilerà automaticamente l'app con:
   - controllo TypeScript (`npm run lint`),
   - calcolo automatico di `VITE_BASE_PATH` (sia per repository `<utente>.github.io` sia per repository di progetto `/<nome-repo>/`),
   - modalità statica (`VITE_STATIC_ONLY=true`),
   - pubblicazione automatica della cartella `dist/` su GitHub Pages.

### Come aggiornare la versione pubblicata

1. Applica le modifiche in locale e verifica con `npm run lint` e `npm run build`.
2. Quando rilasci una nuova versione utente, aggiorna il numero di versione in:
   - `package.json` (`version`)
   - `src/config/appInfo.ts` (`version` e `releaseDate`)
   - `public/version.json` (`version`, `releaseDate`, `build`)
3. Esegui `git commit` e `git push origin main`: GitHub Actions pubblicherà automaticamente l'aggiornamento e la PWA notificherà la nuova versione agli utenti installati.

---

## Sicurezza e Privacy

- **Nessun dato personale o segreto nel codice**: credenziali e file `.env` locali sono esclusi tramite `.gitignore`.
- **Elaborazione locale**: disegni, tavole e file `.mongelab` restano nel dispositivo dell'utente e non vengono inviati a server esterni in modalità GitHub Pages.
- **Nessuna chiave API nel frontend**: l'eventuale chiave `GEMINI_API_KEY` viene letta esclusivamente lato server in `server.ts` e non viene mai inclusa nel bundle browser.

---

## Licenza

> **Nota per il proprietario del repository**: questo progetto non include ancora un file `LICENSE`. Prima di rendere pubblico il repository su GitHub, scegli e aggiungi la licenza desiderata (ad esempio **MIT**, **GPL-3.0**, **Apache-2.0**, oppure una clausola proprietaria *All Rights Reserved*) tramite il pulsante *Add file → Create new file → `LICENSE`* su GitHub.
