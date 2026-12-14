# MODULE_MARKET.md — Mercato tra club (Fase 2b)

> Spec di `src/market/` per i trasferimenti a titolo definitivo (GAME_DESIGN §6.4, §4).
> Trattativa **single-shot** (l'IA risolve in un colpo: accetta/contro-offre/rifiuta; la
> negoziazione multi-passo interattiva è Fase 4). Prestiti = Fase 3+.

## 1. Prezzo richiesto dal venditore (`askingPrice`)

```
base = baseMarketValue(overall, età, potential, anniResidui)     // §6.4, già in value.ts
importanza = 1 + IMP_K · max(0, overall − mediaRosa) / 10        // i big costano oltre il valore
carattere  = 1 + ATTACH · loyaltyPres? no: presidente venditore:
             + PREMIUM_COMPOSURE · (composure − 0.5)              // il lucido non svende
             − DISCOUNT_AMBITION · (ambition − 0.5)               // l'ambizioso reinveste, vende
ask = base × importanza × clamp(carattere, 0.8, 1.5)
```
Contratto in scadenza (≤1 anno) già schiacciato da `baseMarketValue` (fattore residuo).

## 2. Esito della trattativa (`negotiateTransfer`, single-shot)

L'acquirente offre `bid`. Il venditore IA:
- `bid ≥ ask` → **accetta**;
- `bid ≥ ask × SOFT (0.85)` → **contro-offerta** a `(bid+ask)/2`; l'acquirente-presidente
  accetta la contro se rientra nel budget e nel suo carattere (ambizioso sì, prudente solo
  se ≤ ask×0.95); il fumantino può rompere (prob. `temperament × 0.2`);
- sotto → **rifiuta** («non è in vendita a queste cifre»).
- Il giocatore deve poi accettare il contratto (riuso `expectedWage`; rifiuto se il club
  compratore ha reputazione ≪ attuale e lui non è in scadenza — semplice gate `REP_GAP`).

## 3. Esecuzione (`executeTransfer` — unico a muovere giocatori, con `signing.ts`)

- Rose: rimozione dal venditore, aggiunta al compratore; vecchio contratto cancellato,
  nuovo creato (`ct-tr-<anno>-<n>` deterministico); commissione agenzia come in 1b.
- **Soldi**: compratore `cash −= fee`, `transferBudget −= fee`, ledger `transfer_in`;
  venditore `cash += fee`, ledger `transfer_out`. Vincoli PRIMA (mai violati):
  `fee ≤ transferBudget`, `fee+commissione ≤ cash`, ingaggio nel monte, quote §6.5/`nonEuCap`.

## 4. Ambientamento (GAME_DESIGN §5 — adattabilità + pressione del cartellino)

Alla firma il giocatore riceve `transferStatus` (core, transiente, persistito):
```
rampTotal     = round( RAMP_MIN(3) + RAMP_SPAN(14) · (1 − adaptability) )   // giornate
rampRemaining = rampTotal
pricePressure = clamp( FEE_K(0.6) · max(0, fee/base − 1) · (repCompratore/100), 0, 0.5 )
```
Effetti per-partita (`matchStrength`):
- contributo × `(1 − RAMP_MALUS(0.10) · rampRemaining/rampTotal)` — il nuovo rende meno
  finché non si ambienta (3-17 giornate secondo adattabilità);
- pressione efficace del giocatore = pressione piazza + `pricePressure` → filtrata dal
  CARATTERE via `pressureEffect` (SPEC §18): il fragile strapagato affonda, il leader la
  converte, il menefreghista non la sente.
Decadimento: a ogni giornata giocata dal club `rampRemaining−−`, `pricePressure × 0.85`;
a rampa esaurita `transferStatus` si rimuove. Svincolati (1b): rampa sì, pricePressure 0.

## 5. CLI (ruolo manager: propone, il presidente esegue — GAME_DESIGN §3.1)

`bid <pos. classifica> <n. giocatore>` nel `manage`: proposta al presidente → verdetto
(budget/quote/merito come 1b + fee dal §2) → racconto della trattativa. Le **cessioni**
arrivano con la modalità presidente (2c): il manager non controlla le vendite.

