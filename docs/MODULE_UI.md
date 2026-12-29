# MODULE_UI.md — La grafica (visione confermata dall'utente)

> `ui/` è un GUSCIO (stesse regole di `cli/`): importa il motore come libreria, MAI logica
> di gioco. Stack: Vite + React + TS strict + Tailwind, motore **in-browser** (Web Worker),
> salvataggi IndexedDB + cloud Supabase + export file (§5). Tauri opzionale a fine corsa.
> Nessun server nostro (Supabase è BaaS: Auth + Postgres/RLS + Storage).

## 1. Principio: POCHE informazioni, un LUOGO da esplorare

- **NO pagine dense.** La home è una **dashboard essenziale** tarata sul ruolo scelto.
- Il cuore è la **MAPPA delle strutture** (SVG procedurale, cliccabile): ogni edificio apre
  il SUO dettaglio. I menu esistono ma sono secondari (nav minimale).
- Le **infrastrutture del presidente** (GAME_DESIGN §3.2, future) diventeranno upgrade
  VISIBILI sulla mappa (lo stadio cresce, il centro sportivo si amplia).

## 2. Dashboard per ruolo (solo l'essenziale)

| Ruolo | Card in home |
|---|---|
| Allenatore | prossima partita · posizione · morale squadra · infortunati · ultimo risultato |
| Presidente | cassa+budget · posizione · allerta austerità · contratti in scadenza · allenatore(fit) |
| Procuratore | cassa · reputazione · agganci · mandati in scadenza · occasioni (liberi caldi) |

## 3. La mappa per ruolo (edificio → dettaglio)

**Allenatore (centro sportivo del club):** Stadio (giornata/report/classifica) · Campo
d'allenamento (rosa/formazione/morale) · Palazzina scouting (osservatori/report) · Sede
(proposte al presidente, mercato/bid) · Infermeria (infortunati) · Settore giovanile (U22/lista).

**Presidente (il club intero):** Stadio (biglietteria/capienza) · Uffici (finanze/ledger/
alloca) · Sala trattative (acquisti/cessioni/rinnovi) · Panchina (staff/hire-fire, stile+fit)
· Centro sportivo (rosa) · [lotto vuoto: "strutture future"].

