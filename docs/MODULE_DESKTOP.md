# MODULE_DESKTOP — il guscio per Steam (prova pratica)

Stato: **PROVA PRATICA** (spike). Obiettivo: vedere bench girare come applicazione
desktop, con salvataggi su file e mappa che non resta vuota senza internet. Scelte
nate dalla valutazione dell'infrastruttura per Steam (diario, docs/CLAUDE.md).

## 1. Perché Electron (e non Tauri)

bench usa molto WebGL (stadio, cervello, plancia di luce). Electron porta con sé lo
STESSO Chromium su Windows, macOS e Linux/Steam Deck: il 3D si comporta ovunque come
in sviluppo. Tauri usa la webview di sistema (su Linux WebKitGTK, WebGL meno
affidabile). Costo accettato: pacchetto più pesante (~150 MB). Per Steamworks
(obiettivi, overlay, Steam Cloud) esistono binding Node per Electron — fuori da
questa prova.

## 2. Struttura

```
desktop/
  package.json   # dipendenza: electron (isolata: il motore e la UI non la vedono)
  main.cjs       # processo principale: finestra, protocollo app://, salvataggi su file
  preload.cjs    # ponte SICURO verso la pagina: window.benchDesktop
```

- La UI è la stessa build di Vite (`ui/dist`), servita dal protocollo privilegiato
  `app://bench/` (standard + secure: IndexedDB, fetch, moduli ES funzionano come su
  https). Niente `file://` (i percorsi assoluti `/assets/...` di Vite si rompono).
- In sviluppo: `BENCH_DEV_URL=http://localhost:5173` fa caricare il server di Vite.
- Sicurezza: `contextIsolation`, `sandbox`, niente `nodeIntegration`; la pagina vede
  SOLO l'API esposta dal preload. La navigazione fuori dall'app è bloccata; i link
  esterni si aprono nel browser di sistema.

## 3. Salvataggi su FILE (per Steam Cloud)

- Cartella: `<userData>/saves/` (Windows: `%APPDATA%/bench-desktop/saves`). Steam
  Auto-Cloud potrà sincronizzarla senza codice aggiuntivo (configurazione di
  Steamworks, non di bench).
- Per ogni salvataggio: `<id>.bench` (il testo del codec, `saveToText`) e
  `<id>.meta.json` (meta, data, dimensione: la lista non deve leggere file da MB).
- **Scrittura atomica**: si scrive `<id>.bench.tmp`, la versione precedente diventa
  `<id>.bench.bak`, poi rinomina. In lettura, se il file principale manca, si usa il
  `.bak`. Un crash a metà scrittura non distrugge la partita.
- Gli id ammessi sono `[A-Za-z0-9_-]` (niente percorsi): il processo principale
  rifiuta tutto il resto.
- Nella UI: `FileSaveStore` (`ui/src/saves/file.ts`) implementa lo stesso contratto
  `SaveStore`. `localStore` sceglie da solo: su desktop i file, nel browser IndexedDB.
  Il resto della UI non cambia.

## 4. Mappa che non resta vuota

Le mappe usano ancora le tessere online (tile.openstreetmap.org). Sotto le tessere
c'è ora una **base vettoriale inclusa nel gioco** (confini world-atlas 50m, terra
scura su mare blu notte, nessun download): senza internet la mappa mostra terre e
mari invece del vuoto. **Decisione aperta** per la versione Steam: le mappe di città
(hub, strutture) a zoom stradale richiedono tessere vere — o un pacchetto offline
incluso (es. estratto vettoriale OSM con attribuzione ODbL, centinaia di MB) o un
fornitore di tessere commerciale, o mappe di città stilizzate disegnate dal gioco.

## 5. Collaudo automatico

`BENCH_SMOKE=1 npx electron .` (da `desktop/`, dopo la build della UI) apre l'app
VERA con i dati in una cartella temporanea, aspetta il montaggio di React e verifica:
ponte `benchDesktop` presente, interfaccia disegnata (>20 elementi), giro completo
dei salvataggi su file (scrittura, sovrascrittura con copia di riserva, elenco,
rilettura, cancellazione) e rifiuto di un id con percorso (`../../etc`). Stampa
`BENCH_SMOKE {json}` ed esce con 0 (ok) o 1. Primo esito su Windows: ok, 89
elementi, titolo «BENCH — Il mondo del calcio».

## 6. Cosa NON fa ancora (dichiarato)

Pacchetto installabile (electron-builder), Steamworks (obiettivi/overlay/Cloud),
simulazione su Web Worker, chiave AI nel portachiavi di sistema, icone e firma del
codice. La migrazione dei salvataggi dal browser ai file non è automatica: si
esporta/importa dalla schermata salvataggi.