## 6. Validazione

- Vincoli mai violati su N trattative (budget/cassa/monte/quote, entrambi i lati).
- Carattere venditore: il lucido spunta di più, l'ambizioso vende più facilmente.
- Scadenza: fee crolla con ≤1 anno di contratto.
- Ambientamento: adaptability alta → rampa corta; strapagato fragile in big → resa giù,
  stesso trasferimento con leader → assorbito; ramp scade e si pulisce.
- Career gates invariati (l'IA non fa mercato attivo: solo l'utente muove giocatori).

## 7. Mercato AI ATTIVO (M1-M2, richiesta utente: "attivo ed entusiasmante")

> Stato: IMPLEMENTATO in `market/ai.ts` (puro, RNG iniettato). Il mondo compra e vende
> da solo nelle finestre; i club AI bussano alla porta dell'utente.

### 7.1 Finestre di mercato
`MARKET_WINDOWS`: **estiva** = giornate 1-4 (la stagione parte col mercato aperto, come
agosto), **invernale** = giornate 18-22. `marketWindowOpen(round, totalRounds)` scala
sulle stagioni corte. Fuori finestra: nessun trasferimento.

### 7.2 Bisogni di rosa (`squadNeeds`)
Per club e reparto (GK/DF/MF/FW): urgenza = carenza numerica rispetto a SQUAD_COMPOSITION
+ qualità media del reparto sotto la media rosa + invecchiamento (titolari 30+). Ordinati
per urgenza; il club AI compra dove ha più bisogno.

### 7.3 Giro di mercato AI (`aiMarketRound` — una chiamata per giornata di finestra)
Per ogni club AI della lega in gioco (mai il club utente, né come compratore né come
venditore): probabilità per giornata (`DEAL_CHANCE` 0.10, ×1.6 nell'ultima giornata di
finestra — deadline). Flusso: bisogno più urgente → target = miglior giocatore di quel
ruolo NON del club, di club con reputazione ≤ propria+8, overall ≥ media reparto,
prezzo ≤ transferBudget → `negotiateTransfer` (bid = ask × fattore ambizione compratore)
→ `playerAcceptsMove` → `executeTransfer` (ledger veri: il surplus PL finalmente circola).
Ritorna `DealNews[]` per il feed.

### 7.4 Offerte per i giocatori dell'utente (`aiOffersForUser`)
Ogni giornata di finestra: probabilità che un club AI (con budget e bisogno nel ruolo)
punti un giocatore dell'utente — più probabile per i migliori in rosa e verso deadline.
Offerta = askingPrice × (0.85..1.1). L'utente: **accetta** (executeTransfer inverso),
**controproone** una volta (accettata se ≤ ask × disponibilità ambizione compratore),
**rifiuta**. Rifiutare il Grande Salto (rep compratore ≥ rep+10) a un giocatore ambizioso
costa morale: `refusalMoraleHit` = −0.10 × ambition (professionalism attenua ×(1−0.5·prof)).
Le offerte scadono dopo 2 giornate.

### 7.5 Feed notizie (`DealNews`)
Ogni affare AI produce {round, buyer, seller, player, fee, headline} — titoli procedurali
("COLPO", "SGARBO", "AFFARE in extremis" a deadline). Nella UI: ticker dell'hub + tab
Mercato in Sede. Costanti in `AI_MARKET`, da rifinire con finance-health.

## 8. VIAGGI DI MERCATO — comprare attivamente (M3, richiesta utente)

> Stato: engine in `market/negotiation.ts` (puro, RNG iniettato); UI `ui/src/MarketMap.tsx`
> (mappa Europa) + dialogo trattativa. La UI è guscio: ogni regola vive nell'engine.