**Procuratore (l'agenzia in città):** Ufficio (clienti/mandati/investimenti) · Sala stampa
(hype/bolle) · Scrivania scouting (liberi/osservatori) · Banca (conti/ledger) · Aeroporto
(piazzamenti nei club).

## 4. Stadi di consegna

UI-0 scaffolding+worker · UI-1 allenatore (mappa+dashboard+giornata) · UI-2 presidente ·
UI-3 procuratore · UI-4 salvataggi (FATTO, §5) + polish(+Tauri). Estetica: dark gestionale,
accenti di stato (morale/pressione/forma), stemmi/kit procedurali (mondo fittizio, zero diritti).

## 5. Salvataggi (UI-4 — IMPLEMENTATO)

Formato: `SaveFile v1` del codec puro (ARCHITECTURE §4-bis). La UI (`ui/src/saves/`) parla
con un'unica interfaccia `SaveStore { list, load, put, remove }` e due backend:

| Backend | Dove | Note |
|---|---|---|
| **Locale** (`local.ts`) | IndexedDB `bench-saves` (localStorage non basta: ~2.7 MB/save) | sempre attivo, offline. **Autosave** nello slot `autosave` dopo OGNI giornata (nota "autosalvato · g.N" nella barra dell'hub) |
| **Cloud** (`supabase.ts`) | Supabase: tabella `saves` (metadati, RLS `user_id = auth.uid()`) + bucket privato `saves` (`{uid}/{id}.json.gz`, gzip nativo `CompressionStream`) | acceso solo se `ui/.env.local` ha `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`; auth **magic link / codice OTP** via email, nessuna password, nessun server nostro |
| **File** | export `.bench.json.gz` (o `.json` se il browser non comprime) / import (riconosce gzip dai magic bytes) | per backup e scambio tra dispositivi |

Flussi: menu → **Continua partita** (`SavesScreen`: tab Locale/Cloud, card con stemma,
Carica/Elimina/Esporta, Importa file, ☁️↑ locale→cloud, 💾↓ cloud→locale, login/logout) ·
hub → **💾** (`SaveDialog`: salva con nome in locale/cloud, esporta, **esci al menu**).
Schema versionato in `supabase/migrations/0001_saves.sql`. Attivazione cloud in 3 passi:
(1) creare il progetto Supabase ed eseguire la migrazione nel SQL editor; (2) Authentication
→ URL Configuration: Site URL/Redirect = origine dell'app (es. `http://localhost:5173`);
(3) copiare `ui/.env.example` → `ui/.env.local` con URL + anon key, riavviare `npm run dev`.
Semplificazioni v1: nessuna sincronizzazione automatica locale↔cloud (è esplicita, per
card); un salvataggio cloud = un blob intero (niente delta). Multi-utente: già isolato per
account dalla RLS.

## 6. Passaggio di stagione (multi-stagione — IMPLEMENTATO)

A stagione finita la barra dell'hub mostra **"⏭ Chiudi la stagione"** al posto di ▶ Gioca.
Tutto il lavoro è nel motore, **la stessa funzione della CLI** (`engine/career.ts`):
- `closeSeason(world, season, seed, year)`: le altre divisioni giocano la loro stagione
  (seed da `seed+year+indice lega`), poi `advanceOffseason` (conti, legacy, invecchiamento,
  ritiri, rinnovi/svincoli AI-passivi — anche sul tuo club —, giovani, promo/retro, budget
  del presidente). Deterministico (testato: due chiusure identiche, bande di popolazione
  come `career.test`).
- `offseasonSummary(...)`: digest **piatto** dal punto di vista del club (posizione ed
  esito ⬆/⬇/salva, classifica finale, verdetti di ogni lega — campione/promosse/retrocesse
  —, bilancio ricavi/costi/netto, cassa e budget della stagione nuova, ritiri e svincolati
  della tua rosa, giovani promossi). Salvabile: è in `SessionExtras.offseason`.
- Shell (`game.ts` `advanceSeason`): chiusura → `year+1` → nuova `Season`/runner nella lega
  in cui il club **si ritrova** (promo/retro gestite) → miglior XI → azzera lo stato
  per-stagione (offerte, trattativa aperta, viaggio, proposta curva); **restano** gazzetta,
  shortlist e **pre-accordi** (si onorano alla finestra estiva, MODULE_MARKET §8.5).
- UI: `OffseasonScreen` (classifica con zone promo/retro colorate, bilancio, "chi se ne
  va", verdetti del mondo, ⚠ austerità se cassa < 0) con un solo bottone "▶ Stagione N+1";
  la schermata **persiste nel salvataggio** finché non la archivi (ricaricando ci torni).
  Chiusura in-browser ~1-2 s sul main thread con bottone in stato "⏳ Le altre divisioni
  giocano…" (Web Worker rimandato).
- Autosave subito dopo la chiusura ("autosalvato · nuova stagione").

Semplificazioni v1 dichiarate: rinnovi del tuo club AI-passivi (il tab rinnovi in Sede è
un capitolo a sé); niente report partita/formazione (TODO UI-1).

## 7. Calendario & agenda (richiesta utente — IMPLEMENTATO)

Il tempo di gioco resta round-based nel motore; la PRESENTAZIONE del tempo vive nel
guscio. `ui/src/calendar.ts`: mappa deterministica round→data (giorno 0 = 10 agosto,
campionato la domenica dalla prima domenica ≥ 24/8, coppe il mercoledì dopo
`stage.afterRound`), `fmtDay`/`fmtDayLong`. Sessione: `day` (offset giorno corrente,
derivato dal round per i save vecchi), sincronizzato da `playRound`; estate = giorno 0.

- **Agenda** (`agendaView`): partite (avversario, casa/trasferta), turni di coppa (solo
  se in corsa), apertura/deadline delle finestre di mercato, offerte AI e proposte
  concerti in scadenza, call fissate, rapporti del DS, estate e fine stagione.
- **Teletrasporto** (`goToDay`): si salta solo in avanti e MAI oltre il prossimo impegno
  obbligatorio — la prossima partita o una call fissata (`jumpLimit`). UI:
  `CalendarScreen` (schermata 📅 dall'HUD, che mostra la data corrente).
- **Call** (`PlannedCall` in SessionExtras): i tavoli di trattativa si aprono SOLO
  all'appuntamento. Presidenti (`requestCall`, integrata in `startNegotiation`): attesa
  1-5 giorni (hash deterministico), +2 se il club venditore è blasonato (rep ≥75),
  1 al deadline day; i presidenti VECCHIO STAMPO (temperament ≥0.6 o ambition ≤0.35)
  non fanno call: ti vogliono in sede → il tavolo si apre solo col viaggio (✈ `bookTrip`,
  costo e sconto in-persona esistenti). Procuratori (`startRenewalTalk`): attesa 0-3
  giorni, sempre telefonica. Le call si annullano dall'agenda (`cancelCall`); quelle
  arretrate restano valide e si mostrano come "oggi".

## 8. Formazione con le pedine (richiesta utente — v1)

Campo virtuale SVG (verticale, prato a fasce, linee) con le PEDINE dell'XI colorate
per REPARTO (colori fissi: GK giallo, DF azzurro, MF verde, FW rosso — mai i colori
del club) + la PANCHINA a lato. v1 a slot fissi (LINEUP_SHAPE 4-4-2): l'utente decide
CHI, non dove. Interazione click-click: pedina → pedina = scambio di slot; pedina →
panchinaro = entra (gli indisponibili 🚑 non entrano; "!" ambra = fuori ruolo).
Bottone "XI dell'allenatore" = reset a bestAssignment. Engine additivo:
`runner.lineup(clubId)` (lettura pura del già persistito `lineups`); guscio:
formationView/formationSwap (validateAssignment prima di setLineup)/resetFormation.
UI: tab Formazione|Rosa nel Campo d'allenamento (`FormationPitch.tsx`). Nota
dichiarata: closeNegotiation/pre-accordi resettano a bestAssignment alla firma
(la formazione custom va rifatta dopo un acquisto). PROSSIMO (approfondimenti
concordati da esplorare): moduli/posizioni libere delle pedine, ruoli fini.

### 8-bis. LAVAGNA TATTICA a due fasi (evoluzione richiesta utente)

La formazione v1 diventa una lavagna: **pedine LIBERE trascinabili** (pointer events
SVG) su due FASI — **possesso** e **difesa** — con layout separati per giocatore
(`SessionExtras.board.{possesso,difesa}` per playerId). La **fase difensiva definisce
il modulo nominale**: le fasce verticali (GK ≥445 / DF 330-445 / MF 195-330 / FW <195
su campo 360×520) derivano i ruoli di zona → `SlotAssignment` → `setLineup` (il
portiere è vincolato alla sua zona). Engine: `validateAssignment` ALLENTATA (11 uomini,
1 GK esatto, ≥2 DF, ≥1 MF — moduli liberi: 3-4-3, 5-3-2…; test lineup-shape.test.ts);
il malus fuori-ruolo esistente resta il guardrail. Il modulo si LEGGE dalle pedine
("difesa 4-4-2 · possesso 2-3-5"). **Fit del punto** (`fitAt`): anello verde/ambra/
rosso da ROLE_SPOTS (ruoli fini × zona × lato). **Ruoli giocabili** (`playableRoles`
in core/archetypes, testati): primario dall'archetipo (le ali/terzini col LATO dal
piede, l'invertita sul lato opposto), secondari dagli attributi — mostrati sulla
pedina (sigla primaria), in panchina (niente stelle) e nel pannello. **Pannello**:
fascia parlata + archetipo + corsa + ruoli + RADAR delle abilità senza numeri
(`abilityAxes`: 6 assi, set da portiere per i GK). **Frecce dei MOVIMENTI** per
fase (toggle): path SVG per archetipo — mezzaluna della punta, sovrapposizione,
taglio dentro, inserimento, rientri e pendolo in fase difensiva. Scambi XI↔panchina
col click (chi entra eredita le posizioni in entrambe le fasi). NOTA INFRA scoperta:
il tsc di root NON copre ui/ (vite non typechecka) → nuovo script `npm run check:ui`
(tsc -p ui) OBBLIGATORIO nei gate; sanati errori UI latenti (hint delle missioni,
import doppi).

## 9. La DIRETTA (richiesta utente — IMPLEMENTATA)

La partita dell'utente si può GUARDARE (bottone "Vai allo stadio"; "Rapido" resta
per il risultato immediato). Schermo: XI di casa a sinistra e ospiti a destra
(badge ruolo + eventi che si accumulano: gol/gialli/rossi/frecce dei cambi), campo
al centro con le pedine di entrambe le squadre nei colori sociali (posizioni dai
ruoli fini), sopra la BARRA DEL MOMENTUM che si riempie coi colori delle due
squadre secondo chi spinge (xG delle ultime finestre) e dentro la TELECRONACA;
sotto, il minuto-per-minuto scrollabile (eventi veri + occasioni sintetizzate dai
tiri delle finestre, frasi da hash — deterministiche). Controlli: ritmo ×1/×2/×4,
pausa, "Al 90'", fischio finale con overlay-risultato.

**I cambi CONTANO** (motore, `season.playRoundLive` → `LiveMatchSession`): la gara
è simulata a FINESTRE con lo stesso motore xG (Poisson additivo: λ scalato sui
minuti dà la stessa identica distribuzione della gara intera — comunque la si
affetti), con tempo/forma estratti al fischio d'inizio e game-state che attraversa
le finestre. A ogni pausa ratings e stili sono RICALCOLATI dagli XI e dal piano
correnti: sostituzioni (max 5, click sull'uscente → panchina) e cambi del Piano
partita (via runner.setPlan, già esistente) muovono davvero le finestre restanti.
Cartellini/infortuni/cambi AI vengono dallo script pre-generato (buildMatchScript);
i cambi scriptati dell'UTENTE sono soppressi (decide lui; gli infortuni si coprono
in automatico dalla panchina consumando uno slot, o si resta in dieci). Al fischio:
squalifiche, infortuni, statistiche G1 (λ/tiri sommati), Elo, morale — e la coda
di giornata CONDIVISA col quick-result (afterRound nel guscio; finishRound nel
runner). Il quick-result classico resta BYTE-IDENTICO (la diretta è opt-in; le
sessioni live non si salvano: si chiude la gara prima). Test in
`live-match.test.ts` (4: chiusura giornata completa, determinismo a pari pause,
sostituzioni reali, stagione sana dopo la diretta).

### 9b. Intervallo, recupero, pagelle vive (richiesta utente — IMPLEMENTATI)

- **Intervallo**: il 45' è un'interruzione STRUTTURALE (le finestre si spezzano lì,
  la UI mette in pausa da sola, orologio "INTERVALLO"); un cambio annunciato al 45'
  entra SUBITO (gioco già fermo). Duplice fischio nel racconto col parziale.
- **Recupero**: FULL_TIME = 90 + 1-5' deciso al fischio d'inizio (hash match). Le
  quote-finestra si normalizzano su FULL_TIME → il totale-gara resta IDENTICO
  (stessa distribuzione del quick). I gol oltre il 90' sono attribuiti "al 90'"
  sulle timeline e rimappati sul cronometro vero (90+X); orologio "90+X′".
- **PAGELLE VIVE di tutti e 22** (la richiesta chiave): `LiveMatchSession.
  matchRatings()` fa girare l'attribuzione G1 VERA (accumulateMatchStats) su una
  mappa usa-e-getta coi numeri parziali (xG/tiri/eventi finora) — voto e numeri di
  OGNI giocatore sceso in campo, deterministici e senza draw, che si muovono con
  la gara. UI: chip-voto colorato su ogni riga (dal 10'), e al triplice fischio
  l'overlay PAGELLE completo delle due squadre (voto, minuti, gol/assist/parate)
  col MIGLIORE IN CAMPO. Le statistiche stagionali restano accumulate per TUTTA
  la lega come da G1.

## 10. G4 — IL MONDO CHE GIOCA (statistiche di tutti i giocatori del mondo)

Richiesta utente: "tenere le statistiche di tutti i giocatori del mondo di gioco".
Prima le altre divisioni venivano simulate IN BLOCCO a fine stagione (closeSeason)
e i loro numeri individuali buttati. Ora:

- **Interleave nel guscio**: `GameSession.others[]` tiene stagione+runner di ogni
  altra divisione, creati con gli STESSI seed storici di closeSeason
  (`seed + anno + (i+1)·1000`). In `afterRound` (quick E diretta) ogni altra lega
  disputa la sua giornata, in ordine fisso → tutto deterministico dal seed.
  Il club utente è protetto dal loro mercato AI (`RunnerOptions.protectedClubId`:
  niente saccheggi silenziosi; il mercato AI attraversa le leghe per design).
- **closeSeason legge, non risimula**: `opts.preSeasons` passa le stagioni già
  giocate; classifiche/bonus/verdetti escono dai calendari veri. Il CLI
  (`simulate-career`) resta sul percorso classico (risimula a fine anno).
- **Statistiche mondo**: `worldPlayerStats(s)` fonde gli store G1 di tutte le
  leghe (memoizzata per giornata; un trasferito di gennaio è la SOMMA delle due
  mezze stagioni — `mergeSeasonStats`). Alimenta scheda giocatore, radar
  percentili (pari-ruolo DEL campionato del giocatore, cade il vecchio "fuori
  dal tuo campionato non tracciate"), forma di mercato (`performanceFactor` su
  scala mondo) e la riga pubblica `playerSeasonLine` nel tavolo di trattativa.
- **Storico carriera**: a ogni chiusura, la stagione di OGNI giocatore del mondo
  diventa una riga compatta (`CareerSeasonLine`: anno, club, tier, pres, min,
  gol, assist, media) in `SessionExtras.careerStats` (max 15 righe/giocatore,
  i ritirati escono). La scheda giocatore mostra la tabella CARRIERA; il tavolo
  di trattativa le ultime 3 righe.
- **Salvataggi**: le altre divisioni si salvano come la tua (stagione + snapshot,
  `SessionExtras.otherLeagues`) — le loro mutazioni sono già nel mondo, al load
  si RIPRENDE (niente replay, niente doppi trasferimenti). I save vecchi non le
  hanno mai viste giocare in-season: si creano al load e recuperano le giornate
  passate in un colpo (le mutazioni arrivano una volta sola, come arrivavano in
  blocco a giugno).
- **Nota di compatibilità**: il mercato AI delle altre leghe ora muove il mondo
  DURANTE l'anno, non più tutto a giugno — una carriera con lo stesso seed
  evolve diversamente da prima (determinismo e bande di calibrazione intatti:
  la calibrazione misura leghe isolate e il runner utente non ha draw in più).

### 10b. Classifiche vive di tutto il mondo (follow-up G4)

Dal chip Posizione il pannello classifica ora ha UNA SCHEDA PER DIVISIONE (la tua
marcata ★): tabella aggiornata giornata per giornata, CAPOCANNONIERI (top 5, gol
+assist) e MIGLIORI PAGELLE (top 3, media con ≥3 presenze) di ogni campionato —
`worldTables()` legge classifiche e store G1 veri dei runner interlacciati.

### 10c. Pannello leghe ingrandito (richiesta utente)

Modale a due colonne (max-w-5xl): classifica con intestazioni a sinistra; a
destra capocannonieri TOP 10 (presenze e assist sotto il nome), re degli assist
(top 5) e migliori pagelle (top 5, media colorata). Righe a due piani — nome
sopra, club · ruolo sotto — primo posto in ambra, i giocatori del club utente
evidenziati in verde.

## 11. La scheda giocatore v2 — giudizi, non numeri (richiesta utente — IMPLEMENTATA)

Dalle slide dell'utente (scheda giocatore + scala dei livelli). In UI il numero
(overall) non esiste: esistono il GRADINO, la CONOSCENZA e il GIUDIZIO. Modulo
`ui/src/game/scheda.ts` (vista `SchedaView`), scala in `ui/src/band.ts`, resa in
`modals/PlayerCard.tsx`.

- **Scala dei gradini (9)** — soglie sull'overall derivato, coi nomi dei campionati
  del mondo procedurale: ≥90 Fuoriclasse mondiale · ≥83 Top in Europa · ≥77 Titolare
  da big · ≥71 Rotazione di una big · ≥64 Titolare da {T1} · ≥58 Rotazione di {T1} ·
  ≥53 Top della {T2} · ≥46 Titolare da {T2} · sotto, Categoria inferiore. Tarate sulla
  distribuzione reale (XI mediano T1 ≈ 68, XI delle big ≈ 84-89, XI T2 ≈ 56). Anche il
  potenziale è un gradino ("Potrebbe valere: …"), mostrato solo se sopra il presente.
  Legenda dei 9 gradini richiamabile dalla scheda (`<details>`).
- **Conoscenza (5 livelli)** — piena (i tuoi) · buona (≥10 oss.) · parziale (≥5) ·
  scarsa (≥1) · sconosciuta (0), da `s.observations` (partite contro, rapporti del DS,
  tavoli di trattativa). Con conoscenza bassa: il gradino diventa una FORBICE tra due
  estremi, le bande sugli attributi si allargano, uno o due attributi sono "Da
  verificare", il valore è un intervallo, l'etichetta di carattere può essere sbagliata
  (SPEC §11.8). Tutto il rumore è un hash deterministico su (playerId|chiave) — zero
  draw del flusso di sim, stesse sigma di `scouting/report.ts`.
- **Profilo tecnico** — i 6 attributi chiave del ruolo, ordinati per stima, con
  giudizio-voto (Eccellente ≥85 · Ottimo ≥75 · Buono ≥65 · Discreto ≥55 · Limitato) e
  barra-banda che mostra il margine dell'osservatore. Le barre esatte spariscono.
- **Carattere** — chips (archetipo · etichetta · tratto distintivo), frase di sintesi,
  un Pro e un Contro dai tratti estremi; RADAR qualitativo a 6 assi senza numeri
  (SPEC §11.8) solo per i tuoi con `clubSeasons ≥ 1` ("Emerso in N stagioni…").
- **Cosa dice lo staff** — 2-3 voci da template deterministici ancorati a fatti veri
  (attributo migliore, tenuta fisica, cartella clinica, potenziale, osservazioni), con
  fonte e affidabilità: vice allenatore/preparatore/capo scouting per i tuoi,
  osservatore per gli altri.
- **Mercato** — valore a forbice (ampiezza dalla conoscenza), ingaggio esatto solo per
  i tuoi (stima con ≥ conoscenza parziale, altrimenti "riservato"), interesse contato
  DAVVERO (club a cui alzerebbe l'XI nel ruolo, con reputazione compatibile → "N club
  di {lega}"), riga del procuratore da ambizione/lealtà (o auto-rappresentato).
- **Numero di maglia** — derivato, mai memorizzato: assegnazione deterministica per
  club (pool per ruolo, anziani prima, fallback primo numero libero). `shirtOf()`.
- **Pannello ATLETA (il fisico senza voti)** — ai numeri-voto si sostituiscono
  numeri-MISURA, dati di gara e confronti: velocità di punta in km/h derivata da
  `pace` (27.5 + pace·0.085, forbice dalla conoscenza, secca per i propri), altezza
  (derivata, physique), STACCO come giudizio da bordocampo (imperioso/buono/da terra,
  da forza+altezza — per i GK il gioco aereo — più i duelli aerei VERI se ≥8),
  km/gara reali, e fino a 2 frasi-confronto dai percentili d'attributo vs pari ruolo
  del suo campionato («tra i più veloci del campionato», «motore raro»…).
- **Proiezione a forbice e verdetto** — il «Potrebbe valere» secco diventa una
  PROIEZIONE tra due gradini (sigma del potenziale = max(3, sigma·1.4): il potenziale
  resta incerto ANCHE per i propri, GAME_DESIGN §7), che converge osservando. Per gli
  under 23 un VERDETTO da taccuino — Predestinato / Da big / Futuro titolare / Da
  seguire / Curiosità — da proiezione + percentile sui COETANEI del mondo; con
  conoscenza bassa il verdetto resta prudente («Da seguire») qualunque sia il talento
  nascosto. Per i PROPRI giovani in finestra di realizzazione (SPEC §11.12) con pochi
  minuti, avviso ambra «la finestra si sta chiudendo» con i minuti veri.
- **Indizio di curva nello staff** (SPEC §11.11: la curva si INTUISCE, mai si legge) —
  per i propri (sempre) e per gli osservati con conoscenza buona (70% di accuratezza
  via hash): «maturazione lenta», «ha bruciato le tappe», «c'è una molla dentro»,
  «tipo da carriera lunga». Il lineare non genera voci.
- La scheda si apre per QUALSIASI giocatore del mondo (prima solo i propri; morale
  solo per i tuoi). Stagione, carriera, heatmap sgranata e percentili restano come
  prima (già su scala mondo, coi loro gate di osservazioni).

### 11-quater. La MENTE DI GIOCO — cervello 3D in testa alla scheda (prototipo utente "bench-lavagna")

Prima sezione della scheda (modale e Rosa embedded), il resto invariato. Porting del
`brain3d.js` del prototipo in `ui/src/Brain3D.tsx`; dati derivati PURI in
`ui/src/game/brain.ts` (`brainView`), mai memorizzati.
- **5 aree** (visione, tecnica, tattica, carattere, istinto) × 21 caratteristiche (per
  i portieri l'area tecnica usa riflessi/presa/uscite/1c1/freddezza).
- **Luminosità = TIPICITÀ, non bravura** (regola G2): per le aree tecniche/tattiche/
  istinto è la FORMA degli attributi — media degli attributi del tratto meno la media
  di TUTTI gli attributi del giocatore (stessa logica di `playerArchetype`), quindi due
  giocatori con lo stesso profilo a livelli diversi si accendono uguali. Il carattere
  viene dalla personalità vera (leadership, composure→freddezza, ambition, temperament).
- **Nebbia = conoscenza** (`conoscenzaOf`, pct): un tratto è "noto" se
  `visibilità = sig·0.6 + hash·0.4 > 1 − pct·1.1` (sempre noto a conoscenza piena);
  per i non tuoi la tipicità prende rumore deterministico ∝ (1 − pct) — osservare
  la rende vera. I tratti spenti restano grigi ("Ancora da scoprire").
- **Sinapsi** = 20 coppie di tratti usate insieme; visibili se entrambi noti e
  peso `sigA·sigB > 0.18`. **Impulsi** = testa del momento (morale; < 0.45 = nervoso:
  impulsi irregolari che si arrossano).
- **Didascalie** (hover): per i tuoi i conteggi VERI della stagione del tratto
  (dribbling, tiri, duelli aerei vinti, passaggi chiave/progressivi, recuperi,
  contrasti vinti, intercetti, respinte); senza stagione, una frase dalla forma; per
  gli osservati "notato in k delle n partite viste"; il carattere con frasi
  d'archivio per livello. Mai un numero di bravura.
- **Tecnica**: un renderer per istanza RIUSATO tra un giocatore e l'altro (la Rosa
  cambia scheda a ogni click: niente contesti WebGL accumulati), rebuild del solo
  gruppo; dispose + `forceContextLoss` all'unmount; `prefers-reduced-motion` ferma
  impulsi, respiro e autorotazione; etichette delle aree sempre visibili (il colore
  non è mai l'unico segnale); filtro per area coi conteggi noti/totali.
- **Ritocchi dopo il primo sguardo (feedback utente)**: cervello un filo a SINISTRA del
  centro e sollevato sopra i filtri (viewOffset +6% x / +6% y, zoom 0.88) — prima
  usciva dal bordo destro. **Scheda omogenea**: tutti i riquadri nel vetro blu notte
  del cervello (`.pc-glass`, titoletti `.pc-h` col pallino d'accento), riquadri
  interni `bg-white/4 border-white/10`, finestra modale in gradiente notte; la
  testata perde i DOPPIONI (numero e nome stanno nell'HUD del cervello, la barra
  della conoscenza nel riquadro «Quanto lo conosci») e diventa «Chi è» + «Livello
  stimato». **Heatmap nello stile del prototipo**: campo verticale a strisce
  (attacco in alto), calore da giallo ad arancio-rosso su canvas (somma di
  gaussiane sulla griglia vera, normalizzata e colorata), righe bianche; sfocata
  sotto le 3 osservazioni.

### 11-quinquies. Lavagna pre-partita — Fase 2: PRONTEZZA, FORMA, CANDIDATI, DIAGNOSI

Dal prototipo "bench-lavagna" (piano a 3 fasi approvato). Principio: la bravura non
si mostra; lo STATO del momento sì, in parole, mai sommato in un voto.

**Dato nuovo nel motore (unico)**: archivio `recentForm` del runner — per giocatore
le ultime 6 gare di CAMPIONATO `{ r: giornata, m: minuti, v: pagella }`, scritto da
`accumulateMatchStats` (parametro opzionale; la mappa usa-e-getta delle pagelle live
non lo passa). Zero estrazioni RNG: i risultati restano byte-identici. Stato a parte
(NON dentro `PlayerSeasonStats`, che `mergeSeasonStats` somma campo per campo).
Salvato nell'istantanea del runner (`RunnerSnapshot.recentForm`, opzionale: i
salvataggi vecchi ripartono vuoti). Lettura: `runner.recentForm(playerId)`.

**Prontezza a 4 voci, livelli 0-4** (`ui/src/game/readiness.ts`, derivata pura):
- **Fisico** = 4 − carico − affaticamento: carico = minuti nelle ultime 2 giornate di
  club / 180 (>0.9 → −1; ≥32 anni con carico pieno → −1 in più), affaticato da coppa
  → −2. Infortunato → 0.
- **Ritmo** = minuti nelle ultime 3 giornate del club / 270 (70%) + quota stagionale
  sui minuti possibili (30%).
- **Testa** = morale.
- **Tattica** = giudizio verde/ambra/rosso della lavagna sulla posizione (verde 4,
  ambra 2, rosso 1). Parole: `LEVELS` del prototipo (Esausto…Al top, Arrugginito…
  Lanciato, Giù di morale…Carico, Mai fatto…Il suo ruolo).
- **Rischio** (badge): infortunio in corso, o propensione agli infortuni alta con
  carico pieno → "Da gestire".

**Forma "ultime 5"**: le ultime 5 giornate del club; per ognuna la pagella del
giocatore → ★ (≥7.5 decisivo), + (≥6.5), = , − (<5.5), vuoto = non ha giocato.

**UI lavagna**: barra della partita in testa (avversario, casa/trasferta, giornata,
stile del loro allenatore, il pericolo n°1 da `matchupView`); stato della squadra in
parole (pronta/da gestire, punti deboli); pannello CANDIDATI per la pedina scelta
(dal più abituato al ruolo al meno: 4 stati a pips colorati + parola, forma, badge
rischio, "Schiera qui" = `boardSwap`, "Confronta" a due); riquadro «Come sta la
formazione» con i punti deboli (fuori ruolo, testa altrove, stanchi, arrugginiti,
duello a rischio sul pericolo n°1, troppi a rischio insieme). Il colore non è mai
l'unico segnale: ogni stato ha la sua parola.

### 11-sexies. Lavagna pre-partita — Fase 3: PLANCIA DI LUCE, INTESA, MINACCE, STAFF

- **Plancia di luce 3D** (`ui/src/Pitch3D.tsx`, porting di `pitch3d.js`): interruttore
  «Plancia 3D» sulla lavagna, ACCANTO alla 2D (la 2D resta l'editor delle due fasi;
  la 3D è da leggere). Lastra di vetro con le righe luminose; ogni titolare è una
  COLONNA DI LUCE alta quanto è pronto (media dei 4 livelli, solo per l'altezza: mai
  mostrata) con 4 anelli dal basso (fisico, ritmo, testa, tattica) colorati per
  livello; sinapsi d'INTESA con impulsi; zone ROSSE delle minacce col tubo del duello
  e, se il duello è a rischio, la scia fino alla nostra porta; viste «Dietro la porta /
  Dall'alto / Dalla panchina»; click su una colonna (o sulla sua etichetta) =
  selezione → pannello candidati; passando su un candidato compare la sua colonna
  OLOGRAFICA in anteprima. Coordinate dalla fase mostrata sulla lavagna. Un renderer
  per istanza, creato all'apertura e distrutto alla chiusura; loop fermo a vista
  nascosta; reduced-motion; senza WebGL la 2D resta.
- **Intesa (SOLO informativa, nessun effetto sul motore)** — `intesaOf` in
  `ui/src/game/staffboard.ts`: per coppie di titolari VICINI sulla lavagna (2 vicini
  più prossimi per giocatore), 0.15 + 0.35·min(stagioni insieme nel club)/3 + 0.40·
  quota delle ultime giornate giocate entrambi (forma recente, ≥30') + 0.10 se stessa
  nazionalità; ×0.6 se uno dei due è ancora in ambientamento dopo il trasferimento.
  Sotto 0.35 = coppia fragile (ambra a scatti); ≥2 coppie fragili nello stesso
  settore → punto debole.
- **Minacce**: le 3 più pericolose dell'XI avversario (FW/MF per `duelThreat` ≥0.3),
  ciascuna assegnata al TUO titolare che la marca meglio (stesso punteggio del duello
  di giornata: gap di velocità e stile di corsa ×0.7 + marcatura ×0.3), senza
  ripetere; esito «favorevole / da seguire / a rischio» (<0.35 / <0.5 / oltre).
- **Staff** (le persone VERE di `club.staff`): affidabilità dalla qualità (≥70
  Affidabile, ≥45 Discontinuo, sotto «Da prendere con le pinze»). Il **vice** propone
  fino a 3 cambi: per ogni posto confronta titolare e candidati disponibili con un suo
  giudizio = prontezza + livello STIMATO con rumore deterministico ∝ (100 − qualità)
  — può sbagliare; «Applica la proposta» esegue gli scambi. Il **preparatore** parla
  di fisico e ritmo (stanchi, a rischio, fermi da tempo); il **vice** firma anche
  l'analisi dei duelli chiave. «Come sta la formazione» tiene il resto (indisponibili,
  fuori ruolo, testa, coppie fragili).

## 12. Cromatura dei menu (richiesta utente: "è tutto piatto" — IMPLEMENTATA)

Tre materiali in gerarchia visiva, definiti UNA volta in `index.css` e ereditati
dai mattoncini (`bits.tsx`): `card-su` (pannello sollevato: gradiente verticale,
filo di luce sul bordo alto, ombra morbida), `sub-card` (scatola incassata dentro
i pannelli), `stat-card` (mattonella dei numeri). Il colore sociale arriva via
`--accent` sul root (niente prop drilling): la `BackBar` diventa TESTATA di
sezione (fascia col velo d'accento che sfuma, bottone ← a pillola), nuovo
componente condiviso `Tabs` (sede, campo) con la lineetta d'accento che SCIVOLA
sotto la voce attiva (misurata sul DOM, larghezze libere), `Chip` con tacca
d'accento. Pin dell'hub (`CityHub`): MEDAGLIONE scuro bordato del colore
struttura (32px, tratteggiato per i cantieri "in costruzione") che si ILLUMINA
su hover insieme all'etichetta (`city-label-hot`, var `--pc` dal marker);
etichette più leggibili (11px bold, ombra). Le altre mappe (mercato/estate/
commerciale) conservano l'svg nudo con hover scale. Tutto rispetta
`prefers-reduced-motion`; zero logica toccata.

§12-bis (richiesta utente): le EMOJI-icona spariscono dai punti caldi — i pin
del planisfero estivo diventano medaglioni `hub-badge` con icone Material
(terrain verde ritiro / travel azzurro tour, scelta che pulsa col suo colore
via `--pc`, fratelli in grayscale), tooltip e pannelli usano la stessa grafia
(`icHtml`); nel mercato tab, stati dei tavoli, chat e bottoni passano a `Ic`
(search/star/psychology/table_restaurant, business_center, task_alt, ink_pen,
handshake, mail) e l'umore ai tavoli è `moodIcon()` condiviso in bits.tsx
(sentiment_* colorato, via le faccine); stesso giro sul tavolo rinnovi
(ContractsPane). SCROLLBAR custom globali in index.css: sottili e scure
(scrollbar-width/color standard + fallback ::-webkit per Safari) — valgono
anche dentro le modali. Restano emoji solo dove sono CONTENUTO (cartellini
🟨🟥, semafori finanze, soddisfazione sponsor).

§11-ter — Rosa MASTER-DETAIL (richiesta utente): il tab Rosa non è più una
tabella+modale ma lista asciutta a sinistra (chip di reparto colorato + nome,
raggruppata GK→FW, riga attiva con filetto d'accento, frecce ↑/↓) e a destra la
SCHEDA vera incorporata. `PlayerCardBody` estratto da PlayerCard (prop
`embedded`): in embedded il radar dei percentili apre la scheda in alto al
centro e il pannello "Sul campo" tiene solo la heatmap; la modale resta
identica ovunque altrove (mercato, classifiche, formazione) — un solo corpo,
due gusci.

## 13. KPI e grafici "LED" (richiesta utente — IMPLEMENTATA)

Nuovo `ui/src/Spark.tsx`, quattro mattoncini al neon (SVG puro, alone
drop-shadow, animazione di tracciamento .spark-draw, reduced-motion ok):
`Spark` (linea con invert/domain/refValue — la classifica ha l'1 in alto),
`FormStrip` (pallini V/N/P accesi), `GaugeArc` (arco con soglia d'allerta),
`MinutesRing` (anello % minuti). CONSIGLIO vivo (`consiglioView` in game/hq.ts,
tutto DERIVATO, zero storage): posizione giornata-per-giornata (classifica
incrementale pura dai fixtures giocati, riferimento tratteggiato = posizione
attesa dalla reputazione), forma ultime 5, gauge monte ingaggi+ammortamenti vs
cap UEFA (sustainability/FISCAL), 6 mattonelle KPI (morale rosa, età media,
riempimento, soddisfazione sponsor, tifosi nel mondo, contratti in scadenza),
"ordini del giorno" (slot sponsor scoperti + missioni impero). SCHEDA:
anello minuti in testata (minutesPossible = 90 × giornate giocate — si lega
alla crescita: giovane che non gioca = anello rosso) e linea LED della media
voto per stagione nel pannello Carriera (domain 4.5-8, tratteggio = 6).
FINANZE: pannello "Botteghino per settore" (botteghinoSettori in game/finance):
per ogni settore prezzo €, barra incasso led e riempimento — il legame coi
prezzi per settore dell'Ufficio Marketing (MODULE_STADIUM §3.4).

## 14. Stile "CURVA POP" — la locandina del gioco (richiesta utente — FASE A)

Riferimento: la locandina (il seggiolino blu della gradinata con "Bench" a graffito
crema contornato di nero che cola, corona e sottolineatura gialle a spray, cemento
grigio con le strisce gialle sui gradini, sole e ombre nette) e il prototipo utente
`bench-divise` (stile adattato: il fondo è il CEMENTO della locandina, non la carta).

**Kit riusabile** (`ui/src/index.css`, sezione «curva pop»), tutto sotto `.pop`:
- `.pop` — fondo cemento: grigio caldo con grana (SVG feTurbulence), strisce gialle
  da gradino, testo inchiostro; caratteri inclusi nel gioco (`@fontsource`, offline).
- `.pop-card` — riquadro crema col bordo bianco spesso, ombra nera NETTA e un pezzo di
  nastro adesivo giallo in cima (`.pop-card.no-tape` senza).
- `.pop-seat` — il SEGGIOLINO blu: palco delle anteprime (blu con luce, bordo
  inchiostro, angoli tondi da seduta stampata, due viti).
- `.pop-btn` (+ `.y` giallo, `.b` blu) — pulsante da manifesto, ombra piena,
  "schiacciato" al click; `.pop-chip` scelte piccole (`aria-pressed` = giallo);
  `.pop-tab` le schede.
- `.pop-h` — titolo Anton con la sottolineatura gialla A SPRAY che cola;
  `.pop-quote` battuta scritta a mano (Caveat); `.pop-tag` scritta a pennarello
  (Permanent Marker); `.pop-label` etichetta Barlow Condensed.
- `.pop-fig` — "figurina" inclinata (alterna ±1°), per miniature ed elenchi.
- `<Splat>` (`ui/src/pop.tsx`) — lo schizzo di vernice spray (macchia, colature,
  goccioline), deterministico dal seme.
- Movimento: tutto rispetta `prefers-reduced-motion`.

**Primo uso — l'Atelier delle divise** (`KitAtelier`), invariato nelle funzioni:
palco-seggiolino con la divisa come FIGURINA ADESIVA (maglia + pantaloncini +
calzettoni derivati dai colori: pantaloncini = dettaglio, calzettoni = corpo con
righe del dettaglio), editor a schede su riquadro crema (Colori e motivo con le
miniature dei 24 motivi · Sponsor e stile · Trama e forme), proposte dello sponsor e
archivio come figurine, verdetto della piazza come battuta della curva, e la
PRESENTAZIONE al lancio (la maglia che cade sul seggiolino tra gli schizzi spray, la
battuta della curva, l'incasso).

**Fasi B+C — il prototipo 1:1** (feedback utente: "me lo devi fare così, con tutte
le animazioni"; motore in MODULE_STADIUM E-quater). L'atelier diventa il magazzino
del prototipo: le QUATTRO divise in alto (`.pop-kt`, figurine con stato Pronta / da
rivedere / problema / Presentata, la scelta si alza in giallo); il PALCO scuro
(`.pop-stage`) con la divisa intera (`KitArt`: maglia, pantaloncini, calzettoni),
"Gira la maglia" e la miniatura dell'altro lato; la divisa GIRA su se stessa
(`.pop-big.flip`, scaleX 0.45 s) a ogni cambio di divisa, di lato o di scheda che
cambia lato; sei schede (Colori e motivo · Colletto e maniche · Stemma e sponsor ·
Nome e numero · Pantaloncini e calzettoni · Forme e stile), colori dalla palette
della curva coi nomi ("Blu seggiolino", "Giallo spray"…) + il picker; il parere
della curva coi controlli (`.pop-checks`) e il magazzino col prezzo della replica
(`.pop-money`); Presenta la divisa / Ispirami / Scarica immagine / Ripristina; la
presentazione a tutto schermo. Le variabili `--pop-*` vivono su `:root` (la
presentazione è un portal fuori da `.pop`); `.pop-pad` dà margini e angoli al
contenitore. Caratteri in più: Big Shoulders Stencil Display (numeri) e Barlow (testo).

**Fase D — il tema su TUTTO il gioco** (richiesta utente: "ogni sezione ha lo scotch
che la mantiene, la voglio così… rifai tutta la grafica del gioco"). Strategia a due
livelli, così nessuna schermata resta indietro:
1. **Base globale** (`index.css`, «TEMA CURVA POP SU TUTTO IL GIOCO»): Tailwind v4
   legge i colori da variabili, quindi `:root` RIDEFINISCE le scale zinc (invertita:
   950 = carta, 50 = inchiostro), emerald/amber/red/sky (scurite per stare sulla
   carta). Ogni `card-su` diventa riquadro crema col bordo bianco, ombra d'inchiostro
   e SCOTCH giallo; `sub-card`/`stat-card` riquadri con bordo d'inchiostro; titoli
   Anton; `.sec-head` (BackBar) con il titolo evidenziato in giallo e il bottone
   `.pop-back`; le schede (`.tab-row`, `Tabs`) diventano pillole (`aria-pressed` =
   inchiostro + testo giallo); `.pop-bg` il cemento come fondo pagina.
   I bottoni d'azione del vecchio tema (`button.text-zinc-950` con fondo-accento)
   diventano bottoni da cartellone gialli con bordo e ombra; i titoli tinti col
   colore del club tornano inchiostro.
2. **I "palchi scuri" restano scuri**: mappe Leaflet, viste three.js
   (`div:has(> canvas)`) e tutto ciò che porta `.theme-dark` riprendono la scala
   ORIGINALE di Tailwind — la notte della città e le luci 3D non si toccano.
- **Accento leggibile**: `inkAccent()` (`pop.tsx`) porta l'accento del club
  (`hsl(h s% 64%)`, pensato per il fondo scuro) a luminosità 32 % per il TESTO sulla
  carta; App passa `acc` alle schermate chiare, `id.accent` resta ai 3D.
- Grafici (`Spark`, `charts`): i colori fissi diventano `var(--color-…)`, quindi
  seguono il tema (chiari sulla carta, originali dentro `.theme-dark`).
- Ritoccate a mano in questa fase: **menu principale** (scena notturna invariata,
  BENCH a stencil con ombra blu, voci come bottoni da cartellone su un cartello
  con lo scotch, "in arrivo" tratteggiate), **vetrina dei club** (cemento spruzzato
  coi colori del club, stemma su figurina, mappa su riquadro, dati in inchiostro),
  **tavolo degli sponsor**, **Sede** (cruscotto e tutte le schede), nome del club
  sulla mappa-hub (crema con ombra d'inchiostro).
- **Fase D, 2° passo — il tratto d'inchiostro ovunque**: regole globali a
  specificità zero (`:where`) che non toccano palchi scuri né `.pop`: i pannelli
  `rounded-xl/2xl border` prendono bordo e ombra d'inchiostro, i pannelli in vetro
  sulle mappe (`backdrop-blur border`) anche; i bottoni con bordo diventano bottoni
  da cartellone (bordo, ombra, "schiacciati" al click); select e campi di testo con
  bordo d'inchiostro. Il fondo bianco di bottoni e campi sta in `@layer components`,
  così un fondo dato da un'utility (stato scelto, avviso) vince sempre.
  `.pc-glass` (lavagna, scheda giocatore) è un PALCO SCURO (`theme-dark`), su
  carta pieno con bordo/ombra d'inchiostro. **Agenda** rifatta: un foglio di
  calendario (`.cal-day`: oggi in giallo, le partite col bordo spesso, i giorni
  bloccati tratteggiati, "Salta qui" bottone da cartellone); `BackBar` accetta
  `right` per aiuto/data in testata. Mercato e Ufficio Commerciale: titolo sulla
  mappa in crema con ombra d'inchiostro, accento scurito (`inkAccent`) nei pannelli.
- **Fase D, 3° passo — feedback utente** ("usa un'immagine simile per lo sfondo; il
  menu e la home del club con la mappa rifalli come stavano, il resto va bene"):
  - Lo sfondo di `.pop-bg` e `.pop` è ora **`public/wall.jpg`**, un MURO DI CEMENTO
    grigio con macchie, sporco, crepe, colature e graffiti sbiaditi inventati,
    generato in modo procedurale e seminato da `ui/tools/wall/` (nessuna foto di
    terzi); niente più strisce gialle dei gradini.
  - **Menu iniziale** e **home del club sulla mappa** tornano COME ERANO (codice
    ripristinato): la radice porta `theme-dark theme-orig` = tavolozza scura
    originale e carattere di sistema di prima; i titoli Anton e tutte le regole
    globali del tema non li toccano (`:not(.theme-orig *)`, `.theme-dark *`).
- **Fase D, 4° passo — la DIRETTA**: il tabellone è un palco scuro (`.live-board`:
  notte blu, cornice e ombra d'inchiostro) coi nomi delle squadre in Anton nei loro
  colori (`.live-team`), il risultato in cifre stencil gialle su LED nero
  (`.live-score`), il minuto/INTERVALLO come etichetta gialla a pennarello
  (`.live-clock`) e la barra del momentum dentro; campo con cornice d'inchiostro
  (`.live-pitch`); colonne e cronaca coi colori del club scuriti (`inkAccent`);
  Gioca/Fischio finale bottoni gialli, velocità come chip (`aria-pressed`), cronaca
  su foglio bianco (`.live-feed`); il fischio finale è un foglio crema con lo scotch
  e il risultato evidenziato a spray. **Bug corretto**: `liveFinish` azzera
  `session.live`, quindi la schermata cadeva su "La diretta non è disponibile" e le
  PAGELLE non comparivano mai — ora la vista resta congelata sull'ultimo minuto.
- **Fase D, 5° passo — FINE STAGIONE e SALVATAGGI**: la fine stagione sta sul muro
  (`pop-bg`): titolo a spray, la striscia dei colori del club, il VERDETTO come
  adesivo storto (`.season-verdict`: giallo se promossa, rosso se retrocessa, bianco
  se resta), i riquadri crema con lo scotch, la tua riga in classifica in giallo
  (`.season-mine`), bottone giallo per la stagione nuova. "Continua partita":
  `pop-back` verso il menu, Locale/Cloud come chip, ogni salvataggio una striscia
  crema inclinata (`.save-row`) con l'etichetta "auto" a pennarello (`.save-auto`),
  icone come chip e "Carica" giallo. La finestra Salva della home-mappa resta COME
  ERA (fa parte della home ripristinata).
- Prossime, una alla volta con foto: calendario, staff, marketing, giovanili,
  mercato, campo, scheda giocatore, diretta, fine stagione, finestre modali
  (restano colori fissi `#34d399`/`#f87171`/… da portare alle variabili).