### 8.1 La sezione (UI)
Bottone dall'hub/Sede → mappa d'Europa scura tinta col colore sociale. **Italia e
Inghilterra attive** (città reali dei club, da `clubIdentity`); le altre nazioni sono
marker spenti "In costruzione 🚧". Click città → club di quella città → rosa completa
(overall derivato, età, scadenza, prezzo stimato, status). **Ricerca globale** con filtri
combinabili: nome, ruolo, età, nazionalità, campionato, prezzo massimo, scadenza,
GRADINO minimo (la scala a 9 della scheda, scelta utente: niente stelle qui).

**Il MANDATO di ricerca (richiesta utente)**: la ricerca non gocciola più a ogni
tasto — si compila e si LANCIA col bottone "Cerca" (`huntMarket`: righe max 40 +
conteggi per club + totale). Al lancio la MAPPA SI ACCENDE: le città con
giocatori a mandato pulsano con un badge numerato (`.hub-hot`/`.hunt-badge`,
colore accento), le altre si affievoliscono (`.hub-dim`); "Azzera" spegne tutto.
Il DS commenta il mandato (0 risultati → allarga; >120 → "elenco del telefono").
**Si cerca sulla STIMA, mai sulla verità**: filtro, ordinamento e GRADINO delle
righe usano `stimaOverall` (ui/game/scheda.ts — stessa matematica della scheda:
overall vero + rumore deterministico × sigma della conoscenza, che si stringe
osservando). Le righe mostrano il gradino (`gradinoOf`, nomi dei campionati
dell'utente via `marketLadder`/`ladderNames`); conoscenza scarsa → "?": la
ricerca dà piste, non verdetti — un "Titolare da big?" mai visto può rivelarsi
un bidone, e osservare (schede, trattative, scontri diretti) affina. Nessun
numero di overall in UI (regola G2) e niente stelle nel mercato (scelta utente:
stesso linguaggio della scheda). Vale anche per `marketClubSquad` (la rosa
altrui si vede con gli occhi degli osservatori). Arrivando dall'Ufficio
Commerciale il mandato parte già lanciato sulla nazione.

### 8.1-bis GALATEO, SPINTA e CONTROMOSSE (v4, richiesta utente)

**L'appuntamento non è più un obbligo ma un PLUS.** Tre modi di aprire il tavolo:
- **Chiama ora** (`etiquette: 'freddo'`): si apre subito, ma per-voce il floor si
  irrigidisce (`GALATEO_FLOOR`: vulcanico +3pt, vecchio stampo +5, diplomatico +2,
  squalo 0) e il mood cala (`GALATEO_MOOD`), con un giro di pazienza in meno
  (tranne lo squalo). Il VECCHIO STAMPO a freddo può proprio non rispondere
  (`FREDDO_NO_P` 0.6, hash deterministico — mai di persona, mai a deadline).
- **Appuntamento** ('annunciato', default): numeri INVARIATI rispetto a prima —
  il bonus è già nel baseline, zero regressioni.
- **Vola in sede**: resta `IN_PERSON_DISCOUNT`, e a freddo il gesto apre
  comunque ogni porta (nessun rifiuto di persona).
Il DS imbecca lo stile del presidente nei tooltip (`presidentStyle`, dalla voce
derivata). Battute per-voce in `PRES.aFreddo`, rifiuto in `PRES_PLAIN.freddoNo`.

**La SPINTA del giocatore** (si sa all'apertura, via procuratore): se
`playerAcceptsMove` è vero + ambition ≥0.55 + reputazione compatibile → floor
×`PUSH_EASE` 0.97 e mood +0.05 (`AGENT.spingeSi`); se NON verrebbe → floor
×`PUSH_BLOCK` 1.04 (`AGENT.spingeNo`) — e lo scopri subito, non dopo l'accordo
sul cartellino. La seconda chat (ingaggio) parte da `agentLogFrom` fissato dal
motore, così le battute-spinta non la anticipano.

**Le CONTROMOSSE del presidente** (usa i TUOI strumenti; additive — i numeri
non si muovono finché non rispondi): dal 2° giro, in zona, a gap ≥12%, con
probabilità `COUNTER_P` 0.6 (hash), può:
- **chiederti un giocatore preciso** nel pacchetto (dal SUO bisogno di reparto,
  ≤29 anni, sotto il livello del target): te lo riconosce
  `COUNTER_ASK_VALUE` 0.9×base — più generoso dello swap offerto da te (0.85).
  Accetti (`respondCounterAsk`) → diventa contropartita e il floor cede (×0.98);
  rifiuti → mood −0.06, una volta sola.
- **offrirti un suo esubero** (status vetrina) a `BUNDLE_VALUE` 0.8×base:
  accetti (`respondBundle`) → floor ×0.96, ask ×0.98, e il secondo arrivo
  viaggia nel deal (`bundlePlayerId/Fee` su `AgreedDeal`, guardie su rosa e
  fido in `executeDeal`); rifiuti → offerta ritirata, una volta sola.
  In UI l'esubero si vede con la STIMA scouting: può essere un bidone.

**UI**: pazienza VISIBILE (pallini LED accanto al mood), banner ULTIMA PAROLA
quando l'ultimatum è sul tavolo, bivi accetta/rifiuta per le contromosse,
badge "a freddo" / "il giocatore spinge" / "giocatore freddo" in testata.
6 test nuovi in negotiation.test.ts (incluso: annunciato = numeri identici).

### 8.1-ter PRESTITI come leva (Fase 2, richiesta utente)

**Stato (core, docs-first)**: `Player.loan?: PlayerLoan { ownerClubId, untilYear,
optionFee? }` — il giocatore STA nella rosa di chi lo ha in prestito (playerIds:
così formazione, minuti e monte ingaggi lo seguono da sé — l'ingaggio lo paga
chi lo schiera), il cartellino resta di `ownerClubId`. Persistenza: colonna
JSON nullable `loan` su players, con mini-migrazione `ALTER TABLE` guardata in
`openSave` (i salvataggi vecchi restano validi).

**Motore (`src/market/loans.ts`)**: costanti `LOANS` — canone `FEE_PCT` 0.08 ×
valutazione; riscatto pattuito `OPTION_MULT` 1.05 × valutazione; si prestano
solo under `MAX_AGE` 23 non incedibili e con reparto coperto.
- `executeLoan(world, owner, borrower, player, { fee, optionFee?, untilYear })`:
  sposta playerIds, scrive `player.loan`, canone a ledger (transfer_in/out,
  nota "prestito").
- `redeemLoan(world, borrower, player, year)`: esercita il diritto — paga
  `optionFee` (fido-aware), ledger pieni, `contract.clubId` passa al club,
  `loan` si cancella.
- `processLoanReturns(world, newYear, userClubId?)`: nell'offseason i prestiti
  scaduti RIENTRANO (playerIds al proprietario, loan via); l'AI col diritto
  riscatta via hash deterministico se il ragazzo vale e il budget copre; il
  club UTENTE non viene mai riscattato in automatico — decide lui col bottone.
  Headline in `OffseasonReport.loanEvents` (campo opzionale).

**Le due leve al tavolo (negotiation v4b)**:
- **Chiedi il prestito** (`askForLoan(world, state, buyer, withOption, year)`):
  solo under 23 non incedibili; il presidente accetta se il reparto è coperto
  (altrimenti `PRES.prestitoNo`), fissa canone e (se chiesto) riscatto ai
  moltiplicatori e CHIUDE il tavolo (stage done, `state.loan` sui termini) —
  niente trattativa ingaggio: il contratto resta il suo, lo paghi tu. La
  chiusura passa da `executeLoan`, non da `executeDeal`.
- **"Fammi crescere il tuo giovane"** (`chiedePrestitoGiovane`, terza
  contromossa): a gap largo il presidente può chiedere un TUO under 21 in
  prestito secco di un anno come condizione: accetti (`respondLoanAsk`) → floor
  ×0.93 e il giovane parte col deal (`loanOutPlayerId` su `AgreedDeal`,
  eseguito in `executeDeal` dopo il colpo principale, canone 0); rifiuti →
  mood −0.04, una volta sola.

**UI**: bottone "Chiedi in prestito" (secco / con diritto) sul tavolo per gli
under 23; bivio per il giovane chiesto; in Rosa il prestato IN ha il badge
"in prestito" e, se c'è il diritto, il bottone "Riscatta (xM)" a finestra
aperta; i rientri compaiono tra le notizie d'estate. NON in questa fase:
prestiti AI↔AI di mercato aperto, prestiti nel manage CLI (diario).

### 8.2 Status di mercato (`playerMarketStatus`)
Derivato (mai memorizzato) da rosa e finanze del venditore:
- **incedibile**: top-2 del club per overall E reparto non in surplus E cassa sana →
  ask ×1.5, il presidente può rifiutare il tavolo (composure alta, non a deadline).
- **in vetrina**: surplus di reparto (> target+1), o 30+ con ingaggio pesante, o cassa
  in sofferenza → ask ×0.85, soglie di chiusura più morbide.
- **cedibile**: il resto. Ask ×1.

### 8.3 Trattativa DINAMICA sul cartellino (`openNegotiation`/`offerFee`)
Macchina a stati con **mood del venditore** (0..1) e max `MAX_ROUNDS=4` giri:
- Offerta ≥ richiesta corrente → stretta di mano.
- Offerta < ask×`INSULT`(0.55) → mood crolla; sotto mood 0.2 il tavolo SALTA (definitivo).
- Altrimenti: controproposta = punto tra offerta e ask che scende con mood, giri,
  status, deadline day (`DEADLINE_SOFT`) e trattativa **in persona** (`IN_PERSON_DISCOUNT`).
  Personalità: composure tiene duro sul prezzo, temperament rischia il ribaltone del
  tavolo (riusa lo spirito di `BLOWUP`), ambition ha fame di cassa.
- Il venditore ha un **floor privato** (ask × fattore da status/personalità/pressioni):
  offerte ≥ floor a fine giri vengono accettate a malincuore.
- Ogni scambio produce righe di **log narrativo** (chi parla, cosa dice) per la UI.

### 8.4 L'ingaggio col giocatore (stage `wage`)
A cartellino chiuso: `playerAcceptsMove` (gap reputazione) — se rifiuta, salta tutto.
Poi 2 giri con l'entourage: richiesta = `expectedWage` × premio (ambition del giocatore,
step-down di reputazione chiede di più, scadenza chiede meno). Commissione agenzia come
da `agencyCommissionFor`.

### 8.5 Chiusura, finestre e PRE-ACCORDI (`finalizeDeal`)
Vincoli veri: cassa ≥ fee+commissione, transferBudget ≥ fee, rosa < 27. A finestra aperta
→ `executeTransfer` immediato. A finestra chiusa → **pre-accordo** (lo custodisce la
sessione UI, guscio): si esegue automaticamente alla prima giornata di finestra, con
riga in gazzetta. Le condizioni si ri-verificano all'esecuzione.

### 8.6 Trasferte (`TRIP_COST`), shortlist e DS
- Trattare **in persona** = trasferta: costo a ledger (`bookTrip`, type `other`),
  **max 1 viaggio per giornata** (stato di sessione), sconto `IN_PERSON_DISCOUNT` sulle
  soglie del venditore. Da remoto ("via fax"): nessun costo, nessuno sconto.
- **Shortlist**: stellina su qualunque giocatore (sessione UI); a inizio finestra la
  gazzetta ricorda gli obiettivi seguiti.
- **Suggerimenti del DS** (`dsSuggestions`): da `squadNeeds` del club utente → i migliori
  candidati raggiungibili (prezzo ≤ budget, score = overall − età×0.4 + gioventù).
  Deterministico, niente RNG.
- **Rapporto-nazione del DS** (`dsNationReport`): stesso score/filtri di `dsSuggestions`
  ma su UNA nazionalità e senza vincolo di ruolo (top N alla portata del budget).
  Deterministico. Guscio: "📋 Promemoria al DS" dalla barra azioni del planisfero
  (Ufficio Commerciale) → `SessionExtras.dsReminders` (max 3, dedup per nazione,
  `dueRound = nextRound+1`, riportati a `dueRound 2` a cavallo di stagione); alla
  giornata dovuta il rapporto esce in gazzetta e i segnalati prendono +2 osservazioni
  scouting (heatmap già sgranate).

## 9. M4 — Mercato con MEMORIA (richiesta utente: "più attivo" + rapporti storici)

> Engine: `market/relations.ts` (rapporti tra club), estensioni in `market/ai.ts`,
> aggancio rivali in `contracts/renewal-negotiation.ts`. Costanti in `RELATIONS`/`AI_MARKET`.

### 9.1 Rapporti storici tra club (`market/relations.ts`)
`World.clubRelations: Map<string, number>` — SPARSA (coppia assente = neutra), chiave
ordine-indipendente `clubRelationKey(a,b)`. Ogni trasferimento concluso tra due club
(`executeTransfer`, unico esecutore) fa `+BUMP(1)`; a ogni offseason `×DECAY(0.75)` e
pulizia sotto 0.1 (`decayRelations` in `advanceOffseason`). Letture clampate a `CAP(3)`.
Effetti ("è più facile trattare con chi conosci"):
- trattativa in uscita dell'utente (§8): floor del venditore ×(1−`FLOOR_EASE`·rel), mood
  iniziale +`MOOD_BOOST`·rel, riga narrativa ("dopo gli affari passati c'è fiducia");
- `collectOffers`: i club amici offrono un filo di più (fee ×(1+0.02·rel));
- `aiOffersForUser`: i club col rapporto vengono pescati per primi tra i pretendenti.
Persistenza: nel salvataggio JSON della UI (codec); NON nella persistence SQLite v1
(dichiarato: i salvataggi CLI non esistono ancora).

### 9.2 Domanda AI viva (`aiMarketRound`)
- **Spesa scalata**: chance per club ×(1 + `CASH_PUSH`·min(1, transferBudget/60M)·
  (0.5+ambizione)) — i ricchi ambiziosi (la PL col suo surplus) comprano di più.
- **Duelli**: con p=`DUEL_P` un secondo club con lo stesso bisogno rilancia → ask
  ×[1.08..1.25], vince chi ha più budget×ambizione, headline "DUELLO".
- **Effetto domino**: chi vende un titolare, con p=`DOMINO_P` reinveste SUBITO su un
  sostituto dello stesso ruolo (stessi vincoli), headline "EFFETTO DOMINO".
- **Sfuma sul gong**: al deadline day p=`GONG_P` che l'affare salti alla firma (headline,
  nessun trasferimento).

### 9.3 Rumors e borsino
`marketRumors(...)`: nelle finestre E nelle 2 giornate prima dell'apertura, indiscrezioni
procedurali (p=`RUMOR_P`/giornata) su accoppiamenti plausibili (`findTarget`), a volte sui
giocatori dell'utente ("la piazza trema"); `DealNews.playerId` (nuovo, additivo) le rende
tracciabili. **Borsino** (UI, Sede→Mercato): ultimi movimenti con freccia sopra/sotto la
valutazione (`fee` vs `baseMarketValue`) + voci 🔥 dai rumors.

### 9.4 Offerte con memoria e canale-rinnovi
- **Ritorno del rifiutato**: un'offerta AI rifiutata può tornare (p=`RETURN_OFFER_P`, una
  volta) con fee ×`RETURN_RAISE`(1.12) — `returnOffer`, memoria nella sessione UI.
- **Addii annunciati / cessioni richieste** (MODULE_CONTRACTS): i giocatori "leaving" o
  che chiedono la cessione (promessa tradita → `wantsOut`) finiscono nella hot-list:
  `solicitOffers` genera offerte AI REALI ma scontate (`HOT_DISCOUNT`) — incassi subito o
  li perdi a zero.
- **Stallo del mercenario**: al ritorno al tavolo cita un rivale REALE
  (`bestRivalInterest`: club che potrebbe permetterselo) e la richiesta sale almeno al suo
  livello — non più un rialzo astratto.

## 8-bis. Trattative v2 — l'agente venditore (AI di gioco, richiesta utente)

Il presidente venditore è un **agente a utilità deterministico** (niente LLM: le
decisioni nuove passano da `hash01`, zero draw sull'RNG di simulazione):

- **Valutazione stabile** (`state.valuation` = ask d'apertura): non insegue le tue
  offerte. **Zona d'accordo**: sotto `floor × ZONE_EDGE (0.9)` NESSUNA concessione
  (richiesta ferma, mood giù); in zona, concessione dalla SUA curva — punto d'incontro
  pesato dalla `resist` (0.3 + 0.4·composure − 0.2·mood − deadline), passi ≥100k spalmati
  sulla pazienza residua, mai sotto il floor.
- **Pazienza** (`state.patience` 3-6: 3 + 2.5·composure, +1 incedibile, −1 deadline)
  al posto dei giri fissi; a pazienza finita UNA sola **ultima parola** (`ultimatum`),
  poi il tavolo salta. Chiusura a malincuore solo se l'ultima offerta ≥ floor×0.98.
- **"Ci penso"** (una volta per tavolo): offerta seria ma < ask×0.93 → `stage 'pending'`
  con `thinkDays` 1-3; il guscio fissa `resumeDay` (calendario) e la risposta appare in
  agenda. `resolveThink`: con p = 0.2 (+0.2 vetrina, +overall, +0.15 deadline, cap 0.75)
  spunta un **CONCORRENTE vero** — club con bisogno nel ruolo e budget, bid in
  [floor, floor×1.15] — che alza ask a `bid×RIVAL_TOP` e floor a bid (+1 di pazienza
  per rispondere); altrimenti accetta l'ultima offerta se ≥ floor, o piccola concessione.
- **Il rivale chiude davvero** (`loseToRival`): tavolo saltato o abbandonato con un
  concorrente sul giocatore → `executeTransfer` verso il rivale (stessa filiera AI),
  titolo in gazzetta. Conseguenze reali, non minacce.
- **Il DS ti legge il tavolo**: `dsLo/dsHi` (floor e punto-di-chiusura stimati, rumore
  hash ±8%) mostrati nella plancia — la trattativa diventa lettura, non tentativi.

Guscio: `hearAnswer` (matura a `resumeDay`, bottone nel tavolo + agenda), auto-resolve
dei pending scaduti in `playRound` con riga di gazzetta, `abandonNegotiation` ora
esegue l'eventuale beffa. Vecchi salvataggi: campi v2 opzionali, `patience` cade su
MAX_ROUNDS. Test in negotiation.test.ts (zona dura, passi mai sotto floor, determinismo
di resolveThink, trasferimento reale del rivale).

## 8-ter. La STRUTTURA dell'affare (v3, richiesta utente) + agente sull'ingaggio

Al tavolo del cartellino il pacchetto va oltre i contanti (funzioni pure in
`negotiation.ts`, decisioni via `hash01`, zero RNG di simulazione):

- **Contropartita tecnica** (`proposeSwap`): offri un TUO giocatore; il venditore lo
  accetta solo se gli serve (bisogno nel ruolo o overall ≥ sua media rosa, età ≤31,
  rosa non piena) e lo valuta `SWAP_VALUE (0.85) × valore base` DENTRO l'offerta —
  l'offerta effettiva di `offerFee` è contanti + contropartita. Rifiuti memorizzati
  (`swapRejected`), ritiro con `playerId null`. Alla firma si muovono ENTRAMBI
  (`executeTransfer` doppio: ledger e plusvalenze veri su tutti e due i lati).
- **Recompra** (`offerBuyback` / pretesa del venditore): clausola a favore del venditore
  (`Contract.buyback {clubId, fee, untilYear}` — core additivo). Offerta da te: fee =
  valutazione ×`BUYBACK_FEE (1.5)`, floor ×`BUYBACK_EASE (0.9)` e ask −5%. Sui GIOVANI
  (età ≤23, hash <0.35) il presidente la PRETENDE in `feeAgreed` a fee×1.6, non
  negoziabile. Esercizio: ad advanceSeason il club con la clausola se lo riprende
  (overall ≥74, età ≤27, cassa sufficiente, p 0.30/anno via hash) → transfer reale +
  gazzetta "RECOMPRA ESERCITATA"; clausole scadute si puliscono.
- **Prestito-ritorno** (`offerLoanBack`): lo paghi ma resta lì la stagione — floor
  ×`LOANBACK_EASE (0.93)`, ask −3%. Guscio: l'affare chiuso va nei `preDeals` con
  `arrivalYear = year+1` e si onora alla finestra estiva dell'anno dopo (pagamento
  alla consegna); `playRound` filtra i pre-accordi per `arrivalYear`.
- **Rate** (`setInstallments`, 1-3 annuali): premio `INSTALLMENT_PREMIUM (4%)` per rata
  extra, applicato in modo relativo (niente stack); il venditore in sofferenza di cassa
  (bill×26) RIFIUTA ("contanti, e subito"). Esecuzione: il venditore incassa tutto
  subito (lo sconta la sua banca), tu paghi la prima quota e il resto va a
  `SessionExtras.installmentsDue` — addebito (cassa + ledger `transfer_in` "Rata
  cartellino") a ogni chiusura di stagione. I vincoli fido/budget si verificano sulla
  PRIMA rata al netto della contropartita.
- **Agente anche sull'ingaggio** (`offerWage` v2): fuori zona (sotto wageFloor×0.85)
  l'entourage NON si muove; in zona concessione a passi decrescenti (`WAGE_PATIENCE` 3),
  un solo ultimatum (`wageUltimatum`), poi si chiude o salta.

UI (NegotiationTable): riga "Struttura" nella plancia — select contropartita (con
valore riconosciuto), + recompra / badge "pretesa", + resta 1 anno, select rate,
contanti-per-pareggiare quando c'è lo scambio. Test: 4 nuovi in negotiation.test.ts
(scambio che muove entrambi e scala i contanti, recompra sul contratto, prestito+rate
con scadenzario, entourage fermo fuori zona).

## 8-quater. IL COPIONE — dialoghi per incastri (richiesta utente)

Le battute dei tavoli escono dai file di logica ed entrano in un modulo puro
`src/market/dialogue.ts`: una banca di CENTINAIA di varianti scritte a mano,
organizzata per **scena × voce**, con segnaposto ({p} giocatore, {m} cifra,
{v} valutazione, {club}, {rival}, {gg}…).

- **Voci del presidente venditore** (derivate, mai memorizzate, dalla
  personalità del presidente — coerenti col "vecchio stampo" delle call):
  `vulcanico` (temperament ≥0.6) · `vecchioStampo` (ambition ≤0.35) ·
  `squalo` (ambition ≥0.65) · `diplomatico` (resto). Fallback hash sul club
  senza presidente.
- **Voci del procuratore** (hash dell'agencyId): `squalo` · `paterno` ·
  `ragioniere`; `selfmade` quando il giocatore si rappresenta da solo.
- **Scene**: aperture (per status), offerta insultante, rottura, fuori zona,
  concessione (calda/fredda), ci-penso, rientro dal ci-penso, rivale, accordo
  cartellino, chiusura a malincuore, ultimatum (×2), struttura v3 (scambio
  sì/no, recompra offerta/pretesa, prestito-ritorno, rate sì/no), ingaggio
  (apertura, fuori zona, concessione, ultimatum, accordo, rottura), rinnovi
  (contracts/renewal-negotiation.ts: stesse voci del procuratore) + la voce
  dell'ALLENATORE all'apertura del rinnovo (giudizio su titolare/gregario/
  giovane, via hash).
- **Determinismo intatto**: i siti che già pescavano con `rng.pick` continuano
  (1 draw a prescindere dalla taglia dell'array → stesso flusso RNG); i siti
  che erano stringhe fisse pescano via `hash01` (zero draw). Nessun campo
  nuovo nello stato: le voci si derivano al volo da world.
- **AI opzionale (solo UI, MODULE_UI)**: con la chiave API dell'utente l'LLM
  RISCRIVE la battuta del copione in character — mai i numeri, mai le
  decisioni (ARCHITECTURE: l'LLM non entra nel core). Offline o senza chiave
  il copione è il gioco.
