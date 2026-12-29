# CLAUDE.md — Stato globale del progetto

> Aggiornato a fine sessione (GAME_DESIGN §1.6, §11). Fonti di verità: `docs/GAME_DESIGN.md`
> (design) e `docs/ARCHITECTURE.md` (binding dati). Il `CLAUDE.md` in radice è solo un
> puntatore operativo. Formule/costanti del motore: `docs/SPEC.md`.

## Stato: FASI 0-3 COMPLETE · UI in corso (UI-4 salvataggi FATTO)

Piano Fase 1 confermato dall'utente: **1a scouting con incertezza** → **1b proposte al
presidente (IA, firma reale svincolati)** → **1c motore xG (Strada 2, affiancato poi default)**.
Decisioni: granularità giornaliera rimandata (runner event-driven); il Poisson resta riferimento
di regressione dopo il flip a xG.

### 1a — Scouting con incertezza (base) — COMPLETATA
Spec: `docs/MODULE_SCOUTING.md`. Consegnato:
- `src/scouting/report.ts`: `ScoutReport` (stato LOCALE, `Map<PlayerId, ScoutReport>`),
  `observePlayer`/`observeClub` event-driven — ricampionamento con sigma decrescente e
  **pavimento** (mai perfetto), potenziale a **intervallo**, etichetta carattere stimata
  (cap `P_MAX=0.9`), valore percepito = base × **contesto istituzionale** × rumore.
- `src/market/value.ts`: `baseMarketValue()` deterministico (GAME_DESIGN §6.4) — overall
  superlineare, curva età, uplift giovani, fattore contratto residuo. Unica fonte del
  valore-base per i moduli futuri.
- Core additivo: `PERSONALITY_LABELS` esportato (per stime sbagliate plausibili).
- Persistenza `scout_reports` (+ `saveScouting`/`loadScouting`, round-trip testato).
- `manage`: comando `scout` (status) / `scout <pos>` (assegna osservatore) /
  `scout view <pos>` (report con `???` per i mai visti); osservazione **automatica** dei
  titolari avversari dopo ogni partita; desk persistente tra stagioni (RNG dedicato:
  il rumore scouting non tocca gli stream della simulazione).
- Diagnostica: `npx tsx src/cli/index.ts scout-accuracy` (errore 7.2→1.5 con floor,
  copertura ~95%, etichette ≤92%). 147 test verdi (10 nuovi in `scouting/report.test.ts`).

### 1b — Proposte al presidente (IA) — COMPLETATA
Spec: `docs/MODULE_PRESIDENT.md`. Consegnato:
- `market/value.ts` esteso: `expectedWage` (cubo dell'overall × fattore età), `offeredYears`,
  `agencyCommissionFor` (10% dell'annuale lordo, 0 se auto-rappresentato).
- `market/signing.ts`: `signFreeAgent` — UNICO a muovere giocatori (ARCHITECTURE §6):
  materializza i prospetti effimeri, crea il contratto, **scala la cassa** e scrive la prima
  voce di ledger (`agency_fees`). Id contratto deterministico dallo stato del mondo.
- `president/decisions.ts`: `evaluateProposal` — vincoli DURI mai violati (monte ingaggi,
  cassa, quote §6.5 + **cap extra-UE stagionale**, simulazione lista post-firma) + giudizio
  di merito guidato dal carattere (ambizione/compostezza/professionalità sui margini,
  `temperament` = flip impulsivo solo sul merito). Motivazioni in italiano.
- `manage`: comando `market` (pool con stime scouting, prima vista = 1 osservazione; cap
  residuo mostrato) e `market <n>` (proposta → verdetto → firma reale). Pool ricostruito a
  ogni stagione (rilasciati AI + prospetti); `nonEuUsed` azzerato a stagione nuova.
- Gameplay emergente verificato: lo scout sopravvaluta un giocatore (oss. 1), il presidente
  lo boccia sulla valutazione vera — l'incertezza §7 morde davvero.
- 153 test verdi (6 nuovi in `president/decisions.test.ts`: vincoli mai violati su più seed,
  cap ITA vs ENG, carattere che diverge le decisioni, firma con ledger, auto-rappresentati).

### 1c — Motore xG (Strada 2) — COMPLETATA, ORA DEFAULT
Spec: `docs/SPEC.md` §17. Consegnato:
- **Pipeline StatsBomb** (GAME_DESIGN §9.2): `tools/statsbomb-targets.mjs` scarica un campione
  di eventi Serie A 2015/16 dagli Open Data e scrive SOLO aggregati versionati in
  `docs/calibration/statsbomb-serie-a-1516.json` (tiri 15.0/11.7, xG/tiro mediana 0.046
  lognormale, conversione 8.6%, gol 1.47/1.11, 0-0 8.2%). Attribuzione nel file; niente
  dati grezzi nel repo.
- `engine/xg.ts`: volume tiri Poisson (elasticità α/β su att/def) × qualità LogNormal
  (fit sui quantili reali) con tilt di forza γ × finalizzazione Bernoulli per-tiro
  (FINISH_HOME/AWAY assorbono rigori e over-performance casalinga). Man-down riusa
  l'integrazione §6.5 sui volumi. Stessa interfaccia `MatchResult` → pipeline a valle intatta.
- `engine/score-engine.ts`: selettore (`setMatchEngine`), `ENGINE_DEFAULT='xg'`;
  CLI `calibrate --engine xg|poisson`.
- **Risultato**: 46.6/24.5/28.9 vs reale 46.1/25.0/28.9 · gol 2.58 = reale · 0-0 8.1% vs
  8.2% · split casa/trasferta 1.50/1.09 vs 1.47/1.11 · campione 81.6, ultima 25.9.
- `calibration.test.ts` riscritto: gate xG su bande StatsBomb (§17.2) + Poisson come
  riferimento di regressione. **153/153 verdi col nuovo default** (career, formazione,
  eventi, infortuni, morale tutti compatibili).
- v2 rimandata (§17.4): tiri nella timeline con tiratore per attributi individuali.

### 1c-bis — Calibrazione decennale PER LEGA (richiesta utente) — COMPLETATA
- **Volumi ampi**: `tools/football-data-targets.mjs` estrae da football-data.co.uk **11
  stagioni** (2015/16-2025/26, 4.180 partite/lega) per Serie A (I1) e Premier League (E0):
  esiti, gol, 0-0, tiri → `docs/calibration/football-data-leagues-2015-2026.json`.
  Scoperta chiave: il vantaggio-casa moderno è molto più basso della sola 15/16
  (ITA pooled 42.3% vs 46.1%), e le leghe hanno firme diverse (ENG: più gol, meno pareggi).
- **Parametrizzazione per lega**: `XgProfile` per nazione (`XG_PROFILES` in
  `engine/constants.ts`: shotsHome/Away, finishHome/Away, `gsScale`), risolto dal
  `LeagueContext` via `League.nationId`; la FORMA (lognormale xG StatsBomb, elasticità)
  resta condivisa. Nazioni nuove → nuovo profilo o `DEFAULT`.
- **Due meccaniche nuove nel motore** (SPEC §17.1): **tempo condiviso** (un ritmo per
  partita → correla i punteggi) e **game-state per-tiro** (chi è sotto spinge ×(1+GS_PUSH),
  chi conduce gestisce; intensità per-lega `gsScale` — la Serie A gestisce più della PL).
- **Risultato** (30 stagioni sim vs pooled reale):
  ITA 42.1/25.4/32.5 vs 42.3/25.5/32.2, gol 2.76 vs 2.73 · ENG 44.6/23.4/32.0 vs
  44.3/23.7/32.0, gol 2.84 vs 2.82. Gate test: bande per-lega (`REALISM_BANDS`, fonte unica
  CLI+test) + "le leghe sono misurabilmente diverse" + Poisson regression.
- CLI: `calibrate --engine xg --league ita|eng` con bande della lega scelta.
- Gate impatto-formazione (§9.4) reso **statistico** (media gap best-vs-worst XI > 8 pt su
  6 combinazioni, misurato ~17 pt; il singolo seed può invertirsi per varianza, com'è
  giusto in un motore a occasioni).

**FASE 1 (ruolo manager) COMPLETATA**: 1a scouting ✔ · 1b proposte/firme ✔ · 1c xG ✔
· 1c-bis calibrazione decennale per-lega ✔. 149 test verdi.

### Interludio — Pressione della piazza (idea utente) — COMPLETATA
Spec: GAME_DESIGN §5 ("Pressione della piazza") + SPEC §18. Motivazione: i trasferimenti
muovono già forza ed Elo (verificato: XI schierato + `initialiseElo` da forza rosa), e i
bomber d'élite già si ripetono (probe: FIN 100 → 23→15, 25→22; gli overperformer regrediscono
alla media, realistico). Mancava il **crollo/exploit condizionato dal carattere**:
- `engine/pressure.ts`: `clubPressure` (reputazione + sotto-aspettativa, derivata mai
  memorizzata) + `pressureEffect` **bidirezionale** = K · pressione · **sensibilità**
  (max(professionalità, ambizione) — il menefreghista sente poco) · **risposta**
  (compostezza + leadership — fragile → malus fino a −30%, leader → **bonus** fino a +15%,
  il "Ronaldo al Real"). Determinazione attenua i cali. Cap asimmetrici.
- Agganciato in `matchStrength` (arg opzionale) con pressioni per-club aggiornate a ogni
  giornata dal runner (`refreshPressures`).
- **~Media zero sulla popolazione** → calibrazione per-lega invariata (verificato: ITA
  41.8/25.6/32.7, ENG 44.6/23.4/32.0, tutte le bande OK). 155 test verdi
  (6 nuovi in `pressure.test.ts`: archetipi fragile/menefreghista/Ronaldo, provincia
  neutra, determinazione che attenua, media-zero).
- Rimandati (motivati): rampa adattabilità post-trasferimento (quando esisteranno i
  trasferimenti tra club, Fase 2-3); etichetta "piazza" visibile nel manage (UI futura);
  pressione per-tiratore (arriverà con xG v2 §17.4).

## FASE 2 — Ruolo PRESIDENTE (in corso)

Piano confermato: 2a finanze → 2b mercato tra club (con rampa adattabilità + **pressione del
cartellino**, registrata in GAME_DESIGN §5) → 2c modalità presidente → 2d gestione allenatore.
Decisioni: TV/premi proporzionati al reale (PL ~3× ITA) per nazione; cessioni in 2b con
offerte IA passive-responsive; scelta ruolo a inizio carriera nel CLI.

### 2a — Finanze vive — COMPLETATA
Spec: `docs/MODULE_FINANCES.md`. Consegnato:
- `src/finances/season-economy.ts` (owner dei ledger, ARCHITECTURE): ciclo annuale in
  `advanceOffseason` — entrate (biglietteria da capienza/riempimento, sponsor con
  moltiplicatore risultato, **TV 50% uguale + 50% merito** con pool per nazione/tier,
  premi, **mutualità tier-2**) e uscite (monte ingaggi ×52, struttura); cassa evolve;
  ledger potato a 3 stagioni.
- `applyBudgetPolicy`: budget nuova stagione dal **carattere del presidente** (ambizioso
  reinveste, prudente accumula); **austerità** a cassa negativa (transfer 0, monte congelato,
  rinnovi con **tagli** −5/20%); transferBudget cappato a 1× ricavi.
- Taratura: curva salari convessa `(rep/100)^2.2` (i piccoli pagano da piccoli), rinnovi a
  drift neutro. Risultato 10 stagioni: Serie A 1/20 in rosso (netto +25M), Serie B in lotta
  ma limitata (mutualità 10M + austerità), Championship 0/20, PL surplus +133M/anno —
  **gap noto**: manca la spesa mercato IA, la assorbirà la 2b.
- CLI `finance-health`; 162 test verdi (7 nuovi in `season-economy.test.ts`: voci complete,
  mutualità solo tier-2, TV ENG≈3×ITA, austerità/ambizione, niente spirali, ledger potato,
  PL ≫ ITA). `OffseasonReport.accounts` esposto.

### 2b — Mercato tra club (lato acquisti) — COMPLETATA
Spec: `docs/MODULE_MARKET.md`. Consegnato:
- `market/transfers.ts`: `askingPrice` (valore base × premio-importanza × carattere del
  presidente venditore: il lucido non svende, l'ambizioso incassa; scadenza contratto che
  schiaccia la fee), `negotiateTransfer` single-shot (accetta/contro a metà strada/rifiuta;
  il fumantino può far saltare tutto; il prudente non insegue i rilanci),
  `playerAcceptsMove` (rifiuta piazze troppo più piccole se non in scadenza),
  `executeTransfer` (rose+contratti+soldi su ENTRAMBI i ledger: `transfer_in`/`transfer_out`,
  cassa e transferBudget scalati), id contratti deterministici.
- **Ambientamento** (GAME_DESIGN §5): `TransferStatus` sul core (`rampTotal/rampRemaining/
  pricePressure`, transiente ma persistito) — rampa 3-17 giornate da `adaptability`,
  **pressione del cartellino** = f(overpay × reputazione compratore) che si somma alla
  pressione-piazza e passa dallo stesso filtro caratteriale (`pressureEffect`); decade a
  ogni giornata (`tickAdaptation` nel runner). Anche gli svincolati hanno la rampa (tag 0).
- `president/decisions.ts`: `evaluateTransferProposal` = gate 1b (merito/quote/monte) +
  negoziazione fee + vincoli cassa/budget MAI violati + accettazione giocatore.
- `manage`: comando `bid <pos> <n>` — **solo su giocatori osservati** (lo scouting morde),
  racconto della trattativa, ambientamento annunciato ("il prezzo gli pesa addosso").
- **Cessioni rimandate alla 2c** (il manager NON controlla le vendite — GAME_DESIGN §3.1;
  arrivano con la modalità presidente). 168 test verdi (7 nuovi in `transfers.test.ts`).

### 2c — Modalità PRESIDENTE giocabile — COMPLETATA
Spec: `docs/MODULE_PRESIDENT.md` §7. Consegnato:
- **Ruolo a scelta**: `manage --role manager|presidente|entrambi` + alias `preside`.
  Presidente puro: formazione all'allenatore IA; entrambi: tutto.
- `president/decisions.ts`: estratto `checkHardConstraints` (monte/cassa/quote/cap) —
  usato dall'IA E dall'utente-presidente: **i vincoli sono macchina per chiunque**, il
  merito in modalità presidente è dell'utente ("Firmato per tua decisione").
- **Cessioni**: `market/offers.ts` `collectOffers` — compratori IA passive-responsive
  (upgrade per loro, budget/cassa/quote LORO mai violati, gap reputazione rispettato),
  fee = richiesta × (0.85+0.25·ambizione compratore), max 3 offerte. CLI `sell <n>` →
  offerte → `sell ok <k>` esegue (soldi in cassa, `transfer_out` a ledger).
- **Rinnovi**: `contracts/renewals.ts` (primo contenuto del modulo contracts) —
  `renew <n>`: expectedWage + durata per età, rifiuto dei tagli >10%, monte macchina.
- **Finanze**: `finanze` (cassa/budget/bill/esercizio) + `alloca <±M>` (sposta
  trasferimenti↔tetto ingaggi settimanale, mai sotto il bill).
- `bid` in modalità presidente: offerta libera in milioni (`bid <pos> <n> [M]`, default
  90% della richiesta), contro-offerte auto-chiuse se dentro budget (§7.2).
- Semplificazioni dichiarate (§7.2): cap extra-UE dei compratori IA non tracciato (v1).
- 173 test verdi (5 nuovi in `offers.test.ts`: budget compratori mai violati, niente
  offerte per il veterano di fondo rosa, esecuzione col denaro nel verso giusto,
  rinnovo nel tetto, rifiuto del taglio). Smoke completo in game.

### 2d — Gestione allenatore — COMPLETATA
Spec: `docs/MODULE_MANAGER.md`. Consegnato:
- **La qualità dell'allenatore muove le formazioni** (`applyCoachPick` nel runner): ogni
  club IA schiera l'XI del SUO tecnico — p(subottimale) = 0.35·(1−rep/100), un titolare a
  caso resta fuori (tecnico da 90 ≈3% errori, da 30 ≈25%). In **presidente puro** anche il
  TUO club schiera l'XI del tuo allenatore: assumerne uno buono conta davvero.
- **Mercato panchine**: ~12 allenatori liberi dal worldgen (`populatePeople`); CLI
  presidente `staff` (tuo tecnico + liberi), `fire` (esonero → pool, subentra
  traghettatore), `hire <k>`. I club IA non cambiano tecnico (carosello = capitolo futuro).
- **Costo staff a ledger**: 0.4M + (rep/100)²·6M l'anno (voce `other` "staff tecnico").
- Verifica: tecnico da 95 > tecnico da 15 in punti su più seed; **calibrazione per-lega
  ancora 5/5** col poor-pick attivo. 175 test verdi (`coach.test.ts`).
- Rimandati (motivati): rapporto fiducia manager↔presidente, dimissioni, promesse (Fase 4);
  effetto carattere-tecnico sul morale squadra (col morale Strato 2).

**FASE 2 (ruolo presidente) COMPLETATA**: 2a finanze ✔ · 2b mercato tra club ✔ ·
2c modalità presidente ✔ · 2d gestione allenatore ✔.

### 2d-bis — Stili tattici & bottega dell'allenatore (richieste utente) — COMPLETATA
Spec: `docs/MODULE_MANAGER.md` §5-§6, GAME_DESIGN §5. Consegnato:
- **Core**: `Manager.style` (`CoachStyle`: wings/pressing/catenaccio/possession/counter/
  motivator/youth), assegnato in generazione con bias dal carattere (temperamento→pressing/ali,
  compostezza→catenaccio/possesso, leadership+socialità→motivatore), draw stream-safe.
  Persistito (colonna `style`, default legacy 'motivator').
- **Effetti partita** (`engine/coach-styles.ts`): moltiplicatori xG per lato (volume/qualità
  propri e concessi, ≤10%) scalati da `p = rep/100 × FIT rosa` (media attributi-chiave per
  ruoli-chiave, clamp [0.3,1]) — il catenaccio senza difensori non è catenaccio. Threading:
  runner (`state.styles`) → `simulateScore` → `simulateMatchXg`; il Poisson li ignora.
- **Bottega** (`coachDevBoost` in `progression.ageAndDevelop`): bonus crescita additivo =
  `1.2 × rep/100 × carisma(leadership/socialità) × risultati(attesa−finale, clamp 0.7-1.3)`
  sugli attributi-bersaglio dei ruoli-bersaglio (catenaccio→DF marking/tackling/positioning,
  ecc.); **sviluppatore → tutti gli attributi U22 ×0.6**; mai oltre il potenziale.
- CLI `staff`: stile + fit ("Contropiede (rosa adatta)"), liberi con stile visibile.
- **Verifiche**: catenaccio concede meno delle ali (stesso club, più seed); la crescita si
  SPOSTA con lo stile (catenacciaro→DF marking/tackling ≫; contropiedista→FW finishing ≫);
  risultati e carisma amplificano; youth solo U22. **Calibrazione per-lega ancora 5/5 con
  gli stili attivi** (ITA 41.9/25.1/33.1, gol 2.75). 181 test verdi (6 nuovi).
- Stili futuri dichiarati: maestro tattico, sergente di ferro, verticale; effetto-morale del
  motivatore si aggancia quando il morale legge lo staff.

## FASE 3 — Ruolo PROCURATORE (in corso)

Piano confermato: 3a mandati+carriera → 3b osservatori+scommessa potenziale → 3c piazzamento
+ 6 leve guerra talenti → 3d hype/bolle. Decisioni: finestra pre-stagione + digest;
agenzie IA passive in v1 (i clienti si strappano solo con la penale, 3c).

### 3a — Mandati + carriera base — COMPLETATA
Spec: `docs/MODULE_AGENT.md`. Consegnato:
- **Terreno di caccia**: i **≤18enni nascono senza agente** (worldgen + newgen); semantica
  `agencyId`: undefined=libero · null=auto-rappresentato · id=sotto mandato (persistenza
  con sentinella 'SELF').
- `agent/career.ts`: archetipi (novizio 8/200k · esperto 55/2M · ex-calciatore 35/800k,
  +10% fascino), agenzia utente REALE nel mondo ('agency-user'); `proposeMandate`
  (accettazione = base − scarto reputazione-richiesta − %-alta − ambizione: **il novizio non
  firma il fuoriclasse, testato p=0 su 20 tentativi**); `settleAgentSeason`: incassi
  % stipendi annui + fee sui rinnovi (ledger personale), pulizia ritirati/rilasciati,
  churn a scadenza mandato (reputazione vs richiesta × lealtà), reputazione che deriva
  verso la qualità del portafoglio.
- CLI `procuratore --archetipo`: liberi (top prospettive + "alla tua portata", stime
  scouting), scout, firma <n> [pct] [anni], clienti, conti, avanza (stagione+digest).
  Smoke novizio: 4 ragazzini al 6% → 351k prima stagione, rep 8→15.
- 184 test verdi (3 nuovi: barriera novizio, incassi/fee a ledger, churn).

### 3b — Osservatori + scommessa sul potenziale — COMPLETATA
Spec: MODULE_AGENT §7. `hireScout` (300k/anno, AgencyStaff role scout, ~15 report
automatici sui senza-agente più abbordabili a ogni stagione); `investInClient` (0.2-0.6M
su clienti <22 sotto il potenziale → +1..+3 su 3 attributi chiave del ruolo alla stagione
dopo, MAI oltre il tetto); CLI `osservatore`/`investi <n> <M>` + digest esteso.
Sotto-procuratori spostati in 3c (dichiarato). 186 test verdi (2 nuovi).

### 3c — Piazzamento + leve guerra dei talenti — COMPLETATA (nucleo)
`agent/placement.ts`: **`placeClient`** — scansiona i club (reputazione desc), primo
affare che il presidente IA approva (flussi 1b/2b, vincoli macchina) E che il cliente
accetta: leva **minutaggio** (l ambizioso rifiuta la panchina: gap > 6 vs media rosa),
**visibilità** (rep-gap via playerAcceptsMove), **mentoring ex-calciatore** (salva i
rifiuti marginali, p=0.35); trasferimento/firma reali, **fee a TE** (cash+ledger).
**`poachClient`** (leva penale): 25% dell annuale all agenzia, convincimento = reputazione
vs richiesta − **lealtà** (leva debiti). CLI `piazza <n>`. Rimandati dichiarati:
sotto-procuratori e partnership (capitolo agenzia/IA attiva), network connazionali
(affinità §8), CLI penale (con 3d). 188 test verdi (2 nuovi).

### 3d — Hype, bolle e agganci — COMPLETATA
MODULE_AGENT §9. **Agganci** (+1 per piazzamento, +1/stagione con clienti in massima serie,
max +2): il novizio parte a 0 ed è trasparente (barriera GAME_DESIGN §7). **hype <n>**
(costo 2·livello, max 3): ingaggio strappato al piazzamento ×(1+0.15·livello) → fee/% su.
**Bolla**: p(scoppio)=0.25·livello a ogni settle → hype azzerato, reputazione −6·livello,
agganci −1. Piazzare PRIMA dello scoppio = incassare la scommessa. CLI hype/conti/digest
(💥 BOLLA SCOPPIATA). 189 test verdi.

**FASE 3 (ruolo procuratore) COMPLETATA**: 3a mandati ✔ · 3b osservatori/scommessa ✔ ·
3c piazzamento/penale/leve ✔ · 3d hype/bolle ✔. Tre ruoli giocabili sullo stesso mondo.

## UI (in corso) — MODULE_UI.md (visione utente: mappa strutture, no pagine dense)

### UI-0 + primo taglio UI-1 — FATTO
`ui/`: Vite+React+Tailwind v4, TS strict, motore importato da `../src` come libreria PURA
(build verde: 185KB/61KB gzip, tutto in-browser, zero server). `ui/src/game.ts` = wrapper
sessione (guscio, no logica). Consegnato: scelta club → dashboard 4 card (posizione,
prossima partita, morale, ultimo risultato) → **mappa SVG del centro sportivo** con 6
edifici (Stadio→gioca giornata+classifica live, Campo→rosa; scouting/sede/infermeria/
giovanile "in costruzione"). Avvio: `cd ui && npm run dev`.
FATTO ANCHE (richieste utente): **dettaglio giocatore** cliccabile dalla rosa (modal:
attributi reali dei TUOI, contratto, etichetta carattere, morale, infortunio, ambientamento
— potenziale MAI mostrato); **Staff tecnico** — nuovo edificio attivo sulla mappa: core
`Club.staff` (2 preparatori+medico generati, persistiti), **effetto preparatori** = sostegno
fisico dei ≥28enni via canale bottega (MODULE_MANAGER §7), assunzione preparatore (2M dalla
cassa, a ledger). **Vetrina club (home, richiesta utente)**: niente elenchi — un club per schermata
(`ClubShowcase` + `identity.ts`): stemma SVG procedurale (forma/pattern/colori derivati
deterministicamente dal nome), storia del club generata (fondazione, città, soprannome,
tono per fascia di reputazione), mappa della città (fiume/strade/stadio/centro sportivo),
scheda (budget, cassa, capienza, presidente + TIPO presidenza dai tratti, allenatore),
sfondo a gradiente nei colori sociali, animazioni slide tra club + stemma fluttuante.
**Mappe reali** (richiesta utente): Leaflet + tile OSM/CARTO dark; ogni club assegnato
deterministicamente a una CITTÀ REALE della sua nazione (16 italiane / 16 inglesi, i nomi
di città sono liberi da diritti) con stadio e centro sportivo geo-posizionati vicino al
centro; icone piccole ed eleganti (anello nei colori sociali + quadratino) con etichette
minimal. Nota: le tile richiedono rete a runtime (attribution inclusa). **Stemmi classici** (richiesta utente): `Crest.tsx` — tre famiglie araldiche d epoca
(scudo heater con capo+righe sottili, coccarda a doppio anello coi punti cardinali,
ovale con corona d alloro e banda), oro antico/crema/inchiostro, monogramma serif Georgia,
**stella sopra lo stemma per i club con reputazione ≥72**, nastro con anno di fondazione;
palette resa profonda/desaturata (vintage). **Anno di fondazione in 4 stili** (richiesta
utente): `yearStyle` in identity (nastro / targa con rivetti / anno spezzato ai lati /
inciso sotto il monogramma). **Storie in 3 voci narrative per fascia** (richiesta utente,
9 stili totali; fix `[object Object]` da GeoCity). **Attribuzione mappa discreta**: prefisso
Leaflet rimosso, ©OSM/©CARTO reso minuscolo (obbligo di licenza, non rimovibile).
**CityHub (richiesta utente)**: scelto il club, l'hub È la mappa Leaflet della città reale
— tile scure TINTE del colore sociale (filtro `sepia+hue-rotate(id.hue-40)` sul tilePane),
6 strutture geo-posizionate da `identity.ts` (stadio anello / campo quadrato / sede-staff
rombo attivi e cliccabili; scouting/infermeria/giovanile "in costruzione", grigi corsivi);
la vecchia mappa SVG `ClubMap.tsx` è stata rimossa; header e sfondo dell'hub nei colori
sociali. Etichette anti-collisione via `spreadLat` (distanza minima in latitudine ~830 m,
minZoom 12 → mai sovrapposte). **Hub immersivo** (richiesta utente): mappa full-screen
SENZA cornice con vignettatura radiale ai bordi; stemma+nome+soprannome in overlay alto-sx,
chip stato (stagione/posizione/morale) alto-dx, barra "prossima partita + ▶ Gioca" flottante
in basso (si gioca la giornata senza entrare nello stadio), ticker della piazza scorrevole
sul fondo; marker con hover-scale, anello stadio pulsante se c'è partita, `flyTo` di zoomata
al click prima di aprire la struttura, anteprime on-hover (stadio: avversario+capienza;
campo: media rosa+infortunati; sede: budget+cassa via `hubDetails`). Tinta mappa tarata
con l'utente: `brightness(2.5)`, saturate 2.6, niente contrast. **Stadio 3D** (richiesta
utente): `Stadium3D.tsx` con three.js (+OrbitControls, autorotate, notturna) — geometria
100% procedurale che CAMBIA con la capienza: <15k provinciale (1 tribuna coperta+gradinate
basse, angoli vuoti, torri faro), 15-40k all'inglese (4 tribune coperte, 2 anelli, angoli
aperti, torri faro), 40-60k catino continuo (angoli chiusi), >60k arena 3 anelli con anello
di copertura completo; seggiolini alternati nei colori sociali, fascia tetto color accent,
prato con righe di taglio via CanvasTexture. In cima alla schermata Stadio (sopra
classifica+gioca). Estesi 2 livelli bassi (richiesta utente): ≤1k terra battuta con una
tribunetta scoperta sul lato lungo; ≤3k erba con 4 tribunette scoperte — oggi irraggiungibili
(worldgen: 8k–63k), serviranno al sistema building. **Sistema building APPROVATO** e documentato: GAME_DESIGN §6.7 + **`docs/MODULE_STADIUM.md`**
(modello `Club.stadium` a settori con capienza DERIVATA, progetti con costo/durata/requisiti
e un solo cantiere, attività commerciali con ricavi in `runWorldEconomy`, autorità
presidente, render dal modello, ordine: core→engine→UI, costanti provvisorie da calibrare
con finance-health). Pagina Stadio (richiesta utente): SOLO render 3D + pannello builder
(`StadiumBuilder.tsx`, catalogo reale con requisiti verificati, bottoni disattivi finché
il core non c'è); classifica spostata nell'hub — chip "Posizione" cliccabile → pannello
overlay. **Building IMPLEMENTATO** (core→engine→persistence→UI, suite 196/196, lint 0):
`core/types` Stadium/settori/StadiumProject/CommercialId (+ledger 'stadio'/'commerciale');
`core/stadium.ts` stadiumCapacity() DERIVATA + defaultStadium(riparto 45/25/15/15) +
COMMERCIALS+ricavi; **`Club.stadiumCapacity` NON ESISTE PIÙ** (ARCHITECTURE/SPEC aggiornati);
`engine/stadium.ts` quote/startProject(vincolo hard cassa≥costo+8 settimane ingaggi, costo
subito a ledger)/proposeProject(ambizione presidente − peso su cassa, rng iniettato)/
tickStadiumProjects per-lega nel runner (season.ts, accanto a tickAdaptation); economia:
gate+facilities da capienza derivata, +voce 'commerciale' in runLeagueEconomy (0 se niente
attività → calibrazione intatta); persistence: colonna `stadium` JSON al posto di
stadium_capacity (DB vecchi incompatibili, rigenerare i save); `engine/stadium.test.ts`
7 test (derivata+bande worldgen, ciclo cantiere, vincolo cassa, requisiti commerciali,
anello +60%, tick via runner, catalogo); UI: `StadiumBuilder` INTERATTIVO (settori reali
con +1k/+2k/+5k/Copri/Anello, terreno, attività con Costruisci; preventivi in tooltip,
banner cantiere con giornate residue) via `stadiumView/stadiumQuote/buildStadiumProject`
in game.ts; Stadium3D legge pitch dal modello. **Cantieri visibili nel render** (richiesta
utente): `stadiumView.site` → Stadium3D disegna per settore impalcature (tubi+pannelli a
strisce giallo/nero via CanvasTexture cache) + gru a torre dietro l'anello; terreno →
telo bruno+transenne+gru bordocampo; commerciale → scheletro cemento 3 piani + gru FUORI
dallo stadio; angoli → gru+transenna in diagonale. **Due tipologie di strutture** (richiesta
utente, MODULE_STADIUM §3 agg.): (1) attività DELLO STADIO → a fine cantiere l'edificio
NASCE nel render 3D in slot fissi del perimetro (`buildingGroup` in `construction3d.ts`,
condiviso: chiosco bar/vetrina ristorante/torre hotel con finestre accese/mall/teatro
colonnato+timpano/opera con cupola dorata); (2) strutture IN CITTÀ (`Club.structures`:
CityStructure{id,dx,dy} = offset in gradi dal centro, colonna DB `structures` JSON) —
negozio 3M e museo 10M rep≥65, `ProjectRequest kind:'struttura'` 5 giornate, stesso canale
cantiere/cassa/ricavi; UI: bottone "📍 Sulla mappa" → hub in modalità piazzamento
(mirino+banner+Annulla, click = cantiere lì), marker casetta/gru cliccabili →
**`Structure3D` viewer** (modal con render 3D: scheletro+gru in lavori, edificio finito
dopo). **Zone di tifo + prezzi** (richiesta utente, MODULE_STADIUM §3.1): `fanZones(name,rep)`
in core — 4-6 gaussiane deterministiche (hash, no RNG) nello spazio offset dei CityStructure,
`fanDensityAt` [0,1]; ricavo struttura ×`locationFactor(0.6+0.8d)` × `priceMultiplier`
(popolare 0.85 / standard 1 / premium 1.35·(0.4+0.6d) — paga solo nel tifo denso);
`CityStructure.price` persistito nel JSON; in piazzamento la mappa mostra le zone come
aloni rosso/arancio/giallo + legenda nel banner; nel viewer `structureDetail` → etichetta
zona ("nel cuore del tifo"/"di passaggio"/"periferica") e 3 bottoni prezzo con stima
ricavo/stagione (`changeStructurePrice`). **Prezzi dello stadio** (richiesta utente,
MODULE_STADIUM §3.2): `Stadium.ticketPrice` — biglietti popolare(×0.7,+0.08 fill)/standard/
premium(×1.4,−0.10 fill), applicati in season-economy (fill clampato, si propaga alle
attività: stadio pieno ⇒ bar pieno); `Stadium.commercialPrices[id]` — per-attività, stesso
priceMultiplier ma col FILL come densità (premium paga a stadio pieno); setter engine
`setTicketPrice`/`setStadiumActivityPrice`; UI builder: sezione **Biglietteria** (3 bottoni
con stima gate/stagione e % riempimento) + mini-bottoni pop/std/prem sulle attività
costruite (non su concerti=licenza). **Otto settori + nomi + proposte curva** (richiesta
utente, MODULE_STADIUM §3.3): angoli rinominati **Distinti NE/NO/SE/SO** e AMPLIABILI
liberamente (rimosso vincolo catino); default parlanti in `SECTOR_DEFAULT_NAMES`
(Tribuna centrale/secondaria/Curve/Distinti), custom in `Stadium.sectorNames` via
`renameSector` (2-26 char) — ✏️ nel builder (window.prompt), ✦ segna i battezzati;
**render 3D PER-SETTORE**: `Stadium3D sectors prop` → ogni spalto disegnato dai SUOI
posti/anelli/copertura (scala √(posti/ref), tribunette basse ↔ tribune a 3 anelli,
tetto per settore, torri faro finché le 4 tribune principali non sono coperte; legacy
path a livelli se sectors assente) — un ampliamento SI VEDE; **`fanNamingProposal`**
(rng iniettato): a stagione finita la curva propone di intitolare uno spalto al beniamino
(veterano ≥30 più forte, soglia 78 ridotta dall'età; prima le curve non battezzate) —
card nell'hub con Intitola/Rifiuta (`fanProposal`/`resolveFanProposal` in game.ts, una
proposta/stagione). **Stemmi con emblemi civici** (richiesta utente): `ui/src/emblems.tsx`
— 27 emblemi SVG procedurali ispirati all'ICONOGRAFIA CIVICA delle 32 città (MAI stemmi
di club reali): croce S.Giorgio Milano/Genova(grifone)/Londra(+spada S.Paolo), toro Torino,
lupa Roma, cavallo sfrenato Napoli, giglio Firenze, Due Torri Bologna, scala Verona, croce
sarda Cagliari, ippocampo Salerno, ape Manchester, liver bird Liverpool, gufo Leeds,
ingranaggio Birmingham, rosa di York Sheffield, vascello Bristol, arco Nottingham, àncora
Southampton, delfino Brighton, volpe Leicester, faro Sunderland, stella+crescente
Portsmouth, elefante+castello Coventry, leone Bergamo/Norwich, aquila Udine/Palermo,
castello Bari/Newcastle, croce blu Parma. **Redesign MINIMAL** (richiesta utente:
"più creativo ma minimal, che richiami la storia"): Crest riscritto — campo PIENO nel
colore sociale, emblema civico GRANDE in crema con dettagli "inchiostro" (emblems.tsx
convertito a duotono tone+ink, via i colori fissi), keyline sottile, monogramma serif
piccolo e spaziatissimo, pattern ridotti a mezza tinta/filetto/2 righine; terza famiglia
= **GAGLIARDETTO** con banda e occhielli oro (sostituisce l'ovale-alloro); anno in 4
trattamenti minimi in oro (filetti/targhetta outline/split/inciso, con fallback per il
gagliardetto a punta); stella piccola per rep≥72. **Palette storiche per città** (richiesta
utente: colori sì, nomi no): `CITY_KITS` in identity.ts — cromie vintage delle maglie che
ogni città ha reso celebri (rossonero+nerazzurro Milano, granata+bianconero Torino,
giallorosso+biancoceleste Roma, azzurro Napoli, rossoblù+blucerchiato Genova, viola Firenze,
rosanero Palermo, 4 tradizioni Londra, rosso+sky Manchester, claret&blue Birmingham,
blu/oro Leeds-Portsmouth-Leicester, verde/giallo Norwich, sky Coventry…); club stessa
città → kit diversi via hash; hue/accent derivati dal kit via hexToHsl (fallback al
secondario se il primario è neutro-nero) — la tinta della mappa segue i colori veri;
pattern 'half' a velatura 0.4 per non mangiare l'emblema coi secondari chiari.
**Menu principale** (richiesta utente): `MainMenu.tsx` prima della vetrina — voci a
sinistra (Carriera Allenatore attiva; Presidente/Procuratore/Continua "in arrivo"),
sfondo REALISTICO cinematografico (richiesta utente, 3ª iterazione): immagine generata
ad hoc (`ui/public/menu-bg.png`, ~1.6MB — il MONDO-PALLONE acceso dalle luci delle città
che SI INSACCA gonfiando la rete della porta, vista da dietro, riflettore nella nebbiolina,
prato bagnato; lato sinistro nero per il menu),
lenta zoomata `animate-kenburns` 30s alternate + **scena ANIMATA in-browser** (richiesta
utente; video-gen Higgsfield richiede piano a pagamento → CSS): nebbia su 2 piani a
velocità diverse (mist 46s/27s alternate), bagliore del mondo che respira (glow-pulse
6.5s sul punto della rete), 14 particelle di pulviscolo deterministiche che fluttuano nel
fascio (dust, durate/delay scalati per indice), + 2° giro (richiesta utente, più visibile):
cono del riflettore con clip-path e **flicker irregolare** 9s, **12 gocce di pioggerellina**
che cadono dentro il cono (drizzle, rotate 13°, translateY 105vh), **9 riflessi di rugiada**
che brillano sull'erba (twinkle + box-shadow), **riflesso dorato che passa sul titolo**
(title-sheen: background-clip text, sweep ogni 9s), doppio gradiente di raccordo a sx/basso,
voci con text-shadow e backdrop-blur; via il vecchio globo Leaflet+gamba SVG; App: stato
`atMenu` → menu → showcase → hub. Rifiniture utente: pioggia 26 gocce/2 intensità + rugiada
22 riflessi/2 tinte, POI cono di luce disegnato RIMOSSO (resta la pioggia clip-ata nella
zona del fascio); frecce vetrina = SVG (i glifi ◀▶ diventavano emoji su Windows) con bordo
nel colore accent del club. **Sede = centro di controllo della PRESIDENZA** (richiesta
utente: la sede è modalità presidente, non allenatore): marker "Sede del club — Presidenza",
pagina a 4 sezioni — Consiglio (presidente+tipo presidenza da tratti, rep, cassa/budget/
ingaggi-settimana), Finanze (`sedeView` in game.ts: ledger raggruppati per voce con
etichette italiane, tetto ingaggi; nota "prima stagione in corso" se vuoti), Staff
(contenuto di prima), Progetti (riepilogo stadio+cantiere+strutture città, link al builder).
**La carriera UI È la MODALITÀ PRESIDENTE** (chiarimento utente): menu principale con
Carriera Presidente ATTIVA ("governa il club: conti, stadio, città e ambizioni") e
Allenatore "in arrivo"; vetrina: bottone "Presiedi il {club}", righe "Presidenza uscente"
+ "Stile della casa"; Consiglio: card "Tu — Presidente del {club}, subentrato a {NPC}".
Coerente col core: startProject/prezzi/staff usano già l'autorità presidente diretta;
quando arriverà la carriera Allenatore si passerà a proposeProject. **Proposta curva
MERITATA** (richiesta utente, MODULE_STADIUM §3.3 rivisto): `Player.clubSeasons/
titlesWithClub/bigSeasons` (colonne DB nuove, azzerati in executeTransfer+signFreeAgent);
`trackLegacies` in advanceOffseason PRIMA di ageAndDevelop (+1 stagione a tutti, +1 titolo
ai campioni di ogni lega, +1 bigSeason a overall ≥79); worldgen `seedLegacies` POST-PASS
hash-based (stream RNG intatto → calibrazione salva): permanenze u²·13 per lo più brevi,
rare bandiere titolate solo nei club rep≥75; `fanNamingProposal` richiede ≥6 stagioni E
(≥1 titolo O ≥3 annate) E overall ≥70 (costanti in `LEGACY`), score titoli×3+big+stagioni/2,
motivazioni che citano anni e meriti. Suite 200/200. **MERCATO AI ATTIVO M1+M2**
(richiesta utente, MODULE_MARKET §7 + ARCHITECTURE agg. engine/season→market/ai):
`market/ai.ts` puro — finestre estiva g.1-4/invernale g.18-22 (`marketWindowOpen` scala
su stagioni corte, `isDeadlineDay` ×1.6 chance), `squadNeeds` (carenza+qualità+età),
`aiMarketRound` per-lega (mai il club utente; DEAL_CHANCE 0.10; bid=ask×(0.86+0.12·amb);
filiera esistente askingPrice→negotiate→playerAccepts→executeTransfer; tetto rosa
compratore 27, venditore tiene il minimo di reparto; headline procedurali `DealNews`),
`aiOffersForUser` (0.22/giornata finestra, punta i top-5, TTL 2 giornate),
`resolveCounter` (una controrichiesta; soffitto ask×(1+0.15·amb)), `sellToAI`,
`refusalMoraleHit` (Grande Salto rifiutato → morale −0.10·amb·(1−0.5·prof)). Runner:
tick in playRound con **rng dedicato** (partite byte-identiche), RoundResult+={marketNews,
offers}, opzione `RunnerOptions.aiMarket` (OFF nella calibrazione: motore puro a rose
congelate); career.test invarianti a BANDE (rose 21-28, totale ≤+3/stagione — mercato
sposta, youth ricolma). UI: GameSession accumula offers/news; tab **Mercato** in Sede
(stato finestra, offerte con Accetta/Rilancia-a-prezzo-pieno/Rifiuta, gazzetta), ticker
hub con MERCATO APERTO+headline, badge ambra "📨 N offerte" nell'hub → apre il tab.
Suite 205/205. TODO M3: comprare (scouting attivo+shortlist+offerte in uscita), M4
deadline-day theatrics/borsino/rumors; costanti AI_MARKET da rifinire con finance-health.
**Render cinematografico** (richiesta utente, alternativa onesta a Unreal — non integrabile
in stack web, export HTML5 morto): Stadium3D — PCFSoft shadows, HemisphereLight cielo
freddo/rimbalzo prato + luna + **4 SpotLight riflettori** (1 con shadow map 1024), materiali
tutti **MeshStandard** (tetto metallico, bordocampo "bagnato" roughness 0.35), teste fari
in **colore HDR >1** per il bloom, cielo di 550 stelle deterministiche, **FOLLA instanced
per tribuna** (pseudo-caso hash: ~74% riempimento, colori sociali+crema+giacconi, niente
Math.random); post-chain **EffectComposer**: UnrealBloomPass(0.55/0.5/0.82) → FilmPass
grana 0.22 → VignetteShader → OutputPass (ACES). Structure3D: stessa catena leggera +
ombre; construction3d tutto PBR, finestre hotel **emissive** (brillano nel bloom).
**Contesto cittadino attorno allo stadio** (richiesta utente): identity — `CityScale`
piccola/media/grande/metropoli su tutte le 32 città + `ClubIdentity.cityScale/district`
(ENG rep≥70='signorile' Chelsea-style, altrimenti 'operaio'; ITA='storico');
`addCityContext` in Stadium3D (hash-deterministico da città+founded+nickname):
operaio = file di terraced houses mattoni+tetti a falde+comignoli e ~18% vecchie
fabbriche con ciminiera; signorile = townhouse bianche in schiera+ardesia+alberi;
storico = palazzi ocra coi coppi (borgo più basso se piccola) + **campanile**;
grandi/metropoli = **skyline lontano** 6/14 torri con finestre emissive nella foschia
(fog le sfuma); densità 16/30/44/56 per taglia; ground allargato a r430. **Toggle
giorno/notte** (richiesta utente): prop `daylight` su Stadium3D — giorno = cielo #8fa9c4,
HemisphereLight piena + sole direzionale 2.6 con shadow-camera ortho ±260 (ombre lunghe),
fari spenti (teste in metallo chiaro non-HDR), niente stelle, skyline con finestre quasi
spente (0.05), bloom 0.18/soglia 1.0, grana 0.12, vignetta soft; notte = scena precedente;
bottoni 🌙/☀️ sotto il render nella pagina Stadio (stato `dayMode`). **Suolo REALE da
mappa** (richiesta utente): `loadMapGround` — 5×5 tile raster CARTO z16 **nolabels**
(dark di notte / voyager di giorno) centrate sulle coordinate VERE di `id.stadium`,
cucite in CanvasTexture sRGB su piano ~2.2km (1 unità=1 metro, offset sub-tile perché
lo stadio cada nell'origine), receiveShadow, tinta smorzata di notte; async con flag
disposed e **fallback al terreno procedurale se offline**; attribuzione ©OSM/©CARTO
in overlay sul render (obbligo licenza). **CITTÀ VERA IN 3D** (richiesta utente, 2ª
iterazione — "case fatte male"): `loadCityBuildings` via **Overpass API** (way["building"]
around:700m, out geom 3000, cache module-level per coordinate) → impronte reali in metri
locali (est/nord, nord=-Z come la mappa) + altezze da tags height/building:levels o
euristica hash 6-16m (cap 90); radura <150m per lo stadio, taglio >850m;
`buildOsmCity`: ExtrudeGeometry per impronta → **mergeGeometries in 4 bucket di tinta**
(4 draw call, palettes notte/giorno), receiveShadow; al load il gruppo procedurale
(case/campanile/skyline) viene RIMOSSO e disposto — resta come placeholder istantaneo
e fallback offline. **3ª iterazione — la "veste" degli edifici + strade 3D** (richiesta
utente: "scatole senza veste, mappa piatta"): muri costruiti a MANO per lato (GeoAcc:
quad indicizzati, normali esterne via baricentro, UV in moduli reali 6.4m×3.1m con
altezze arrotondate a piani) con **texture di facciata procedurali** per quartiere
(canvas cache: finestre con cornici/traverse/davanzali, persiane verdi storico,
corsi di mattoni operaio, intonaco signorile; k=2 balconcino in ferro; emissiveMap
con finestre ACCESE variabili per k, vive solo di notte) + **piano strada** separato
(moduli 8m: portone ad arco + vetrina, vetrina accesa di notte) + tetti mergiati
(coppi storico / guaina scura ENG, UV in metri repeat 0.12); **strade 3D da OSM
highway** (around 820m): nastri d'asfalto per kind major/minor/foot (larghezze
10/5.5-7/2.4, quote sfalsate anti z-fight, texture asfalto con mezzeria tratteggiata
sulle major, V=metri/10), radura stadio <128m; fondo urbano a noise (base 880m) al
posto della FOTO-mappa — che resta solo come fallback quando Overpass fallisce.
~12 draw call totali per l'intera città. **4ª iterazione — fotorealismo** (richiesta
utente "più realistici, anche librerie esterne"): 6 texture FOTO **CC0 Poly Haven**
bundlate in `ui/public/textures` (brick/plaster/stucco/asphalt/coppi/slate, ~2.7MB;
scaricate via dl.polyhaven.org, pattern `_diff_1k`/`_diffuse_1k`) come BASE delle
texture canvas (photoBg: drawImage+velatura multiply col tono del quartiere, finestre/
portoni disegnati sopra; fallback disegnato se il file manca; cache key photo-aware);
**GTAOPass** nel composer (occlusione ambientale di contatto); **Sky fisico** three
(scattering, turbidity 6) al posto del colore piatto di giorno; **lampioni instanced**
ogni ~45m lungo le strade carrabili di notte (pali + teste HDR nel bloom, cap 320,
lati alternati); photos preloaded con Promise.all insieme ai dati OSM. Nota emersa:
overpass-api.de può dare 504 (sovraccarico) → mirror multipli (kumi.systems) e niente
cache del fallimento (FATTO). **PIPELINE OSM2World** (richiesta utente, dopo ricerca
GitHub — Streets GL/OSM2World/3DTilesRenderer): `tools/bake-cities.ts` (`npm run
bake:cities -- --seed 42 --limit N [--force]`) — per ogni club del seed: Overpass XML
(mirror) → **radura stadio** (via edifici <150m e strade <110m, filtro XML regex) →
**OSM2World** (tools/osm2world/, 478MB GITIGNORED, scaricato da osm2world.org; Java 21;
`convert -i x.osm --lod 2 --config createTerrain=false` — CLI: --input obbligatorio anche
in OVERPASS mode, bbox inutilizzabile → sempre via file) → **gltf-transform optimize**
(draco+webp; scoperta chiave: LOD2 100MB → senza terreno 46MB → ottimizzato **~750KB**)
→ `ui/public/city/{lat}_{lon}.glb` (stessa chiave a 4 decimali del runtime). Gotcha
Overpass da Node: 406/504 con le fetch di default — servono `User-Agent` identificativo
e **`Accept-Encoding: identity`** (il gzip manda in 504 il loro gateway); con curl
funzionava, da qui la diagnosi. Runtime:
GLTFLoader+DRACOLoader (decoder copiati in `ui/public/draco/`), `loadBakedCity` è la
**1ª scelta** (+fondo urbano proprio, receiveShadow, niente castShadow) → fallback 2ª
ricostruzione Overpass runtime → 3ª foto-mappa → 4ª procedurale. **ROLLBACK COMPLETO su giudizio utente** ("è proprio brutto"): rimossi bake script,
tools/osm2world (478MB), ui/public/city, ui/public/draco, npm script, loader GLTF/DRACO
in Stadium3D — si torna alla ricostruzione runtime come 1ª scelta. Lezioni annotate:
O2W latest crasha su tag surface esotici/relation (serviva sanitize), 0.4.0 senza --lod
→ 1.3GB, resa finale comunque non all'altezza delle nostre facciate. **Al suo posto:
TETTI VERI dai tag OSM** (ispirazione Streets GL, implementazione nostra in
buildOsmCity): `roof:shape`/`roof:height` parsati; mapping gabled/gambrel→capanna,
hipped/mansard→padiglione, pyramidal/dome→piramide, flat/skillion→piano; euristica
per i senza-tag (impronta quadrilatera + area<600 + h<25 → capanna, padiglione nei
quartieri signorili); geometria: colmo lungo l'asse maggiore, roofH=clamp(0.32·lato
corto, 1.8-4.2) o dal tag, falde in `roofAcc` (GeoAcc.tri aggiunto, normali via
prodotto vettoriale faceN, UV in metri per la texture coppi/slate), TIMPANI murati
con texture di facciata nel bucket walls; piramidale = ventaglio dal baricentro;
castShadow sulle falde. Rifiniture utente: giorno meno abbagliante (toneMappingExposure
0.72, sky rayleigh 1.0/mie 0.002/turbidity 4, sole 1.9, hemi 0.7) + fog diurno spinto a
750-1800m (era il "velo nebbia": la città arriva a 850m); PCFSoftShadowMap→PCFShadowMap
(deprecato in three r185); **anti-429 Overpass**: query in GET + **Cache API persistente**
('bench-osm-v1': una città scaricata una volta per browser) + cooldown fallimenti 5min
(prima ogni remount ritentava e il server ci ha rate-limitati). Cielo diurno asciugato
su richieste ripetute (rayleigh 0.1, mie 0.0003, turbidity 2, exposure 0.52, sole 1.55);
**strade anche nel fallback procedurale**: 2 circonvallazioni (anelli 230/390m, 48 segmenti)
+ 6 viali radiali (132→460m) in asfalto con la stessa roadTexture — il terreno ha sempre
una rete viaria pure senza dati OSM. **BUG STORICO RISOLTO**: le strade non si sono MAI
viste perché i quad erano avvolti in senso orario visti dall'alto → backface culling;
fix: `side: THREE.DoubleSide` su strade (OSM+fallback) e falde tetti. Cielo diurno:
ABBANDONATO il modello fisico Sky (o alone bianco o buio) → gradiente canvas dipinto come
scene.background (zenit #3f5878 → orizzonte #8496a9), exposure 0.85. "Terra marrone"
diagnosticata: era la texture coppi ANCHE sui tetti piatti → `flatRoofTexture` guaina
grigia per i piatti, coppi solo sulle falde. **Verde e acqua da OSM** (richiesta utente):
query estesa a leisure/landuse/natural/waterway (out geom 9000, URL nuova ⇒ cache
rinnovata) — parchi/prati/boschi come poligoni reali (#3d5a37, y 0.015), acqua
(#2c4a66 riflettente, y 0.02), **alberi instanced** (cono+tronco, point-in-polygon
ray-casting, fitti nei boschi 1/260m² radi nei parchi 1/900m², cap 700, scala variata);
fondo diurno raffreddato #8d9092. **REGRESSIONE GET scoperta e risolta**: l'interpreter
Overpass in GET risponde 406 sistematico (anche query vecchia) → dal passaggio a GET il
browser vedeva SOLO il fallback; tornati al **POST** (verificato 200: l'area del club
Milano ha 1110 building/2631 highway/66 leisure/127 landuse/80 natural/1 waterway) con
**Cache API a chiave sintetica** (`https://bench.cache/osm/{key}-v2`, store bench-osm-v2)
— il POST si fa una volta, la Response viene messa in cache sotto la chiave GET fittizia.
Con Overpass in 504 cronico: **dati di Milano IMPACCHETTATI** in `ui/public/osm/
45.4665_9.1678.json` (1.4MB trimmed: solo way+tags+geometry a 6 decimali, scaricati via
kumi) — il runtime prova PRIMA il file statico `/osm/{key}.json`, poi Cache API, poi
**4 mirror** POST (overpass-api.de, kumi.systems, private.coffee, maps.mail.ru); per
impacchettare altri club basta salvare lo stesso JSON con la chiave giusta. **Verde
invisibile = Z-FIGHTING** (diagnosi con test headless del parser sui dati impacchettati:
161 poligoni verdi prodotti ma a y=0.015 sul base −0.02 → 3.5cm < precisione depth a
400m): quote alzate a decine di cm + foto-mappa sotto la città. **EPILOGO: CITTÀ ELIMINATA
del tutto su scelta utente** ("non mi piace, elimina la città"): rimossi da Stadium3D
tutto il blocco OSM (loadCityData/buildOsmCity/facciate/strade/verde/GeoAcc/textures),
addCityContext procedurale, loadMapGround, asset ui/public/osm e ui/public/textures
(file da 2135→~840 righe). Lo stadio vive nel suo spazio scenografico: campo, tribune
per-settore con folla, riflettori/sole, cielo gradiente/stelle, edifici commerciali
del club negli slot, cantieri con gru. Restano in identity cityScale/district
(inutilizzati, potenziale riuso). canvasTex conservata per il cielo a gradiente. TODO: ricalibrare costanti con finance-health quando l'AI costruirà.

**Angoli curvi + estetica grandi stadi** (richiesta utente: "i distinti si compenetrano
nelle tribune" + "stadi grandi più belli"): i cunei angolari a 45° (dist=66 fisso, len≤26)
compenetravano SEMPRE le tribune nei grandi impianti — il varco reale tra gli spigoli è
~15-20 unità e dipende dalla stazza dei settori adiacenti. Sostituiti con **gradinate CURVE
ad arco** (`LatheGeometry`): `cornerSpan()` ricava inizio/ampiezza/raggio del vuoto dagli
spigoli interni reali delle due tribune adiacenti (per-settore nel path data-driven, default
nel legacy) — ogni punto dell'arco a raggio ≥ r0 è geometricamente FUORI dai corpi delle
tribune (garanzia provata, niente più compenetrazioni) e il catino si chiude in modo
continuo. `addCornerArc`: profilo chiuso rivoluto per anello, testate di cemento alle
estremità, folla instanced sull'arco (hash deterministico, orientata al centro), tettoia
curva con fascia. Materiali double-side clonati per i lathe. Estetica grandi stadi:
**facciata esterna** ≥40k (`addFacade`: muro+costoloni+banda accent EMISSIVA — di notte
anello luminoso nel colore del club), **maxischermi** ≥30k su due angoli opposti
(`addScreens`, schermo HDR nel bloom notturno), **fascia tetto emissiva** di notte ≥40k.
Solo `ui/src/Stadium3D.tsx`; tsc/vite build/biome verdi.

**VIAGGI DI MERCATO — M3 completo** (richiesta utente: sezione con mappa per andare a
trattare in ogni città, ricerca con filtri, "trattativa il più dinamica possibile").
Docs prima: MODULE_MARKET **§8** (status derivato, macchina a stati col mood, ingaggio,
pre-accordi, trasferte/shortlist/DS) + ARCHITECTURE (`market/negotiation → core, rng,
market`). **Engine** `src/market/negotiation.ts` (puro, RNG iniettato): `NEGOTIATION`
consts; `playerMarketStatus` DERIVATO (incedibile = top-2 e club sano ×1.5 ask; vetrina =
surplus reparto/30+ strapagato/cassa < 26 settimane ingaggi/scadenza ×0.85); trattativa
`openNegotiation` (l'incedibile può rifiutare il tavolo; floor privato da
ambition/composure/status/deadline/in-persona) → `offerFee` a MAX 4 giri con **mood**
0..1 (insulto <0.55·ask → mood −0.35 e ask +3%, sotto 0.2 walkout; temperament può
ribaltare il tavolo; concessioni verso il floor con mood/giri; ultimo giro accetta ≥floor
"a malincuore") → `playerAcceptsMove` → stage **wage** (`offerWage`, 2 giri, premio da
ambition+rep-gap, sconto in scadenza, commissione agenzia) → `dealFromState`/`executeDeal`
(vincoli cassa/budget/rosa 27 ri-verificati) — ogni battuta produce log narrativo
{who,text}. `bookTrip` (150k a ledger `other`), `dsSuggestions` deterministico da
squadNeeds. ROLE_TARGET ora esportato da ai.ts. **Test** `negotiation.test.ts` 5 verdi
(status, dinamica mood, vincoli executeDeal, trasferta+DS, determinismo riga-per-riga).
**Shell** game.ts: GameSession += shortlist/preDeals/lastTripRound/negotiation;
searchPlayers (nome/ruolo/nazionalità/campionato/età/prezzo/scadenza), marketClubs (la UI
li colloca via clubIdentity), marketClubSquad, toggle/shortlistRows, dsAdvice,
startNegotiation (1 viaggio/giornata, trasferta pagata anche se il tavolo è rifiutato),
negotiationFee/Wage (rng derivati da seed⊕hash(playerId)), closeNegotiation (finestra
aperta → firma+setLineup+news; chiusa → **pre-accordo**), playRound esegue i pre-accordi
alla prima giornata di finestra (news "onorato/sfumato") e ricorda la shortlist in
gazzetta all'apertura. **UI** `MarketMap.tsx`: mappa d'EUROPA Leaflet scura tinta col
colore sociale, città ITA+ENG attive (anello acceso, la tua in giallo), 12 città estere
"in costruzione 🚧" tratteggiate; pannello sinistro con tab Ricerca(filtri)/Taccuino
★/DS/Accordi; pannello destro città→club→rosa (badge status, ask, ☆, 📠 Tratta / ✈ Vola);
chip finestra-budget-jet-rosa; **NegotiationTable**: chat con bolle per
venditore/agente/tu/sistema, reveal progressivo ("sta scrivendo…", input disabilitato in
attesa), emoji+barra mood, rilanci rimasti, quick-offer −25/−15/−7%/pareggia, stage
ingaggio in k/settimana, esito Firma ora / Deposita pre-accordo / tavolo saltato.
App.tsx: screen 'mercato' + bottone 🧳 nella barra dell'hub. Gates: suite **210/210**
(5 nuovi), biome 0 su 115 file, tsc core+UI, vite build. TODO M4: deadline day
theatrics, borsino/rumors, hype agenti; nebbia di scouting quando arriverà il modulo.

**UI-4 SALVATAGGI — locale + cloud Supabase** (richiesta utente: "partiamo con i
salvataggi" + account Supabase per "un db robusto che scala in caso di utenti").
Docs prima: ARCHITECTURE (dipendenza `persistence/codec` + **§4-bis** formato `SaveFile
v1`), MODULE_UI **§5**. Problema tecnico vero: il `SeasonRunner` teneva lo stato di metà
stagione in una closure non serializzabile (MatchState + 4 stream RNG). **Engine**:
`Rng.getState/setState` + `restoreRng` (`rng/rng.ts`, stato = parola mulberry32 + spare
Box-Muller); `SeasonRunner.snapshot(): RunnerSnapshot` + `createRunner(..., { resume })`
— su resume NIENTE `initialiseElo` (resetterebbe l'Elo evoluto) e `LeagueContext`/
aspettative/stili **ripristinati, non ricalcolati** (baseline congelati a inizio stagione).
**Codec** `persistence/codec.ts` (PURO, zero SQL, mai l'orologio): `encodeWorld/decodeWorld`
(Map→entry array, semantica `agencyId` undefined/null conservata), `encodeSave/decodeSave`,
`saveToText/saveFromText` (validazione + versione). **Test** `codec.test.ts` 4 verdi, il
gate che conta: giocate 9 giornate → salva via testo → ricarica → il resto della stagione
è **byte-identico** su entrambi i rami (season/world deep-equal, marketNews/offers/injuries
uguali giornata per giornata); RNG round-trip con spare in volo; stagione finita ripresa
= finita; versioni sconosciute rifiutate. Misure: mondo 2.1 MB + stagione giocata 0.6 MB
→ **localStorage escluso**, gzip ≈ 0.45 MB. **UI** `ui/src/saves/`: `store.ts`
(interfaccia `SaveStore`, `AUTOSAVE_ID`), `local.ts` (IndexedDB `bench-saves`, wrapper
nativo senza dipendenze), `gzip.ts` (CompressionStream + magic bytes), `supabase.ts`
(`@supabase/supabase-js` — unica dipendenza nuova; client lazy da `VITE_SUPABASE_URL/
ANON_KEY`, `cloudConfigured()` spegne tutto se assenti; magic link `signInWithOtp` +
`verifyOtp` codice; `CloudSaveStore`: blob gzip in bucket privato `saves/{uid}/{id}.json.gz`
+ riga metadati `saves`), `session.ts` (`sessionToSave/saveToSession`: l'unico punto che
legge `Date`; il runner rinasce da `createRunner(..., {resume})`), `SavesScreen.tsx`
(tab Locale/Cloud, card con stemma+lega+giornata+data+peso, Carica/Elimina/Esporta/
Importa, ☁️↑/💾↓, login email + campo codice, logout), `SaveDialog.tsx` (💾 dall'hub:
nome proposto "Club · 2026/27 · g.N", salva locale/cloud, esporta, **esci al menu** —
prima non c'era modo di tornare al menu). App: `atSaves` → `SavesScreen`; `MainMenu`
"Continua partita" ATTIVA; **autosave IndexedDB dopo ogni ▶ Gioca** con nota
"autosalvato · g.N". `supabase/migrations/0001_saves.sql` (tabella + RLS + bucket + 4
policy per cartella utente), `ui/.env.example`, `.gitignore` += `.env.local`,
`ui/src/vite-env.d.ts`. Smoke tsx end-to-end: gioca 3 → salva → gzip → ricarica →
shortlist ripristinata, 35 giornate residue identiche, cassa/gazzetta identiche.
Gates: suite **214/214** (4 nuovi), biome 0 su 125 file, tsc core+UI, vite build.
**NON verificato**: il path cloud end-to-end (servono le credenziali dell'utente —
checklist di attivazione in MODULE_UI §5 — **rimandato dall'utente, TODO aperto**).
TODO: sync automatica locale↔cloud, Web Worker.

**MULTI-STAGIONE in UI** (richiesta utente, subito dopo i salvataggi). Docs: MODULE_UI
**§6**, ARCHITECTURE §4-bis (`session.offseason`). **Engine** `engine/career.ts`:
`closeSeason(world, season, seed, year)` — estratta dalla CLI `manage` (che ora la USA:
un solo punto di verità per la chiusura; seed delle altre divisioni ora da indice-lega,
prima due leghe di pari tier condividevano il seed) → altre divisioni + `advanceOffseason`;
`offseasonSummary(world, club, oldLeague, closed, year, squadBefore)` — digest piatto
(esito ⬆/⬇/salva, classifica, verdetti per lega, bilancio, cassa/budget nuovi, ritiri e
svincolati "miei" riconosciuti dalla rosa catturata PRIMA della chiusura, giovani).
`OffseasonSummary` entra in `SessionExtras.offseason` (codec). **Test**
`close-season.test.ts` 2 verdi (determinismo, bande di popolazione/rose come career.test,
leghe a 20, verdetti coerenti con gli swap, conti = mondo, svincolati davvero fuori).
**Shell** `game.ts` `advanceSeason` (guardia "stagione non finita", anno+1, lega ricavata
da `leagueOfClub`, reset per-stagione; pre-accordi/shortlist/gazzetta sopravvivono).
**UI** `OffseasonScreen.tsx` (sfondo radiale nel colore sociale, classifica con bordo
verde/rosso sulle zone, bilancio + nuova stagione con ⚠ austerità, chi se ne va,
verdetti 🏆⬆⬇, bottone "▶ Stagione 27/28 — Lega"); App: bottone "⏭ Chiudi la stagione"
a stagione finita (setTimeout per far dipingere lo stato ⏳; ~1.2 s misurati), la
schermata resta finché `session.offseason` non viene archiviato → **sopravvive al
salvataggio**. Smoke tsx: 2 stagioni consecutive, save/reload sulla schermata di
riepilogo, stagione 2 e chiusura 2 byte-identiche dopo il reload, ledger a 8 voci.
Gates: suite **216/216** (2 nuovi), biome 0 su 127 file, tsc core+UI, vite build.

**RINNOVI NEGOZIATI COL PROCURATORE** (richiesta utente: "non esiste l'autorinnovo…
trattativa col procuratore… tifoso/mercenario/pensa-in-grande… bonus e rassicurazioni").
Docs prima: **`docs/MODULE_CONTRACTS.md`** (nuovo, spec completa), GAME_DESIGN §6.1
esteso, ARCHITECTURE (deps `contracts → core, rng, market` + `engine/career → finances`).
**Core** (additivo): `ContractBonuses.topFinish` (colonna JSON → zero migrazioni).
**Engine**: `contracts/renewal-negotiation.ts` (puro, costanti `RENEWAL`) — stance
derivata (mai memorizzata): **tifoso** = hash det. con p alta se vivaio (`FAN_P_TRAINED`
0.6, il vivaio è il proxy del "nato lì") ⇒ sconto ~15% e mood alto; **mercenario**
(amb≥.65, lealtà≤.35, forte) ⇒ premio 15-30%, bonus scontati al 50%, **stallo** 3-5
giornate dal 2° giro (al ritorno +8%, o **addio annunciato** se il progetto non convince);
**pensa-in-grande** (amb≥.7) ⇒ `projectConvinces` (pos ≤4 o ≤ rank reputazione) — senza,
i soldi non bastano: servono bonus trofeo+top4 ≥ ask×26 settimane O una promessa.
Macchina 4 giri con mood/insulto/walkout+cooldown/floor privato/"a malincuore" (stile M3);
il PACCHETTO vale: fisso + EV(bonus per ruolo/qualità/probabilità di lega, `outcomeOdds`)
+ promessa (8%); anni desiderati (giovane lungo/mercenario corto) con malus scarto.
Monte ingaggi vincolo macchina (riga sistema, giro non consumato). **Niente autorinnovo**:
`renewOrRelease(..., skipClubId)` → il club utente rilascia SEMPRE gli scaduti non
rinnovati (threaded advanceOffseason→closeSeason, CLI inclusa; il `renew` legacy CLI resta).
**I bonus si pagano**: `finances/bonus-settlement.ts` (core-only, stats come mappa piatta
dall'engine) — gol/assist dai match events, trofeo (1°), top-4, salvezza (solo leghe con
retrocessione), cassa+ledger `other` "bonus contrattuali"; chiamata in `closeSeason` per
ogni lega; `OffseasonSummary.bonusPaid`. Nessun contratto AI ha bonus → bande finanziarie
intatte. **Promesse**: `MarketPromise` nel codec (`SessionExtras` += renewal/renewalNotes/
promises), scadenza = fine della prossima finestra (`promiseDeadline`); mantenute da un
acquisto del reparto ≥ media (hook in closeNegotiation/pre-accordi), tradite →
`moraleShock` (nuovo helper, owner morale) −(0.10+0.10·amb) + stance `betrayed` (+20%
richiesta) + gazzetta. **Shell** game.ts: contractRows/startRenewalTalk (riapre stalli,
cooldown, addii)/renewalOffer/closeRenewalTalk/renewalTableView (floor privato)/
suggestedBonuses/openPromises + dossier `renewalNotes`; advanceSeason pulisce
stalli/cooldown ma conserva tradimenti/addii. **UI** `ContractsPane.tsx` (Sede → tab
**Contratti**): tabella per urgenza (badge rosso scadenza, ❤ tifoso, ★bonus, note stato),
tavolo chat stile NegotiationTable con chip bonus 0×/1×/2× (importi da `suggestedBonuses`),
select anni e promessa di reparto; ticker hub "⚠ N contratti in scadenza"; OffseasonScreen
riga "bonus contrattuali". **Test** 7 nuovi (tifoso<mercenario, pensa-in-grande
rifiuta/firma con garanzie, monte mai violato + determinismo riga-per-riga, stallo/addio,
svincolo certo, promiseDeadline, liquidazione = eventi reali via mondo gemello). Smoke:
rinnovo ❤ con bonus+promessa → reload ok → promessa tradita a fine finestra → 140k di
bonus pagati nell'offseason → 2 scadenze reali l'anno dopo. Gates: suite **223/223**,
biome 0, tsc core+UI, vite build.
**M4 — MERCATO CON MEMORIA** (richiesta utente: "più attivo" + "storicità del rapporto
tra club"). Docs prima: MODULE_MARKET **§9**, ARCHITECTURE (§3.11 `World.clubRelations`),
GAME_DESIGN §6.4. **Rapporti tra club** (`market/relations.ts`, costanti `RELATIONS`):
`World.clubRelations` Map SPARSA con chiave ordine-indipendente — +1 per affare concluso
(bump in `executeTransfer`, unico esecutore), ×0.75 a ogni offseason con pruning <0.1
(decay in `advanceOffseason`), letture clampate a 3. Effetti: trattativa utente (floor
×(1−0.03·rel), mood +0.05·rel, riga "c'è fiducia", l'incedibile NON rifiuta il tavolo a
rel≥1), `collectOffers` fee ×(1+0.02·rel), pretendenti ordinati per rapporto in
`aiOffersForUser`/`solicitOffers`. Persistito nel codec JSON; NON su SQLite v1
(dichiarato). **Domanda AI viva** (`aiMarketRound` ristrutturato in `attemptPurchase`):
spesa scalata chance ×(1+0.9·min(1,budget/60M)·(0.5+amb)) cap 0.35 — il surplus PL
circola; **DUELLI** (p 0.3: rivale con stesso bisogno → ask ×[1.08-1.25], vince
budget×ambizione, headline "DUELLO VINTO"); **EFFETTO DOMINO** (p 0.5: il venditore
reinveste subito l'80% dell'incasso su un sostituto dello stesso ruolo); **SFUMA SUL
GONG** (deadline, p 0.15: l'affare muore alla firma, news fee 0). **Rumors**
(`marketRumors`, runner le accoda a marketNews anche fuori finestra): indiscrezioni
procedurali in finestra + 2 giornate di vigilia, a volte sui TUOI top-5 ("la piazza
trema"); `DealNews.playerId` (additivo) le rende tracciabili. **Borsino** (UI, Sede→
Mercato): ultimi 12 movimenti con freccia ↑/↓/= (fee vs `baseMarketValue`) e 🔥 per i
rumors. **Offerte con memoria**: rifiuti registrati (`SessionExtras.rejectedOffers`) →
lo stesso club può tornare UNA volta con +12% (`returnOffer`, gazzetta "NON MOLLA").
**Canale rinnovi↔mercato**: hot-list = addii annunciati + `wantsOut` (promessa tradita
ad ambizioso ≥0.5 → "CHIEDE LA CESSIONE" in gazzetta e nota nel tab Contratti) →
`solicitOffers` genera offerte AI reali scontate (×0.78) — incassi o li perdi a zero;
lo stallo del mercenario riapre citando un RIVALE REALE (`bestRivalInterest`,
deterministico) e la richiesta sale almeno al suo livello. **Test**: `m4.test.ts` 4
(bump/decay/pruning + tavolo più caldo, stagione di round con duelli/domino/gong e
bande rose 19-28, rumors solo in stagione-di-mercato, hot-offer scontata + rilancio
stesso club, mondo sano dopo offseason); ai.test aggiornato (gong a fee 0);
`coach-styles.test` ora misura il motore a mercato SPENTO (il churn M4 affogava un
effetto ≤10% — stessa scelta della calibrazione). Smoke: 22 news/stagione, borsino 12
righe con trend misti, 13 headline M4, 15→63 coppie di rapporti, save/reload
byte-identico. `finance-health`: nessuna spirale (Serie A 1/20 in rosso, PL solida;
i trasferimenti sono zero-sum sui conti — circola la CASSA). Gates: suite **228/228**
(4 nuovi), biome 0 su 134 file, tsc core+UI, vite build.
**ARCHETIPI + ROSTERPACK "SIMIL-REALE"** (argomento delicato affrontato con l'utente:
niente cloni distribuibili — il problema è la riconoscibilità, non il nome; NIENTE
scraping contro ToS nemmeno lento; StatsBomb Open Data ha Serie A+PL **2015/16 complete**
come fonte lecita di taratura. L'utente HA LETTO e ACCONSENTE a giocatori molto simili
al reale per USO PERSONALE). Docs prima: **`docs/MODULE_ARCHETYPES.md`** (nuovo),
GAME_DESIGN §9.2 (decisione registrata), ARCHITECTURE ("NON ESISTE Player.archetypeId").
**Core** `core/archetypes.ts`: libreria di **17 archetipi** (2 GK, 4 DF, 5 MF, 6 FW) con
etichette/descrizioni da report, **lobi di heatmap gaussiani** su campo normalizzato
(autore = piede destro, `mirrorByFoot` specchia i mancini — l'ala invertita vive sul lato
opposto al piede), bias attributi; `playerArchetype()` **DERIVATO** (mai memorizzato,
regola overall): punteggio sulla FORMA — attributi centrati sulla media del giocatore,
normalizzato sulla massa di bias (la 1ª versione a dot-product nudo falliva: vinceva chi
pesava più attributi, 41% di match → 100% col centering) + tiebreak hash (zero RNG di
worldgen → calibrazione intatta); `archetypeHeatmap()` matrice 12×8 normalizzata.
**`generation/roster-pack.ts`** (puro, rng-free): `PackPlayer` {nome INVENTATO, età,
nazionalità, piede, archetipo, level, standouts, traits, trainedHere, confidence
alta/media/bassa}; `attributesForArchetype` (level + bias×14 + rumore hash ±3);
`applyRosterPack` = **VESTIZIONE** di giocatori già generati (conserva id/contratti/
agenzie/popolazione — zero migrazioni), da applicare PRIMA di createSeason.
**Pack** `ui/src/packs/real-ita.ts` (CONTENUTO PERSONALE, NON DISTRIBUIRE): Milano
nerazzurra (21 profili) + Milano rossonera (20), scritti dalla conoscenza calcistica a
inizio 2026, confidence dichiarate (i 'bassa' si rivedono con l'utente). **Mappatura del
guscio** (`applyRealPacks` in game.ts): città+kitPrimary via identity → UN SOLO club per
pack (più club generati condividono città/kit: vince tier poi reputazione — il 1° smoke
vestiva 4 club coi duplicati, fix). Su seed 42: nerazzurri → "Brumal FC" (A), rossoneri →
"Granverde FC" (A); Leandro=Ala invertita ov89, Lezcano=Punta d'area ov93. **Test**
`core/archetypes.test.ts` 4 (copertura ≥13 archetipi su un mondo, heatmap normalizzate/
specchiate/offensive dove devono, vestizione senza toccare popolazione/contratti,
inferenza ≥80% sugli autorati — di fatto 100%). Gates: suite **232/232**, biome 0 su 139
file, tsc core+UI, vite build; career col pack deterministico.
**FISICO, DUELLI E HEATMAP NEI REPORT** (richiesta utente). Docs prima: SPEC **§19**
(fisico derivato + duelli), MODULE_SCOUTING **§7** (heatmap nel report). **Fisico**
(`core/physique.ts`): altezza DERIVATA (regola overall) da ruolo+forza+dribbling+pace+
hash ±6cm, clamp 165-202 — i piccoletti del mondo SONO i dribblomani, i marcatori
torreggiano; `Player.height` opzionale SOLO se autorato dal pack (`PackPlayer.height`);
`baricentroFactor` [-1..1] e etichetta basso/medio/alto. **Duelli** (`engine/duels.ts`,
costanti `DUEL`): per partita, miglior dribblatore (dribbling+pace, +bonus baricentro
basso) vs difensore più ruvido avversario (tackling+forza+temperamento−compostezza);
intensità × gap di velocità (il lento può solo far fallo). Effetti: **peso-cartellino**
del ruvido ×(1+1.6·I) — stesso meccanismo del temperamento §6.4: REDISTRIBUISCE chi
viene ammonito, la Poisson resta quella → totali di lega invariati per costruzione;
**rischio-infortunio** del dribblatore ×(1+0.9·I·(1−0.5·bassoBari)) cap 0.5 — il
baricentro basso scivola via dal tackle. Planning deterministico dagli XI, zero draw
RNG (stream intatti); threading `planDuels` → `buildMatchScript(…, mods)` in playMatch.
**Heatmap nel report** (`scouting/report.ts scoutedHeatmap`): verità dell'archetipo +
rumore hash con σ = max(0.06, 0.55/√obs) e banda per-osservazione — sgranata a 1,
nitida (mai perfetta) a 20; i TUOI esatti. **UI**: `Heatmap.tsx` (campo verde con
righe, celle arancio, "attacco →", didascalia archetipo·cm·baricentro·osservazioni);
card nel dettaglio giocatore, nel NegotiationTable e nel RenewalTable;
`SessionExtras.observations` (codec) con +1 alla rosa avversaria per partita giocata
contro e +1 all'apertura di un tavolo. **Test**: `duels.test.ts` 4 (altezze per ruolo/
bounded/autorate, duello acceso dal marcatore lento vs ala bassa, cartellini
REDISTRIBUITI mai gonfiati su 400 seed ±5%, dribblatore martellato si fa male di più su
600 seed), `scouting/heatmap.test.ts` (granularità decrescente, mai perfetta,
deterministica). `coach-styles.test` "catenaccio vs ali" portato a **6 stagioni** (con
3 il rumore dei duelli lo ribaltava — effetto ≤10% su base rumorosa, come il gate
formazione §9.4). Smoke: 76 osservazioni dopo 3 giornate, GK con mappa sulla porta,
avversario sgranato a 1 oss., reload identico. Gates: suite **237/237** (5 nuovi),
biome 0 su 144 file, tsc core+UI, vite build.
**F1 — IL BILANCIO VERO DEL PRESIDENTE** (richiesta utente: "gestita come nella realtà,
niente budget trasferimenti/stipendi ma un bilancio"; co-design registrato in
GAME_DESIGN §6.2 — F2 sponsor-contratti+plusvalenze, F3 coppa nazionale, F4 eventi/tour/
ritiro). Docs prima: MODULE_FINANCES **§5**, ARCHITECTURE **§8**. **Architettura chiave**:
per NON toccare i cento call-site dei vincoli macchina, `transferBudget`/`wageBudget`
del club utente diventano **SPECCHI DERIVATI** (`syncUserBudgets`): transferBudget :=
cassa+fido, wageBudget := max(bill, ricaviAttesi×0.8/52) — tutti i check esistenti
funzionano invariati, guidati dal tesoro. **`finances/treasury.ts`** (`FISCAL`): fido =
35% ricavi attesi (min 8M) con **interessi** 8%/anno pro-quota (voce `interessi`);
**sostenibilità squad-cost** ok<0.7≤allerta<0.8≤blocco; ricavi attesi = ledger anno
precedente o proiezione a posizione-attesa (rank reputazione). **Flussi per giornata**
(`tickUserFinances` nel runner, SOLO userClubId, zero RNG → salvataggi byte-identici):
stipendi spalmati (bill corrente), botteghino per gara in casa + **costi matchday**
(4/spettatore, voce `matchday`), TV quota-uguale in 3 tranche, sponsor base in 2,
interessi sul rosso. **Conguaglio** (`settleUserSeason` in advanceOffseason, che SALTA
il club utente da runWorldEconomy/applyBudgetPolicy): TV-merito, premio, bonus/malus
sponsor da risultato, mutualità, commerciale, impianti+staff; accounts = somme ledger
dell'anno (il riepilogo quadra con TUTTO, mercato incluso). **Fonte unica delle formule**:
`clubSeasonLines` estratta da runLeagueEconomy (AI byte-identica). **Fido nei check
utente**: executeDeal/bookTrip (M3), checkHardConstraints (commissioni — nota: anche i
compratori AI in collectOffers ne godono, dichiarato), startProject stadio → "oltre il
fido: la banca dice no". Voci nuove nel core: `coppa` (pronta, F3), `matchday`,
`interessi`. **UI Finanze rifatta**: card Cassa (fido usato/disponibilità), gauge
Sostenibilità (barra, tetto vs bill), Proiezione stagione (ricavi attesi/stipendi/
gestione + consuntivo in corso), conto economico per voce; etichette rinominate
("Stipendi calciatori", "Cartellini"). CLI `alloca` pensionato (messaggio). **Test**
`treasury.test.ts` 4 (somme per-giornata ≈ formule annuali, AI senza flussi strutturali
infra-stagione, conguaglio con quota-merito/staff a ledger, fido+specchi+interessi solo
sul rosso, sostenibilità → blocco con bill gonfiato); 2 test esistenti aggiornati alla
regola nuova (stadio e M3: il blocco è OLTRE il fido, non a cassa bassa). Smoke: cassa
57.6→62.3M in 10 giornate con voci vive, reload identico, specchi=disponibilità,
conguaglio 128.3M ricavi / netto +18.9M, stagione 2 proietta dal ledger vero. Gates:
suite **241/241** (4 nuovi), biome 0 su 146 file, tsc core+UI, vite build.
**F2a — SPONSOR COME CONTRATTI VERI** (richieste utente: brand simil-reali distorti,
~200 in 5 taglie, offerte a scelta, mancato rinnovo su attese deluse, clausole tipo
"compra un giocatore della nazione dell'azienda"; scommesse SOLO per club facoltosi/di
massa con costo rep + malus tifosi; benefico stile-Unicef; rinnovo "a progetto" a stessa
cifra che sale piano). Docs: **`docs/MODULE_SPONSORS.md`**. **Core** (doc-first):
`SponsorSlot/SponsorClause/SponsorContract`, `Club.sponsors?` (solo club utente),
`FinanceEntryType += 'merch'`. **Libreria** `finances/sponsor-brands.ts`: ~200 brand in
5 taglie (micro→multinazionale), tutti i settori, nomi parodici (Al-Miraj Airways,
Samsonix, Bavaria Motors, CocaLoca, McRonald's, Nikaia/Adelphas/Koppa kit maker, Bet360/
ScomMax scommesse, UNIKID/Cuore Rosso benefiche, giù fino a Bar Sport e Joe's Chippy);
`nation` dal pool del mondo abilita la clausola merch. **Meccanica**
`finances/sponsors.ts` (`SPONSORSHIP`): 4 slot con contratti iniziali hash-based ≈
vecchia riga sponsor (quote 45/30/15/10, scadenze SFALSATE); offerte 2-4 per slot
scoperto (taglia ±1 dal rank-reputazione: 82/68/55/45), valore ×(1.5/1/0.55/0.3/0.12);
scommesse eleggibili solo rep≥70 o capienza≥40k, ×1.35 ma rep −1 alla firma e botteghino
−4% finché attive; benefico 0 soldi, botteghino +3% e rep +1 a conguaglio; clausola
merch (15-25% dell'annuo con la nazionalità in rosa — SOLO nazioni ESTERE rispetto alla
lega: per quella di casa sarebbe soldi gratis) e vetrina (multinazionali esigenti, +20%
se top-4); soddisfazione ±(0.2/0.25) su obiettivo, sotto 0.35 il brand NON rinnova
("SCARICA IL CLUB"), altrimenti rinnovo a stessa cifra / progetto ×1.05 / contento
×1.12. **Innesti**: tick tesoreria paga i contratti in 2 tranche (via riga sponsor-base
legacy per AI) e applica il gate-mult sponsor; `settleSponsors` in closeSeason (prima
di advanceOffseason) → `OffseasonSummary.sponsorNews`; il conguaglio salta il vecchio
bonus/malus sponsor quando il sistema è attivo. Ciclo import rotto spostando
`expectedPositionByReputation` in season-economy (treasury la ri-esporta). **Shell/UI**:
`initialSponsors` in newManagerCareer, offerte generate in advanceSeason per gli slot
scoperti (`SessionExtras.sponsorOffers`), Sede → tab **Sponsor** (`SponsorPane`: 4 card
con brand/valore/scadenza/aspettativa/clausola/😊😐😠, pannello offerte con Firma),
sezione "gli sponsor parlano" nell'OffseasonScreen, gazzetta per firme. **Test** 4
(libreria ≥180 e ≥30/taglia, iniziali ≈ baseline ±10% e sfalsati, offerte scalate su
fama e scommesse mai al piccolo su 15 seed, rep/gate per scommesse-benefico, merch solo
con la nazionalità giusta + deluso che non rinnova). Smoke 2 stagioni: contratti che
pagano a tranche, scadenze con "BOOKIFY SCARICA IL CLUB", rinnovo BreezyJet a ×1.12
accanto a offerte rivali, benefica tra le opzioni. Nota emersa: i nomi-club del worldgen
sono misti (un "Northgate Rovers" gioca in Serie A) → il vincolo clausola-estera usa la
nazione della LEGA. Gates: suite **245/245** (4 nuovi), biome 0 su 150 file, tsc
core+UI, vite build.
**F2a-bis — MERCATI ESTERI** (rifinitura utente sulla clausola merch: 'per le nazioni
facili serve invece un mercato-OBIETTIVO — es. un cinese perché l azienda investe lì — e
coi anni i tifosi crescono in quel paese'). MODULE_SPONSORS **§7**. Mondo:
EMERGING_NATIONS (CHN/JPN/USA/KOR/IND), ~4.5% degli stranieri via hash sull id SUL SOLO
percorso foreign (quote-vivaio intatte, stream RNG intatto — 1° tentativo dentro
generatePlayer era codice morto: il worldgen passa SEMPRE la nazionalità). Clausola
'mercato' (multinazionali/grandi, p 0.3): bonus 20-30% con il giocatore in rosa +
crescita fanbase ×2. Club.foreignFans (core additivo): +40k tifosi/stagione col
giocatore (×2 stella ≥80, ×2 sponsor), decay ×0.7 senza, cap 5M, merch = tifosi×2/anno
(headline a 100k/1M) — il mercato resta TUO a sponsor finito (settleForeignFans dentro
settleSponsors). UI: SponsorPane 'I tuoi mercati esteri'. Test: quota emergenti 2-8%,
fanbase compone su 5 stagioni con giocatore+sponsor e decade senza. Suite 246/246.
**F2a-ter — MERCATI CONQUISTATI** (rifinitura utente: 'niente aumento a prescindere — il
piccolo resta a zero per anni, il Manchester decolla, sei in COMPETIZIONE con gli altri
club, e una STIRPE di giocatori della stessa nazione vende i diritti TV lì — somma
piccola ma interessante'). MODULE_SPONSORS §7 riscritto. Core: `ForeignMarket {fans,
streak}` in types.ts, `Club.foreignFans: Record<nazione, ForeignMarket>` (numeri legacy
normalizzati a runtime nei salvataggi). `settleForeignFans` rifatto: crescita = 60k ×
**fama** (rep/100)² × **concorrenza** (0.35+0.65×quota, quota = peso del club / peso
MONDIALE: tutti i club che schierano la nazione, pesati per n° giocatori × stella ×
fama) × stella×2 × sponsor×2; cap 5M×max(0.1,fama); un emergente in rosa APRE il
mercato anche senza sponsor (bug reale trovato dai test: prima non si apriva mai);
**stirpe** = stagioni consecutive, da 3 vende i diritti TV locali (voce `tv` = 120k ×
min(streak,8) × (0.4+fama), ~0.2-1.2M) e si spezza (headline) senza giocatori. UI:
foreignMarketsView con streak+rivali, SponsorPane con 📺 stirpe e ⚔ n rivali. Test
fanbase riscritti in 4: grande conquista/perde, piccolo invisibile 3 anni (zero merch),
mercato affollato frena, TV solo dal 3° anno e <5M. Suite **249/249**, biome, tsc,
vite build, smoke simulate-season.
**F2b — PLUSVALENZE E AMMORTAMENTI** (confermato dall'utente). MODULE_FINANCES **§6**.
Core: `Contract.transferFee?` (scritto da executeTransfer per TUTTI i club — solo dato),
voce ledger `plusvalenza`. `finances/book-value.ts` (puro, derivato §1.2): durata =
endYear−startYear+1, stagioniResidue include la corrente, `bookValue` = fee×residue/durata
(ammortamento lineare), `annualAmortization`, `squadAmortization`, `squadBookValue`.
Cessione (`executeTransfer`): cassa incassa TUTTA la fee ma il ledger si spacca —
`transfer_out` = recupero residuo + `plusvalenza` = fee−residuo (somma = fee → totali
invarianti per costruzione, bande AI salve); fee<residuo → transfer_out = fee con nota
"minusvalenza X" (nessuna spesa fittizia). Vivaio/parametri zero = plusvalenza piena.
Sostenibilità (squad-cost UEFA vero): ratio = (bill×52 + ammortamenti)/ricavi;
capWeekly al netto degli ammortamenti → un 80M su 4 anni pesa 20M/anno sul cap.
Rinnovo = spalma: residuo → transferFee PRIMA di spostare le date (offerRenewal,
applyRenewal negoziato); rinnovo AI post-scadenza AZZERA transferFee (residuo 0, il
cartellino non risorge). Ammortamenti FUORI dal ledger (non monetari): solo
sostenibilità e viste. UI: riga "rosa a bilancio + ammortamenti" nella card
Sostenibilità, etichetta Plusvalenze nel ledger. Test: `book-value.test.ts` 5 (lineare
a zero, split esatto, minusvalenza senza spesa, sostenibilità che morde, rinnovo che
ri-spalma); transfers.test aggiornato (worldgen = plusvalenza piena). Fix lint
pre-esistenti (3 useTemplate unsafe). Suite **254/254**, biome 0, tsc, vite build,
smoke simulate-career 3 stagioni.
**F3 — COPPE NAZIONALI KNOCKOUT** (confermato: 'proprio come Coppa Italia, FA Cup e
Carabao'). Nuovo `docs/MODULE_CUPS.md`; `src/engine/cup.ts` (puro). Tre coppe sulle
leghe esistenti (40 club/nazione, entrambe le divisioni): **Coppa Italia** (tabellone
fisso, teste di serie = prime 8 del tier 1 per reputazione entrano agli OTTAVI, gara
secca in casa della meglio classificata, finale neutra, ×1.2), **FA Cup** (sorteggio
integrale a ogni turno via Fisher-Yates, preliminare alle 16 di rango più basso, ×1.6),
**League Cup** (seeded come la Coppa Italia, ×0.7). 6 turni ai checkpoint
`CUP.AFTER_ROUNDS [3,8,14,20,27,34]`. Partite VERE (buildMatchScript+duelli,
simulateScore, assignGoals, contesto nazionale su lega sintetica con xG del tier 1);
pareggio → rigori deterministici (probabilità dalla forza, clamp ±0.15). **RNG dedicato
per coppa** con stato persistito in `NationalCup.rngState` → campionati byte-identici
con/senza coppe (test dedicato), calibrazione intatta. Limite v1 dichiarato: Elo/
infortuni/squalifiche di coppa non rimbalzano sul campionato. Soldi: premio per turno
superato a ogni vincitrice anche AI (`CUP.PRIZES` ×mult, voce `coppa` accesa), finale
8M/3M ×mult, rep +2/+1, gate utente in casa (×0.8, nota "coppa"). Shell: UI
`SessionExtras.cups` (codec aggiornato, salvi anche a metà coppa), playRound avanza i
turni dovuti + gazzetta (referto gara utente, sorprese, trofeo), chip "Coppa" sulla
mappa → modale tabellone (`cupView`); CLI simulate-season stampa il cammino completo,
`runCareer` gioca le coppe per stagione (`CareerSeason.cupWinners`, 🏆 in
simulate-career). `manage` senza coppe (dichiarato). Test `cup.test.ts` 6 (struttura/
teste di serie, 40→1 con referti, sorteggio FA vs determinismo, premi+rep, byte-identico,
gate+checkpoint). Suite **260/260**, biome, tsc, vite build, smoke season+career.
Nota: il flake noto del test statistico coach-styles si è ripresentato UNA volta nel
run completo (verde in isolamento e nei due run successivi) — da tenere d'occhio.
**COPPE v2 — IL PONTE COL CAMPIONATO** (scelta utente). MODULE_CUPS §2-§3 aggiornati.
Runner (`engine/season.ts`): `unavailableNow(clubId)` (lettura PURA: squalificati +
infortunati alla prossima giornata + fuori lista, niente consumi) e
`applyCupEffects({injuries, fatigued})`; stato `fatiguedUntil` in MatchState e nello
snapshot (`fatiguedUntil?` opzionale → salvataggi pre-coppe ok). Fatica: malus di
squadra `CUP.FATIGUE_MALUS 0.03 × (titolari affaticati/11)` su attacco+difesa nella
giornata successiva, poi evapora — con mappa vuota il fattore è ESATTAMENTE 1 →
calibrazione bit-identica per costruzione. Coppa (`engine/cup.ts`): `playCupStage`
accetta `unavailable` (indisponibili di lega fuori dalla coppa) e `bridge`; il turno
riporta `effects` (infortuni con giornate/gravità) e `participants` (XI per club);
rossi in coppa → `NationalCup.suspended` (serializzato) → saltano il turno di coppa
successivo (squalifiche PER competizione, regola reale); `applySevereHit` SOLO con
bridge:true (1° tentativo lo applicava sempre → il test byte-identico è esploso:
le shell automatiche non devono mutare i giocatori). League Cup sfalsata su
`AFTER_ROUNDS_ALT [2,6,11,17,24,31]` (mai due gare di coppa a settimana). Shell UI:
playRound passa unavailable+bridge, versa effects/fatica nel runner (solo club della
divisione utente) e titola "TEGOLA IN COPPA" per i ko dell'utente. Limiti residui
dichiarati: Elo di coppa fermo, altra divisione senza stato, rotazione automatica.
Test cup 6→9 (indisponibili fuori dalla coppa + rosso che salta il turno dopo,
infortunio che rientra nel runner e fatica che scade+snapshot, fatica che ribalta
almeno un risultato su 12 seed a parità di draw). Suite **263/263**, biome, tsc,
vite build, smoke CLI.
**F4 — L'ESTATE E GLI EVENTI** (design confermato + aggiunta utente: pubblicità per
il pienone ai concerti). Nuovo `docs/MODULE_EVENTS.md`; `src/engine/events.ts` (puro,
solo club utente). **Ritiro** (la città conta): catalogo 10 mete REALI (campo comunale
q40/100k → Dubai q92/3M), effetti = boost forma `1+0.03×q` + infortuni `×(1−0.3×q)`
per 10 giornate via `runner.applyPreparation` (STACK di modificatori club-livello in
MatchState/snapshot: ritiro+tour convivono; injMult innestato nei DuelMods, boost sui
rating effettivi — mappe vuote = fattore 1, calibrazione bit-identica). Voce spesa
`ritiro`. **Tour mondiale**: 16 mete (emergenti+AUS/SAU/MEX/BRA/ARG/RSA+Europa),
`tourQuote/playTour` = 2.5M × fama² × market × affinità (×1.4 tifosi già lì, ×1.2
giocatore della nazione) − viaggio; PUÒ perdere (il piccolo in Cina ci rimette, spesa
`eventi`); gambe pesanti al rientro (lontano: ×0.985 per 2 giornate). Sinergie:
`settleForeignFans(touredNation)` crescita ×1.5 (FANBASE.TOUR_MULT) + SEMINA 5k×fama
senza giocatori; clausola sponsor `tour` (nuovo SponsorClause, clauseFor p 0.2
grandi/multinazionali, saldata in settleSponsors solo con la nazione giusta;
touredNation fluisce guscio→advanceSeason→closeSeason→settleSponsors). **Concerti**:
prerequisito licenza stadio; proposte promoter ai round [4,10,16,22,28,33] (RNG
derivato dal seed, band PARODIA mai persone: Coldplace, Pink Freud, Oasys…), 3 tier
gated su capienza/rep, cachet ×1.25 nelle date scomode; **pubblicità** 3 livelli
(riempimento +0/+0.2/+0.35, costo 0/4/9 per posto — rende a stadio grande e piazza
tiepida, sprecata a stadio pieno); **usura campo** se `homeClash` (data = round di
gara in casa): `applyPitchWear` → in quella gara chi ha stile `possession` (palla a
terra, ENTRAMBE le squadre) ha i mod smorzati ×0.4 verso il neutro + ownShots ×0.96
(`wornStyle` in season.ts; il debug ha mostrato che il flip-test per-partita era poco
sensibile → test sull'intero round). Voci `eventi`/`ritiro` in FinanceEntryType +
etichette UI. Shell: `SessionExtras.summer/concertOffers` (codec), scelte estive
bloccate alla 1ª giornata (`summerLocked`), tab Sede→**Eventi** (`EventsPane`:
prenota ritiro, parti in tour con preventivo, accetta concerto con anteprima
pienone/netto per livello di pubblicità). Test `events.test.ts` 8 (cataloghi, soldi
tour/affinità/perdita, spinta+semina fanbase, clausola tour, stack preparazione in
snapshot + flip, pubblicità concerti + homeClash, usura che punisce solo i
palleggiatori — bit-identico per i catenacciari, spesa ritiro). Suite **271/271**,
tsc, biome, vite build. Settore giovanile RIMANDATO (scelta utente).
**FIX BASEMAP** (segnalazione utente: "manca l'api key per vedere le mappe"): le tile
dark di CARTO (`basemaps.cartocdn.com/dark_all`) ora richiedono una API key → nuovo
`ui/src/basemap.ts`: default OSM standard SENZA chiave, resa scura via filtro CSS
(`invert+grayscale` prima della tinta club in `clubTintFilter`, brightness ricalibrata
×0.55; `plainDarkFilter` per la vetrina città senza tinta); override opzionale
`VITE_BASEMAP_URL`/`VITE_BASEMAP_ATTRIBUTION` in ui/.env.local (documentato in
.env.example) per basemap a chiave già scure. Aggiornati CityHub/MarketMap/CityMap +
attribuzione (solo ©OSM). Da verificare a occhio: la resa dei filtri sulle tile
invertite (tarata alla cieca).
**DASHBOARD FINANZE + STIPENDI ANNUALI** (richiesta utente). `financeDashboard(s)` in
ui/game.ts (vista pura): TUTTE le voci su base ANNUA — entrate/uscite strutturali
ATTESE (stessa fonte del motore: clubSeasonLines alla posizione attesa, sponsor =
Σ contratti attivi, stipendi = bill×52, matchday stimato, ammortamenti flaggati
nonCash fuori saldo) + CONSUNTIVO ledger dell'anno per le voci episodiche (coppe,
merch, eventi, plusvalenze/cessioni, ritiro, cartellini, commissioni, cantieri,
interessi). Totali + **saldo di gestione** + **verdetto "puoi investire?"**
(semaforo: margine, cassa+fido, spazio ingaggi (cap−bill)×52, stato squad-cost, con
le ragioni). Tab Finanze in App: card tesoreria (stipendi/tetto ora in /anno) +
verdetto + toggle **Annuale|Settimanale** (`finBasis`, il componente divide /52) +
tabelle con badge attesi/incassati/spesi/non-cassa + saldo. **Stipendi ANNUALI
ovunque** (motore resta a settimana, conversione solo display ×52): rosa/contratti,
tavolo rinnovi (chiede/oggi/input in M annui → /52), tavolo mercato (richiesta,
bottoni rapidi, input in M annui, accordo), dettaglio giocatore, offseason (tetto/
anno), gazzette pre-accordo/rinnovo, e i DIALOGHI del motore (negotiation.ts +
renewal-negotiation.ts: helper `A(weekly)` = "X.XM l'anno" — K resta per i bonus una
tantum; stringhe pure, zero logica). TODO dichiarato: toggle annuale/settimanale
anche per gli ingaggi (per ora solo annuale, come chiesto). Suite **271/271**, tsc,
biome, vite build.
**HUB TRATTATIVE + DUE CHAT** (richiesta utente: chat col presidente che si CHIUDE
con animazione all'accordo/salto, ingaggio in una NUOVA chat col procuratore, hub con
tutti i tavoli). Solo guscio (motore intatto): `GameSession.negotiations[]` (max 3
tavoli vivi in parallelo; campo `negotiation` legacy migrato al primo accesso da
`allTables`, codec+session aggiornati, azzerati ad advanceSeason). game.ts: start/
fee/wage/close/abandon ora per playerId; `negotiationView(s, playerId)` con
`agentFrom` = indice del primo messaggio `who==='agente'` (lì si SPEZZA il log: zero
cambi al motore); `negotiationHub(s)` = tavoli (stage/mood/fee), rinnovo in corso,
pre-accordi, conteggio offerte AI. MarketMap: tab **🪑 Tavoli** (sostituisce
"Accordi", che vive dentro l'hub) con Riprendi/Vai alla firma/Abbandona/Archivia;
`tableSel` apre il modale per giocatore (key=playerId). NegotiationTable: chat 1 "il
tavolo del presidente" → all'accordo TIMBRO animato "Accordo ✔" (chat-stamp,
cubic-bezier overshoot) + dissolvenza (chat-dimmed) → si chiude nel riassunto verde
("chat CHIUSA — cartellino a X") → chat 2 "nuova chat — il procuratore" entra con
chat-slide-in; salto in fase cartellino = timbro "Saltata ✗" (e in fase ingaggio sul
riquadro procuratore). Typewriter in pausa durante il timbro; riaprendo dall'hub si
rigiocano solo le ultime 2 battute e il presidente parte già chiuso. Nuovo bottone
"⏸ metti in pausa" (modale chiuso, tavolo vivo nell'hub) accanto ad "alzati dal
tavolo" (abbandona). CSS in index.css (stamp-in/chat-in/chat-dim). Nota: riaprire un
tavolo esistente non riaddebita la trasferta (early-return prima di bookTrip).
Suite 271/271, tsc, biome, vite build.
**POLISH ANIMAZIONI** (richiesta utente: esperienza più fluida). Kit CSS in
index.css: ui-in (fade+risalita, .anim-in/.anim-in-slow + delay .d1-.d4 per lo
stagger), modal-pop (overshoot) + backdrop-fade su TUTTI i modali (classifica, coppa,
struttura 3D, dettaglio giocatore, tavolo trattativa, SaveDialog), note-in/toast-in
(toast centrati con -translate-x-1/2: variante translate(-50%)), panel-left/right
(pannelli mercato), transizione+scale(0.96) su button:active GLOBALE (via
prefers-reduced-motion: no-preference), e blocco `prefers-reduced-motion: reduce` che
spegne tutto (ticker incluso). Sparse: card const di App e Offseason (+stagger d1-d3),
wrapper `key={sedeTab}` .anim-in sul contenuto dei tab Sede (rimonta a ogni cambio),
banner msg dei pane, savedNote/buildMsg, schermate ClubShowcase/SavesScreen/Offseason
in anim-in-slow. Solo classi CSS, zero logica. Suite 271/271, tsc, biome, build.
**PLANISFERO DELL'ESTATE** (richiesta utente: ritiri/tour immersivi su mappamondo
con mete che si illuminano). MODULE_EVENTS §5-bis. Cataloghi con coordinate
(RitiroSpot.lat/lon opzionali, 'casa' = città del club; TourDestination obbligatorie
— 1° tentativo: la regex ha saltato le entry multilinea usa/mex, fixate a mano).
Nuovo `ui/SummerMap.tsx`: Leaflet world (basemap keyless + tinta club, worldCopyJump),
apertura cinematografica (parte dalla città del club, flyTo mondo dopo 450ms), anello
"casa tua", pin emoji 🏔/✈ (grayscale idle, hover scale, tooltip con numeri), click →
flyTo + scheda overlay con conferma (Prenota/Parti; nascosta se locked/già deciso),
alla scelta `decorate()`: pin acceso con alone pulsante (pin-glow drop-shadow), gli
altri spenti (pin-off), rotta di volo tratteggiata animata casa→destinazione
(flight-dash su stroke-dashoffset); scelte esistenti decorate al mount (persistono
riaprendo). Badge di stato in alto (Ritiro/Tour scelti). EventsPane: liste sostituite
dalla mappa (prop `id: ClubIdentity` al posto di accent); concerti invariati. CSS in
index.css con blocco reduced-motion. biome-ignore su useExhaustiveDependencies (mappa
one-shot). Suite 271/271, tsc, biome, vite build.
**L'IMPERO SUL PLANISFERO** (richiesta utente: mercati esteri come territori occupati
stile gioco di guerra). MODULE_EVENTS §5-bis esteso. `empireView(s)` in ui/game.ts:
markets (foreignMarketsView + `garrison` = giocatori della nazione in rosa + `rank`
avamposto/colonia/roccaforte/impero alle soglie 20k/100k/1M), `targets` (clausole
sponsor mercato/tour), totali (tifosi, merch, stima TV stirpe). SummerMap:
NATION_COORDS (25 nazioni), per ogni territorio L.circle che respira
(territory-breathe, raggio 180km+√fans×1100 cap 1100km, tinta club o grigio se
scoperto, bordo tratteggiato ⚔ se conteso), rotta di rifornimento tratteggiata verso
casa (supply-path lenta), targa `territory-tag` (nazione · tifosi · rango · ⚔ · 📺)
con tooltip dettagli (guarnigione/rivali/sponsor/decadenza); obiettivi sponsor =
🎯 pulsanti (objective-pulse) con tooltip del brand; bollettino "🌍 il tuo impero"
in basso a sinistra (territori, tifosi, rendita ~merch+TV, contesi, obiettivi).
CSS + reduced-motion. Suite 271/271, tsc, biome, vite build.
**IMPERO V2 COMPLETO + TERRITORI VIVI + GRAFICI** (piano confermato). Docs:
MODULE_SPONSORS §7 (asset), MODULE_EVENTS (impero v2 + grafici). Core additivo:
`ForeignMarket.shops?/fanClubs?`. Motore (sponsors.ts): `maxShopsFor` (0/1/2/4 per
soglie 20k/100k/1M), `buildShop` (2M, spesa 'other') / `foundFanClub` (1M, ≥20k
tifosi, max 3) con guardie; settle: merch ×(1+0.15×negozi), crescita ×(1+0.1×sedi),
decadenza addolcita (DECAY+0.06×sedi cap 0.92), FIDELIZZAZIONE AUTOMATICA (≥100k e
stirpe ≥3 → +1 sede/stagione con headline); `rivalPresence` (top-3 club per peso).
Missioni (engine/events §missioni): `Mission`, `generateMissions` (hash, max 2,
template apri/colonia/roccaforte/stirpe/guarnigione, scadenza 3 anni),
`checkMissions` (compiuta → rep+1 + headline; scaduta cade). `amortizationInYear`
in book-value (piano futuro reale). Shell: SessionExtras `empireHistory`/
`financeHistory` (registrate ad advanceSeason, max 12 anni), `missions` (check+regen
alla chiusura, seed iniziale in newManagerCareer), `territoryPins` (cosmetici;
`syncTerritoryPins` genera pin jitterati per le sedi automatiche); azioni
`buildTerritoryShop`/`foundTerritoryFanClub` (guardia cassa+fido); viste
`territoryView`, `financeTrends` (forecast 5 anni "a bocce ferme": strutturali attese
+ bill corrente + amortizationInYear), empireView esteso (rivalTop, shops/fanClubs,
history, totalHistory, missions). UI: `ui/geo.ts` (NATION_COORDS condivise),
`ui/charts.tsx` SVG zero-dipendenze (Sparkline, SeasonNetBars ±con barre-previsione
tratteggiate, DualLines ricavi/costi — dataviz skill: coppia verde/rossa ΔE deutan
6.5 ⇒ encoding secondario OBBLIGATORIO: costi sempre tratteggiati + etichette
dirette + testo in inchiostro; HBars con aria-label); SummerMap: click sul territorio
→ zoom nazione + pannello (sparkline, rivali, contatori) + PIAZZAMENTO asset col
click (mirino, pin 🏪/🏠, banner), anello rivale rosso tratteggiato (raggio ∝ forza
rivale/tua), sparkline impero nel bollettino; EventsPane: card 🎖 missioni; Finanze:
sezione 📈 (DualLines storia, SeasonNetBars storia+previsione con toggle 3/5 e nota
metodo, composizione entrate/uscite HBars). Test: +2 events (asset nel settle con
auto-sede e retention, missioni deterministiche/premio/scadenza), +1 book-value
(amortizationInYear si esaurisce). Suite **274/274 in sequenziale** (biome, tsc,
vite build ok). ⚠ NOTA INFRA: il test statistico coach-styles fallisce SOLO nei run
paralleli di vitest (verde in isolamento, in coppia con calibration e in
`--no-file-parallelism`, input deterministici identici) — sospetto risorse worker,
non regressione; da investigare a parte (eventuale `fileParallelism: false` in
vitest.config o pool forks dedicato).
**UFFICIO COMMERCIALE + INFLUENZA MONDIALE + FIX MAPPA CITTÀ** (piano confermato,
punto 3 validato: "eliminare" = spodestare il dominante via sorpasso). Nuova
STRUTTURA in città (identity: `ClubIdentity.ufficio`; CityHub: Structure 'ufficio',
marker 'globe'; App: Screen 'ufficio' → `CommercialMap` a tutto schermo; hubDetails
con mercati/tifosi nel mondo). **CommercialMap.tsx**: il planisfero dell'influenza —
zone TUE (empire layer TRASLOCATO da SummerMap, che torna solo estate; EventsPane
senza card missioni), club DOMINANTE per nazione nel SUO colore sociale
(`dominantClubIn` in sponsors.ts = max marketWeight; `influenceView` in game.ts con
dati per clubIdentity), **spione** (selettore club → `clubZones`/`presenceByNation`
→ zone che LAMPEGGIANO nel colore del club scelto, classe zone-flash), territorio
zoom+asset+missioni come prima. **Missioni**: nuovo kind `sorpasso` ("Supera il
{club} nel marketing in {nazione}", rivalClubId/rivalName nel dato, check = mio peso
> suo; rivale sparito = trono vacante) + TUTTI i testi riscritti PER IL GIOCATORE
con campo `hint` (il "come funziona": formula del peso marketing, crescita tifosi,
stirpe) — richiesta utente. **Help component** (`ui/Help.tsx`, button + tooltip CSS
help-pop, a11y: era span+tabIndex → biome noNoninteractiveTabindex → button):
"?" sparsi in CommercialMap (intestazione, impero, spione, missioni, stirpe/negozi/
sedi nel pannello territorio), SummerMap (ritiro/tour), Finanze (verdetto,
squad-cost). **Fix mappa città** (richiesta utente): STADIUM_COORDS reali per le 32
città (San Siro, Olimpico, Maradona, Wembley, Old Trafford… — mai più stadi in
mare; multi-club stessa città = scarto ±0.004; fallback offset per città ignote);
marker strutture con COLORI FISSI ad alto contrasto (STRUCT_COLOR: stadio oro,
campo azzurro, sede magenta, ufficio ciano — niente più colore club mimetico).
Test: +sorpasso in events.test. Suite **274/274 (sequenziale)**, biome, tsc, vite
build. Nota: flake parallelo coach-styles invariato (infra, non regressione).
**NAZIONI-POLIGONO + STEMMI + FIX TOOLTIP** (richiesta utente). Ufficio Commerciale:
via i cerchi — le NAZIONI si illuminano davvero: ui/worldShapes.ts (world-atlas
countries-110m TopoJSON bundlato ~100KB + topojson-client, mapping codice-gioco →
ISO numerico zero-padded, ENG=GBR alla 110m; cache; fallback cerchio se manca la
forma). paintNation() in CommercialMap: poligono per territori TUOI (fillOpacity ∝
√tifosi, click → territorio), nazione del club DOMINANTE nel SUO colore, zone
spiate che lampeggiano. STEMMA VERO + nome sotto per il dominante di ogni nazione
(crestFlagHtml: renderToStaticMarkup(<Crest/>) in divIcon, ⭐ dove domini tu; CSS
.dom-flag/.dom-name, float della vetrina spento). Help: il popover si RIBALTA sotto
se il chip è nel bordo alto (misura getBoundingClientRect al mouseenter) e si
sposta se sfora ai lati (.help-pop.below + marginLeft). Suite 274/274 sequenziale,
biome, vite build. **BARRA AZIONI SUL PLANISFERO + TOOLTIP IN PORTAL** (richiesta utente). Help: il
popover è renderizzato in PORTAL su document.body (position:fixed, z 99999,
.help-pop-portal) — mai più coperto dai pannelli, con flip sotto al bordo alto e
clamp laterale (misura al mouseenter). Ufficio Commerciale: TUTTI gli stati sono
cliccabili (territori tuoi, nazioni dominate, e terre di nessuno con poligono quasi
invisibile) → BARRA AZIONI in basso (focusNation): riepilogo (tifosi tuoi/rango,
dominante o 'terra di nessuno', ? con la ricetta di conquista) + azioni VERE:
🗺 Gestisci territorio (apre pannello+zoom), 🔍 Cerca giocatori {nazione} → apre il
MERCATO col filtro nazionalità già pronto (App.scoutNation → MarketMap
initialNationality, azzerato all'uscita), ✈ Porta il tour qui (chooseTour diretto se
estate aperta, tooltip spiega perché è disabilitato), 🕵 Spia il dominante (setta lo
spione). Suite 274/274 sequenziale, biome, tsc, vite build. **BARRA AZIONI COMPLETA: SPONSOR-NAZIONE + CONFRONTO STORICO** (richiesta utente).
Barra dell'Ufficio Commerciale: alle 4 azioni si aggiungono 🤝 Sponsor {nazione}
(pannello inline: brand del paese da SPONSOR_BRANDS via nationBrands(s, nation) con
stato ✓ firmato con te / → ti sta offrendo / possibile partner, ? sulla meccanica
merch) e 📊 Confronto storico, che appare SOLO cliccando lo STEMMA del club
dominante (focus.viaDominant): barre TU-vs-LORO del peso marketing di oggi + linee
per stagione (DualLines con nuovo unit='peso'). Storia: nuovo
SessionExtras.influenceHistory (per nazione: {year, mine, top, topName}, max 12,
registrato ad advanceSeason per tutte le NATION_COORDS con presenza; la linea 'top'
segue il dominante di ogni anno chiunque fosse) — codec+session. Viste in game.ts:
nationBrands, influenceCompare. Suite 274/274 sequenziale, biome, tsc, vite build.
**PROMEMORIA AL DS** (richiesta utente). Nuova azione 📋 nella barra del planisfero:
lasci una nota su una nazione e in ~2 giornate il DS porta in Gazzetta i 3 migliori
profili di quella nazionalità ALLA TUA PORTATA (engine puro dsNationReport in
market/negotiation.ts: stesso score/filtri di dsSuggestions ma per nazionalità,
senza vincolo di ruolo, zero RNG); i segnalati prendono +2 osservazioni scouting.
Guscio: SessionExtras.dsReminders (max 3, dedup, dueRound=nextRound+1; a cavallo di
stagione le note pendenti si riportano a dueRound 2), leaveDsReminder /
dsReminderPending in ui/game.ts, consegna in playRound, bottone disattivato
('Il DS ci sta lavorando…') finché il rapporto non esce. Docs: MODULE_MARKET §8.6.
Suite 274/274 sequenziale, biome, tsc, vite build.
**NOMI CLUB = CITTÀ + COLORI SOCIALI** (richiesta utente). Via i nomi di fantasia:
CLUB_NAME_POOLS in generation/names.ts (40 combinazioni curate per ITA e ENG, blasoni
nelle prime 20 = prima divisione, mescolate col RNG dentro la divisione; fantasia solo
come fallback per nazioni senza pool). Esempi: Milano Rossoneri/Nerazzurri, Torino
Bianconeri/Granata, Roma Giallorossi/Biancocelesti, Londra Reds/Blues/Whites/Claret/
Hoops, Manchester Reds/Sky Blues. UI identity.ts: il nome si PARSA — città vera dal
nome, maglia = kit del suo appellativo (CITY_KITS ora porta nick per ogni maglia),
soprannome = i colori ('gli Azzurri', 'the Reds'); ~36 città NUOVE (Lecce…Foggia,
Wolverhampton…Barnsley) con coordinate vere di città e stadio. shortName senza doppioni
(MIL/MIR, LON/LOB/LOW/LOR/LOH). Vecchi salvataggi: i nomi di fantasia cadono sul
sorteggio deterministico di prima. applyRealPacks (città+kitPrimary) ora aggancia
SEMPRE il club giusto. La generazione consuma draw RNG diversi → mondo diverso a
parità di seed: rilanciato calibrate (bande ok, campione 82.9 / retro 24.2) e
aggiustati 3 test seed-dipendenti rendendoli robusti al mondo (tetto contract.wage
nel confronto fan/mercenario; ospite forzato catenaccio nel ramo bit-identico
dell'usura campo; rinnovo-accettato con stipendio sotto mercato e monte largo).
tools/names-smoke.ts stampa le 4 leghe. Suite 274/274 sequenziale, biome, tsc, vite build.
**LORE VERA NELLA VETRINA CLUB** (richiesta utente: 'il riepilogo con la storia della
società più vero possibile'). Nuovo ui/src/lore.ts: CLUB_LORE per TUTTI gli 80 nomi del
pool — anno di fondazione REALE della tradizione (Genova Rossoblù 1893, Nottingham Reds
1865, Stoke 1863…) e storia di 2-3 frasi che evoca il club corrispondente SENZA nomi
propri di persone/società reali (Superga, il Grande Torino, gli Invincibili, il
'clamoroso al Cibali', il boemo di Foggia, il presidente rockstar di Watford…).
identity.ts: se il nome parsa, founded e history vengono dalla lore; i club di fantasia
dei vecchi salvataggi restano sui template generici. Verifica incrociata pool↔lore 80/80
senza buchi né orfani. Suite 274/274 sequenziale, biome, tsc, vite build.
**MANTO ERBOSO DELLO STADIO** (richiesta utente). Scelta stagionale dell'altezza
dell'erba di casa, SOLO prima della 1ª giornata, effetto su ENTRAMBE le squadre che
giocano su quel campo (ciascuna per il suo stile): 🌱 bassa = palla che corre (possession
amplificato FAST_POSSESSION 1.3 + tiri 1.03, catenaccio smorzato 0.85; manutenzione
SHORT_UPKEEP 200k a ledger), ⚖ media = fattore ESATTAMENTE 1 (AI mai in mappa →
byte-identico, garanzia calibrazione), 🌾 alta = palla che frena (possession 0.6 +
tiri 0.97, catenaccio 1.15). Engine season.ts: GrassLength/GRASS, wornStyle
generalizzato in pitchStyle (erba poi usura concerto, moltiplicativi), runner.setGrass,
RunnerSnapshot.grass additivo (save vecchi = media). Guscio: SessionExtras.grass
{year,length,paid}, chooseGrass/grassView, lock nextRound()>1, reset a ogni estate.
UI: card 'Manto erboso' nella pagina Stadio con ? e lucchetto. Docs MODULE_STADIUM §4b.
TODO dichiarato: manto nei turni di coppa in casa. grass.test.ts: media bit-identica,
bassa/alta flippano il round, stili non interessati bit-identici, snapshot roundtrip.
Suite 278/278 sequenziale, biome, tsc, vite build.
**IRRIGAZIONE + CALENDARIO/AGENDA + CALL** (richiesta utente, bundle). (1) Irrigazione:
Watering/WATER in season.ts, stesso asse dell'erba e MOLTIPLICATIVA (bagnato: possession
1.15/tiri 1.015/catenaccio 0.92; asciutto: 0.8/0.985/1.08; normale = 1, byte-identico),
runner.setWatering + snapshot additivo, WET_COST 25k a gara in casa bagnata (addebito in
playRound), abitudine persistente tra stagioni, riga nella card Manto erboso. (2)
Calendario: ui/calendar.ts (round→data deterministica: giorno 0 = 10/8, domenica dalla
1ª ≥24/8, coppe mercoledì), SessionExtras.day, agendaView (partite/coppe/finestre/
deadline/offerte/concerti/call/DS/estate/fine), goToDay col clamp al prossimo impegno
OBBLIGATORIO (partita o call), CalendarScreen (📅 nell'HUD con data). (3) Call:
PlannedCall in sessione; startNegotiation ora esige l'appuntamento — primo click fissa
la call (1-5 gg hash, +2 se venditore rep≥75, 1 al deadline); presidenti VECCHIO STAMPO
(temperament≥0.6 o ambition≤0.35) niente call: ti vogliono in sede → tavolo solo con
✈ bookTrip (sconto in-persona esistente); procuratori nei rinnovi 0-3 gg telefonici;
annullo dall'agenda; MarketMap coi bottoni call-aware (📞 Call / 📞 data / 📞 Entra /
✈ ti aspetta). Docs: MODULE_STADIUM §4b (irrigazione), MODULE_UI §7. grass.test.ts 5
test (+ irrigazione bit-identica/flip + snapshot). Suite 279/279 sequenziale, biome,
tsc, vite build.
**ICONE MATERIAL** (richiesta utente). npm material-symbols (font variabile Material
Symbols Rounded, bundlato offline, import in main.tsx), componente Ic (ui/src/Ic.tsx,
em-based + fill per gli stati attivi, icHtml per le divIcon Leaflet, classe .msr-fill
per il FILL dentro stringhe HTML), baseline CSS in index.css. Sostituite le emoji
nella CROMATURA dell'interfaccia: HUD (play_arrow/skip_next/work/calendar_month/save),
giorno-notte (dark_mode/light_mode), card manto+irrigazione (grass/balance/forest,
water_drop/sunny) e lucchetti (lock), agenda (sports_soccer/trophy/swap_horiz/alarm/
payments/mic/call/flight/description/beach_access/sports_score + fast_forward),
mercato (call/flight_takeoff/star con fill sul taccuino), Ufficio Commerciale (public/
military_tech/map/person_search/assignment/flight_takeoff/visibility/handshake/
monitoring/storefront/home/swords) incluse le targhe-territorio nelle divIcon
(camping/flag/castle/crown/swords/tv, stella dominante). Le emoji RESTANO nei testi
narrativi (gazzetta, chat, storie, tooltip di colore). Suite 279/279, biome, tsc, build.
**TRATTATIVE V2: AGENTE VENDITORE + RIFLESSIONE + CONCORRENTI** (richiesta utente).
Diagnosi: la concessione inseguiva l'offerta dell'utente (ask trascinato al floor in
3-4 giri). Ora il presidente è un agente a utilità deterministico: valutazione STABILE,
zona d'accordo (sotto floor×0.9 non concede nulla), curva di concessione da resist
(composure/mood/deadline) spalmata sulla pazienza (3-6 giri), ultimatum unico, 'ci
penso' 1-3 giorni (stage pending + resumeDay in agenda) da cui può uscire un
CONCORRENTE vero (club con bisogno+budget, bid da hash) che alza ask/floor — e se
abbandoni o sfori la pazienza il rivale CHIUDE davvero (executeTransfer + gazzetta).
dsLo/dsHi: la stima del DS della zona, in plancia. Guscio: hearAnswer, auto-resolve
in playRound, abandonNegotiation con beffa, hub/agenda/viste aggiornate; UI: banner
rivale, pannello riflessione con 'Senti la risposta', stima DS. Docs MODULE_MARKET
§8-bis. 4 test nuovi (9/9 nel file). Suite 283/283 sequenziale, biome, tsc, vite build.
**STRUTTURA DELL'AFFARE V3 + AGENTE SULL'INGAGGIO** (richiesta utente). Al tavolo:
CONTROPARTITE (proposeSwap: il venditore accetta solo se gli serve — bisogno ruolo o
overall ≥ sua media — e la valuta SWAP_VALUE 0.85×base DENTRO l'offerta; alla firma
doppio executeTransfer, ledger/plusvalenze veri su entrambi i lati); RECOMPRA
(Contract.buyback additivo nel core; offerta da te = valutazione×1.5 con floor×0.9,
o PRETESA dal presidente sui giovani ≤23 a fee×1.6; esercitata dall'ex club ad
advanceSeason con hash p0.3 se il ragazzo è cresciuto → transfer + gazzetta);
PRESTITO-RITORNO (offerLoanBack: floor×0.93, preDeal con arrivalYear=year+1 onorato
l'estate dopo); RATE 1-3 (setInstallments: +4%/rata relativa, il venditore povero di
cassa rifiuta; venditore pagato subito, tu scadenzi in installmentsDue addebitate a
ogni chiusura). offerFee ora ragiona sull'offerta EFFETTIVA contanti+contropartita
(fix: lastOffer per resolveThink non veniva mai scritto). Ingaggio: agente v2 anche
lì (zona wageFloor×0.85, WAGE_PATIENCE 3, passi decrescenti, wageUltimatum unico).
Guscio: swapCandidates/tableSwap/Buyback/LoanBack/Installments, closeNegotiation
gestisce loanBack+schedule, playRound filtra preDeals per arrivalYear, codec/session
+= installmentsDue. UI plancia: riga Struttura (select contropartita col valore,
+recompra/badge pretesa, +resta 1 anno, select rate, contanti-per-pareggiare).
Docs MODULE_MARKET §8-ter. 4 test nuovi (13/13 nel file). Suite 287/287 sequenziale,
biome, tsc, vite build.
**G1 — STATISTICHE PER GIOCATORE + PAGELLE** (piano G1→G2→G3 confermato: via il
numeretto, valutazione reale). Engine: blocco G1 in player-stats.ts (ATTENZIONE:
stats.ts e player-stats.ts esistevano già — sovrascritti per sbaglio e recuperati da
git, il G1 è stato FUSO in coda a player-stats.ts accanto a topScorers) —
PlayerSeasonStats (28 campi: tiri/SoT/xG/xA/keypass/dribbling/passaggi/progressivi/
recuperi/contrasti/aerei/anticipi/spazzate/errori/cleansheet/subiti/parate/PSxG/km/
cartellini/pagelle), accumulateMatchStats a fine playMatch per TUTTA la lega,
attribuzione deterministica via hash dai totali VERI (tiri/xG esposti additivamente
da xg.ts in MatchResult; gol/assist/minuti veri dagli eventi, minuti da sub/rossi),
pagella 4-10 al mezzo punto. Runner: MatchState.playerStats + snapshot additivo +
runner.playerStats(). UI minima: blocco 'la stagione' nel dettaglio giocatore (media
pagella colorata + statistiche per ruolo GK/DF/altri). Docs SPEC §20. 4 test nuovi
(quadratura gol, invariante portiere, snapshot/resume, marcatori sopra la media).
Suite 291/291 sequenziale, biome, tsc, vite build. PROSSIMO: G2 (fascia+archetipo al
posto dell'overall OVUNQUE, radar percentili di ruolo scouting-gated) poi G3 (valore
= base × forma pagelle/rendimento × coefficiente campionato, bande ±30%).
**G2 — IL NUMERO SPARISCE + RADAR + MOVIMENTI** (richiesta utente, con l'aggiunta
dei movimenti). ui/band.ts (bandOf 6 fasce parlate + starString ★): overall MAI più
mostrato — scheda giocatore col badge-fascia al posto del numerone, attributi a BARRE
senza cifre, rosa/mercato/DS/contratti/contropartite/medie-rosa a stelle. Radar
percentili di ruolo (percentilesFor + ui/Radar.tsx SVG): 6 assi per ruolo dalle stats
G1, percentile midrank vs pari ruolo ≥180', gate scouting ≥3 osservazioni per i non
tuoi, nella scheda e nel tavolo di trattativa accanto alla heatmap. MOVIMENTI senza
palla (playerMovements in core/archetypes.ts, puro/deterministico): 1-3 frasi da
report per i 17 archetipi con varianti da attributi (profondità/mezzaluna, taglio
dentro, sovrapposizione vs terzino bloccato, box-to-box, spalle alla porta…), nella
scheda giocatore. Docs SPEC §20-bis. 1 test nuovo (300 giocatori: 1-3 frasi,
determinismo, coerenza archetipo). Suite 292/292 sequenziale, biome, tsc, vite build.

**G3 — IL VALORE SEGUE IL RENDIMENTO** (richiesta utente, con vincolo esplicito:
la media pagelle muove TUTTI i ruoli). performanceFactor in market/value.ts (FORM,
clamp 0.7-1.3): media pagelle ±22%/punto dal 6 per chiunque + contributo di ruolo
(gol+assist/90 FW-MF, clean-sheet rate DF-GK, xG-evitati GK) × coefficiente campionato
(B ×0.6) × evidenza (<450' verso il neutro); senza stats = 1. Applicato: tavolo
d'acquisto (openNegotiation opts.formFactor su ask/floor/DS + riga 'stagione di
grazia/annata storta'), righe mercato, offerte AI per i tuoi (aiOffersForUser formOf
dal runner), contropartite (proposeSwap/swapCandidates), quotazione in scheda con
±N% forma colorato. AI-AI a valori base (stats solo campionato utente, dichiarato).
Docs SPEC §20-ter. form.test.ts 5 test (universalità 4 ruoli il punto chiave).
Suite 297/297 sequenziale, biome, tsc, vite build. Trittico G1-G2-G3 COMPLETO.
**FIX MEZZALUNA** (correzione utente): la mezzaluna è il taglio ad ARCO per attaccare
la PROFONDITÀ aggirando il fuorigioco, non il venire incontro. playerMovements:
punta d'area veloce 'attacca la PROFONDITÀ col taglio a MEZZALUNA', seconda punta
'finta di venire incontro, poi MEZZALUNA in PROFONDITÀ alle spalle della linea',
trequartista torna a 'viene incontro corto' (niente mezzaluna). Test verdi.
**REPERTORIO MOVIMENTI COMPLETO** (lista proposta + aggiunta utente marcatura
UOMO/ZONA). playerMovements esteso a ~40 varianti: specializzato marcatura a UOMO
('ti segue fino negli spogliatoi') vs a ZONA (marking vs positioning ±5, su marcatore
E centrale d'impostazione), scala-a-uomo vs passa-la-marcatura (decisions), copertura
della profondità, CONDUZIONE del centrale, UNDERLAP del terzino di spinta,
terzino-bloccato-REGISTA aggiunto (variante nobile), la PAUSA del regista, PENDOLO
del mediano, TERZO UOMO e SECONDO PALO della mezzala, ROTAZIONE del tuttocampista,
DOPPIO MOVIMENTO lungo-corto e taglio sul PRIMO PALO della punta, difesa palla della
boa, CANALE della seconda punta, movimento A USCIRE del falso nove, MEZZO SPAZIO e
FALSO PIEDE dell'ala invertita, doppio passo e LATO CIECO dell'ala, portiere-leader
che comanda i piazzati (personality.leadership), e i trasversali da ALTEZZA VERA
(playerHeight, ora importata in archetypes): TORRE sui piazzati DF ≥190, TERZO TEMPO
FW ≥188. Selezione: la 1ª frase (identità) resta sempre, le altre 2 le sceglie
l'hash stabile nel repertorio maturato. Suite 297/297, biome, tsc, vite build.
**TIPO DI CORSA** (richiesta utente: le leve). runningStyle in core/physique.ts,
derivato da baricentro (altezza vera) + pace + stamina, 6 profili: Falcata lunga
(leve lunghe+velocità: entra in velocità tardi ma la TIENE), Diesel (leve lunghe
lente), Esplosivo (leve corte+velocità: accelerazione nei primi metri, meno tenuta),
Passo frequente (leve corte lente: duelli stretti), Mediofondista (stamina ≥72),
Corsa equilibrata. Mostrato in testa alla card 'come si muove' della scheda (icona
sprint + label + descrizione). Deterministico, mai memorizzato. 1 test nuovo
(falcata/esplosivo coerenti col fisico su un mondo intero). Suite 298/298, biome,
tsc, vite build.
**IL TIPO DI CORSA MORDE IN CAMPO** (scelta utente). duels.ts: lo stile di corsa
modula il GAP EFFICACE del duello — attaccante ESPLOSIVO +BURST_EDGE 0.12 sempre
(brucia il primo passo), FALCATA +STRIDE_EDGE 0.15 ma SOLO sui gap già ampi
(OPEN_GAP 0.35: il lanciato); difensore esplosivo/frequenza −BURST_COVER 0.08
(recupera nello stretto), falcata difensiva −STRIDE_COVER 0.10 sui gap ampi (copre
la profondità). Meccanismo invariato (pesi-cartellino redistribuiti, injMult):
Poisson dei gialli intatta per costruzione. Calibrate rilanciato: bande OK (campione
82.5, retro 23.7). 3 test nuovi in duels.test (esplosivo > equilibrato; falcata
neutra nello stretto e amplificante nel lanciato — gotcha: 182cm prende un
micro-bonus baricentro, il neutro puro è 183; coperture difensive). Suite 301/301
sequenziale, biome, tsc, vite build.
**FORMAZIONE CON LE PEDINE v1** (richiesta utente: 'iniziamo solo con questo').
Campo SVG verticale con pedine colorate per REPARTO (GK giallo/DF azzurro/MF verde/
FW rosso) + panchina; slot fissi 4-4-2 (LINEUP_SHAPE), l'utente sceglie CHI via
click-click (pedina↔pedina scambia, pedina←panchina entra; 🚑 indisponibili bloccati,
'!' fuori ruolo); 'XI dell'allenatore' resetta. Engine: runner.lineup(clubId) getter
additivo. Guscio: formationView/formationSwap (validateAssignment)/resetFormation.
UI: FormationPitch.tsx + tab Formazione|Rosa nel Campo. Nota: la firma di un acquisto
resetta a bestAssignment (dichiarato). Docs MODULE_UI §8. Suite 301/301, biome, tsc,
vite build. APPROFONDIMENTI CONCORDATI: moduli/posizioni libere, poi si vedrà.
**LAVAGNA TATTICA A DUE FASI** (piano discusso e confermato + aggiunta fasi).
Pedine LIBERE trascinabili su due fasi possesso/difesa (board per-fase in
SessionExtras); la fase DIFENSIVA definisce il modulo nominale via fasce verticali
→ SlotAssignment → setLineup (GK vincolato in zona); validateAssignment allentata
(1 GK, ≥2 DF, ≥1 MF → 3-4-3/5-3-2 legali, test dedicato); modulo LETTO dalle pedine.
Fit del punto verde/ambra/rosso (ROLE_SPOTS ruolo×zona×lato), playableRoles nel core
(primario da archetipo+piede — invertita lato opposto —, secondari da attributi,
testati), pannello con fascia+archetipo+corsa+ruoli+RADAR abilità senza numeri
(abilityAxes, set GK), FRECCE dei movimenti per fase (mezzaluna/sovrapposizione/
taglio dentro/pendolo/rientri, toggle), scambi che ereditano le posizioni. NOTA
INFRA: scoperto che tsc root NON copre ui/ (per questo campoTab e 'hint' erano
sfuggiti) → npm run check:ui nei gate d'ora in poi; sanati errori UI latenti.
Suite 304/304, biome, tsc core+UI, vite build.
**LAVAGNE SALVATE + DUELLO DI GIORNATA** (i due approfondimenti concordati).
(1) Lavagne salvate (max 3): savePreset/applyPreset/deletePreset/presetList in
game.ts — XI + posizioni di ENTRAMBE le fasi con nome (chip sotto il campo, salva
via prompt, richiamo con validazione: rifiuta se un giocatore non è più in rosa);
SessionExtras.boardPresets nel codec. (2) Duello di giornata sulla lavagna:
matchupView — pericolo n°1 del prossimo avversario (duelThreat sul suo XI, soglia
0.35) con archetipo+corsa, e il TUO marcatore consigliato = DF che minimizza il
gap efficace CON gli aggiustamenti da stile di corsa (stessa formula dei duelli:
BURST/STRIDE edge e cover) + peso marcatura; avvisa '— è in panchina!' se il
consigliato non è nell'XI. Card rossa sotto il campo. Suite 304/304, biome,
tsc core+UI, vite build.
**PIANO PARTITA T1+T2** (impianto discusso e confermato; 'user friendly + animazioni
da designer'). Engine plan.ts + wiring season (dettagli SPEC §21): stile imposto con
attrito 0.6, linea alta/bassa con depthDanger (velocità+corse), uomo/zona (soglia
marking 62 + duelli ×1.25), aggressività (duelli+ritmo, cartellini sempre
redistribuiti), canale PALLE INATTIVE (torri da altezza vera, schema, 2 marcature
speciali con matchup, preventive, battitore) e CAPITANO designato (matchStrength
captainId). Piano assente/vuoto = fattori 1 (byte-identico, testato). Runner
setPlan/planOf + snapshot teamPlan; planDuels con defFactor. Shell: SessionExtras.plan,
updatePlan/updateSetPiece/setSpecialMark, planView con consigli VIVI sul prossimo
avversario, setPieceView; advanceSeason conserva il piano e azzera le speciali. UI
MatchPlan.tsx (tab Piano partita): Seg col cursore animato, linea che scivola sul
mini-campo, gauge rischio-profondità animato e colorato, card-stili con fit-bar,
torri→marcatori con link-draw animato e tower-pulse, toggle preventive, select
battitore/rigorista(cosmetico dichiarato)/capitano ©; CSS nuovo in index.css con
reduced-motion. plan.test.ts 6 test. Suite 310/310, biome, tsc core+UI, vite build.
**TABELLA CONTRATTI RIVISTA** (richiesta utente): colonna RUOLO fine (playableRoles
primary, badge) in testa, via le stelle, ingaggio NETTO (~52% del lordo, cuneo
fiscale da calciatore — approssimazione display, il motore resta a lordo) e LORDO
su base annua, scadenza invariata. contractRows += role/wageNet.
**FINANZE — CONTROLLO TOTALE** (richiesta utente: 'tutto sotto controllo, vari
aspetti di costi e guadagni'). Nuova vista financeDetail(s) in ui/game.ts (tutto
derivato, zero stato nuovo): monte ingaggi scomposto (top-6 con ruolo fine, lordo/
netto annuo e quota % sul totale + spesa per reparto GK/DF/MF/FW), impegni futuri
su 3 anni (amortizationInYear + rate di installmentsDue raggruppate per anno) e
contratti in scadenza con gli ingaggi che si liberano, il mercato dell'anno dal
ledger vero (cessioni con plusvalenze evidenziate, acquisti, commissioni agenti,
saldo), la giornata-tipo allo stadio (botteghino totale/medio a gara, gare in casa,
costi matchday, commerciale, capienza). UI in App.tsx tab Finanze: 4 card anim-in
tra il verdetto e il bilancio di gestione, barre gauge-fill (quota ingaggio, mini
colonne per reparto, barre impilate ammortamenti+rate), Help chip su ogni card.
Suite 310/310, biome, tsc core+UI, vite build.
**UFFICIO MARKETING** (richiesta utente + tutte e 3 le idee extra approvate: rinnovi
con memoria, striscia sold-out, prezzi per settore). Spec in MODULE_STADIUM §3.4.
Nuova città-struttura 'ufficioMarketing' (2M, catalogo CITY_STRUCTURES, piazzata
sulla mappa: la densità di tifo del punto → officePower 0.6+0.8d potenzia le
campagne). Nuovo owner finances/marketing.ts (puro, ZERO RNG): listino per classe
di gara (campionato/cartello/coppa, 3 fasce; cartello auto = derby cittadino via
prima parola del nome o rep avversaria ≥72, ×1.25 e +fill; coppa −fill e NON coperta
dagli abbonamenti), prezzi PER SETTORE pesati sui posti veri, abbonamenti (fascia +
tetto ≤85% capienza slider; campagna chiusa in resolveSeasonTickets ad advanceSeason:
incasso UNICO d'agosto voce ledger 'abbonamenti', domanda deterministica con memoria
dei rinnovi — soddisfazione = frazione classifica finale ±0.08, aumento dopo annata
storta −0.10 — poi per-gara entrano solo i PAGANTI dei posti liberi), striscia
sold-out (≥98% capienza, da 3 hype +0.04 fill), 4 campagne una-a-stagione a pagamento
(voce 'marketing': portaAmico/curvaPopolare/hospitality con requisiti/spinta
commerciale sul conguaglio). Wiring: Club.marketing additivo (serializzato col mondo,
save vecchi ok), tickUserFinances branch marketing (legacy INTOCCATA → AI/neutralità
byte-identica, test), postUserCupGate fascia coppa, expectedLines override
marketingSeasonGate (sostenibilità onesta), settleUserSeason ×commercialBoost.
UI: MarketingPane.tsx nella pagina Stadio (Seg animati, slider tetto con stima viva,
card campagne, banner derby/cartello prossima in casa, chip sold-out con fiamma),
StadiumBuilder passa la mano quando l'ufficio esiste, dashboard Finanze spacca
Botteghino (paganti)/Abbonamenti e la card giornata-stadio mostra la campagna.
marketing.test.ts 8 test. Suite 318/318, biome, tsc core+UI, vite build (calibrazione
non toccata: solo finanze del club utente).
**MARKETING v2 — VIA LA POSIZIONE, DENTRO I MERCATI** (correzione utente: l'ufficio
si piazza dove si vuole; l'efficacia dipende da DOVE si fanno le campagne, nazionale
ed estero). officePower ora dal BLASONE (0.7..1.3 da reputazione, niente più
fanDensityAt), messaggio cantiere dedicato. Nuova CAMPAGNA INTERNAZIONALE (una a
stagione, ABROAD_COST 1M, ClubMarketing.abroadNation/abroadPaidYear additivi):
agganciata a settleForeignFans (MODULE_SPONSORS §7) — con giocatori del posto
crescita tifosi ×ABROAD_MULT 1.6 (cumulabile con tour/sponsor/fan club), senza
nessuno SEMINA il mercato (ABROAD_SEED 8k × fama, riga di racconto); apre anche
mercati vergini (markets.add), azzerata in agosto insieme alla nazionale in
resolveSeasonTickets. Shell: chooseAbroadCampaign + vista abroad in marketingView
(mercati NATION_COORDS fuori patria con tifosi/locals). UI: card "Campagna
internazionale" a tutta larghezza (chip-mercato con tifosi e tuoi in rosa), testata
"campagne nazionali al X%", card nazionale rinominata. marketing.test.ts 10 test
(posizione ininfluente, semina+azzeramento). Suite 320/320, biome, tsc core+UI,
vite build.
**MARKETING v3 — L'UFFICIO È UN LUOGO, I SERVIZI SI COMPRANO** (richiesta utente:
gestione marketing E biglietti fuori dallo Stadio, dentro l'ufficio; ufficio già
costruito, feature a pagamento). Nuovo edificio fisso nell'hub cittadino: marker
'megafono' verde in CityHub (Structure 'marketing', identity.marketing GeoCity,
hubDetails con abbonati), Screen 'marketing' dedicato con MarketingPane; il pannello
Biglietteria dello StadiumBuilder è ora solo un rimando (changeTicketPrice via
dalla UI). Via la città-struttura 'ufficioMarketing' dal catalogo (id resta in
CommercialId per i save), via marketingOffice(): il gate del modello è la sola
esistenza di club.marketing (creato lazy alla prima visita — AI/save mai entrati
= legacy byte-identico). Feature una tantum (MKT_FEATURES, ClubMarketing.features,
hasFeature, buyFeature con voce ledger 'marketing'): biglietteria INCLUSA,
'abbonamenti' Ufficio abbonamenti 500k, 'campagne' Reparto creativo 750k, 'estero'
Desk internazionale 1.5M; activeCampaign/abroadCampaignNation/resolveSeasonTickets
gated sulla feature (le campagne si spengono comunque a fine stagione, la domanda
si calcola PRIMA dello spegnimento). UI: card-Unlock col lucchetto e bottone
'Attiva il servizio' dentro ogni sezione bloccata. Test aggiornati (feature
gating). Suite 320/320, biome, tsc core+UI, vite build.
**MARKETING v4 — REALISMO** (i 6 punti proposti, tutti approvati; p.2 modificato
dall'utente: prezzo LIBERO in € con default per lega). (1) CLASSIFICA VIVA:
livePosition dai fixtures giocati + recentForm (ultime 3, MOMENTUM_FILL 0.05) nel
tick per-giornata e nelle stime UI — prima giornata = attese, poi comanda il campo.
(2) PREZZO BASE €: TicketPlan.basePrice [5..150] con default MKT.BASE_PRICE per
nazione+divisione (ENG 48/26 > ITA 35/18), elasticità priceFillDelta 0.45 clamp
[−0.35,+0.12]; abbonamento = base×19×0.72×fascia; slider in UI con "torna al
default di lega". (3) ZOCCOLO DURO: rinnovi ancorati ai vecchi abbonati (floor
0.55+0.3·sat, crescita ≤×1.25), shock promozione (cap ×2, +0.12) / retrocessione
(floor ×0.6, −0.10) da advanceSeason (confronto tier). (4) COLPO DI MERCATO:
starSignings (startYear ≥ anno−1, overall ≥80, +0.05 cad. max 2) sulla domanda
d'agosto. (5) ELASTICITÀ PER SETTORE: SECTOR_ELASTICITY (curve 1.6, principale
0.4). (6) CARTELLO VIVO: matchClassOf con ctx {myPos,oppPos,roundFrac} — prime 3
contro prime 3 dal giro di boa = cartello anche tra provinciali. Firme motore con
world (marketingMatchGate/seasonTicketPrice/subscriberDemand/resolveSeasonTickets/
marketingSeasonGate); header pane con chip classifica/forma. marketing.test.ts 14
test. Suite 324/324, biome, tsc core+UI, vite build.
**PUBBLICITÀ A-D** (proposta accettata; E rimandato: l'utente ha un'idea sua).
Dettagli in MODULE_STADIUM §3.4. (A) BORDOCAMPO: feature 'pubblicita' Regia
pubblicitaria 600k; 4-6 slot, boardOffers deterministiche (hash club+anno, brand
pool ±2 taglie, mai già sponsor), valore = spettatori-tipo × 6€ × taglia; 1-2 anni,
prima annualità alla firma, resto in settleMarketingYear ad advanceSeason; voce
ledger NUOVA 'pubblicita'. (B) NAMING RIGHTS (lo slot sponsor 'stadio' resta —
qui si vende il NOME): 2 pretendenti/anno grande/multinazionale, capienza×22€×
(0.5+rep/100) ×5 anni, anticipo 0.5 annualità, nome "{Brand} Arena" nel titolo
della pagina Stadio (stadiumView.namingName), soddisfazione −0.15 (rinnovi!),
gazzetta con striscione della curva. (C) PROMO DELLA GARA: one-shot sulla prossima
in casa, chips nel banner (famiglie +0.15/×0.6, omaggio +0.10/×0.8, scuole
+0.20/×0.5 e sat +0.03), consumata nel tick. (D) TESTIMONIAL (feature 'campagne'):
fee max(100k, 5% lordo annuo), officePower(world,club) ×(1+boost overall max 0.25),
cessione = campagna orfana; azzerato ogni estate. UI: card Bordocampo/Naming,
picker promo, testimonial nel Reparto creativo. marketing.test.ts 18 test.
Suite 328/328, biome, tsc core+UI, vite build.
**E — ATELIER DELLE DIVISE** (l'idea dell'utente, piano confermato). Dettagli in
MODULE_STADIUM §3.4/E. Feature 'divise' 800k. KitAtelier.tsx: maglia SVG (KitShirt,
7 pattern + 4 colori + sponsor sul petto), editor con color picker e chip, TRAMA
DA FILE LOCALE (FileReader→canvas 96px→JPEG 0.72 dataURL nel save), 3 bozzetti
dello sponsor tecnico (hash brand+anno, caricabili nell'editor), stile
storico/creativo/moderno con fedeltà ai colori sociali mostrata viva (kitFidelity,
distanza hex vs clubIdentity). Lancio UNO a stagione (launchKitDeal in
marketing.ts): kitVerdict deterministico [5..95] (fedeltà ×20/×30 storico, storico
+10 dopo annata felice, creativo hash −12..+28, moderno +5 ed esteri ×2 sui
compratori, campagna attiva ×power, rievocazione oro +18 / anonima −5), incasso
'merch' = compratori × 12€ × (0.4+v/100), soddisfazione ±0.02/−0.03, gazzetta.
Archivio max 20 con RIEVOCAZIONE; nuovo ALBO D'ORO SessionExtras.annals (additivo
codec+session, scritto ad advanceSeason con coppa letta PRIMA della rigenerazione
tabelloni) → annataOf (DOPPIETTA/campioni/coppa/promozione = oro). marketing.test.ts
20 test. Suite 330/330, biome, tsc core+UI, vite build.
**MAGLIA "DA SARTO"** (feedback utente: 'sembra fatta con paint'). KitShirt riscritta:
silhouette curva (torso con spalle spioventi, vita segnata, orlo curvo; maniche
raglan con polsino nel colore colletto), volume da 4 layer in gradiente (luce
dall'alto, ombre sui fianchi, sheen diagonale, micro-grana del tessuto), cuciture
giromanica + orlo tratteggiato, colletto girocollo con bordino e ombra dello
scollo, sponsor sul petto con ombra portata (Georgia), ombra a terra; pattern
ridisegnati sulla sagoma nuova (sash bordato, V curva, scacchi 4×6). Anteprima in
vetrina con bagliore radiale del colore sociale. Solo UI. Suite 330/330, gates ok.
**MAGLIA 3D** (feedback utente: 'usa librerie'). Kit3D in KitAtelier.tsx con
three.js (già in progetto per lo stadio): sagome condivise 2D/3D (K3D cmds →
Path2D per la texture, THREE.Shape per la mesh), torso+maniche ExtrudeGeometry
con bevel, BOMBATURA del petto (coseno sul mezzo-busto) e UV planari condivise
sulla stessa tela; texture dipinta su canvas 700×750 (pattern, polsini, colletto,
trama utente async con needsUpdate); luci da studio (chiave calda, fill fredda,
rim nel colore sociale), sponsor davanti e NUMERO 10 dietro come piani separati
(niente testo specchiato), OrbitControls senza zoom con auto-rotazione che si
ferma al drag e riparte dopo 2.5s. Le miniature (bozzetti/archivio/chip) restano
KitShirt SVG (niente contesti WebGL a decine). Solo UI. Suite 330/330, gates ok.
**MAGLIA 3D v2 — CAPO INDOSSATO** (feedback utente: 'è piatta, falla realistica').
Kit3D riscritto: TORSO PARAMETRICO (48 anelli ellittici da orlo a collo con profilo
a keyframe — vita, petto, spalle, scollo — e PIEGHE del tessuto nella geometria),
maniche cilindriche coniche col polsino a toro allineato via quaternione, colletto
a toro schiacciato; texture SROTOLATA 1024×512 (davanti u 0..0.5 centro 0.25,
dietro 0.75: sponsor sul petto, NUMERO 10 sulla schiena, cuciture tratteggiate ai
fianchi, AO sotto il collo e all'orlo, pieghe verticali baked; pattern che girano
il busto: 8 pali continui, sash su entrambe le facce, mezzo che rispetta i fianchi);
grana del filato in bumpMap procedurale (costine+rumore LCG deterministico);
materiale MeshPhysicalMaterial CLOTH (sheen 0.7), RoomEnvironment+PMREM come
ambiente, ACESFilmicToneMapping, ombra di contatto radiale sotto il capo. Solo UI.
Suite 330/330, gates ok.
**MAGLIA 2D "DA ALBUM"** (decisione utente: niente 3D, 'come fantacalcio.it').
Kit3D e three.js RIMOSSI dall'Atelier; KitShirt riscritta in stile figurina:
sagoma frontale classica UNICA (spalle, maniche corte a 45° con polsini nel
colore colletto, corpo con orlo stondato), colori piatti netti, collo tondo col
bordino, cuciture leggere, velo di lucido verticale da stampa, contorno scuro
netto; pattern sul solo corpo (palato a 3 pali larghi, sash parallelogramma,
scacchi 5×7, V al petto), sponsor in Verdana bold con mezzo contorno; trama
utente come tile sul corpo. Editor e miniature usano lo stesso componente.
Solo UI. Suite 330/330, gates ok.
**+7 FANTASIE** (richiesta utente): KitPattern 7→14 — palatoSottile (6 pali alla
Juve), fasciaUnica (banda al petto bordata nel colore colletto), bandaSottile
(diagonale alla River), quarti, croce, rombi (arlecchino sfalsato), sfumato
(gradiente primary→secondary). Tipi additivi, render in KitShirt, pool bozzetti
sponsor aggiornato. Suite 330/330, gates ok.
**+5 STILI DA MAGLIE VERE** (richiesta utente, citata Lazio '98-99/'99-00 — il
fascione Centenario era già 'fasciaUnica'): spallato (carré Lazio-Umbro '98 con
orlo curvo), palaCentrale (Ajax/PSG con filetto nel colore colletto), gessato
(8 righe finissime alla Inter '98), cerchiato (10 cerchi sottili alla QPR),
diagonaleDoppia. KitPattern 14→19, pool sponsor aggiornato. Suite 330/330, gates ok.
Etichette senza 'pala' (richiesta utente): Strisce larghe/sottili, Striscia
centrale (id interni invariati, save salvi). FIX doppiaDiagonale: stessa pendenza,
bande davvero parallele. **+5 STILI DA DIVISE VERE**: metaOrizzontale, geometrico90
(3 nastri obliqui sul petto alla Germania '90, quello centrale nel colore
colletto), saetta (zig-zag alla Arsenal '91), onda (banda sinuosa anni '90),
doppiaV (due V impilate alla Admiral). KitPattern 19→24. Suite 330/330, gates ok.
**FORME LIBERE SULLA MAGLIA** (proposta confermata): KitDecal {shape,x,y,scale,
rot,color} additivo in KitDesign.decals (max 8 in UI, 4 numeri + colore l'una —
salvataggi leggeri); 9 forme (stella/cerchio/rombo/triangolo/cuore/fulmine/croce/
mezzaluna/strisciaCorta) come path SVG centrati. UI: palette sotto l'editor,
click = forma al centro, DRAG sulla maglia grande (pointer→viewBox, clamp sul
corpo, snap 0.5), selezione con anello tratteggiato, controlli colore/±scala/
ruota 30°/elimina; deselezione al caricamento di bozzetti/rievocazioni. Le forme
rendono anche nelle miniature (stesso componente) e viaggiano in archivio/
rievocazioni. kitVerdict: i decal entrano nell'hash del CREATIVO (deterministico).
Suite 330/330, gates ok.
**SETTORE GIOVANILE G1** (F4b, il grande rimandato — piano discusso e confermato).
Spec NUOVA docs/MODULE_GIOVANILE.md. Engine engine/academy.ts (puro, zero draw
sim: createRng da hash club|anno): ACADEMY.LEVELS 1-4 (3M/6M/12M/25M + retta
0.8-4M/anno, classe 3-6, repBonus fino a +20, crescita ×1.5), AcademyState in
SessionExtras.academy (prospetti = Player COMPLETI fuori da world.players →
archetipi/ruoli/corsa/radar gratis, AI e lega byte-identiche); academyIntake
(15-17enni, trainedClubId=club per le liste SPEC §14.2), scoutJudgment PARLATO
(potential nascosto + rumore stabile che si restringe ±9→±2: predestinato/da
seguire/buon prospetto/grezzo × prima impressione/osservato/conosciuto),
growProspects (quota del gap al potenziale × livello), pruneProspects (uscita a
20 anni), promoteProspect (contratto makeContract, world+rosa, cap rispettato),
settleAcademyYear ad advanceSeason (voce ledger NUOVA 'giovanile' + report in
gazzetta: classe/cresciuti/partiti). Shell: academyView/investInAcademy (fonda
con prima classe immediata, poi upgrade)/promoteYouth (rilancia bestAssignment);
hub: edificio ATTIVO (triangolo lime + anteprima), Screen 'giovanile' con
AcademyPane (lista Primavera con chip-giudizio, scheda con Radar, Promuovi).
academy.test.ts 5 test. Suite 335/335, biome, tsc core+UI, vite build.
**GIOVANILE G2+G3** (dettagli MODULE_GIOVANILE §3b/3c). G2: simulatePrimavera
(minuti per gerarchia 2300/1300/450 ±15% hash, piazzamento 1..16 dalla qualità
dei titolari, capocannoniere; AcademyProspect.minutes → crescita ×0.75-1.25),
sendOnLoan (17+, destinazione deterministica in B di casa, crescita ×1.35 ma 20%
RIDIMENSIONATO ×0.5, rientro al conguaglio con esito), youthOffers (max 2/anno per
17+ predestinato/da seguire, fee (est−55)×400k ×1.5 pred min 1.5M, offerente dalla
lega) + sellProspectDeal (plusvalenza PURA; guscio: soddisfazione −0.08/−0.04).
G3: intake dall'IMPERO (mercati ≥20k tifosi → 30% per posto-classe, nazionalità
dal mercato) e BANDIERE (SessionExtras.academyGrads: promosso da 3 anni ancora in
rosa → striscione in gazzetta + soddisfazione +0.03 + chip dorato). UI AcademyPane:
chip torneo/capocannoniere in testata, card 'I gioielli fanno gola' con Vendi,
minuti e badge prestito sulle righe, bottone Prestito formativo nella scheda,
bandiere dorate. settleAcademyYear v2 (ordine: torneo→crescita→rientri→uscite→
classe). academy.test.ts 9 test. FIX FLAKE: il test calibrazione 'PL vs Serie A'
(30 stagioni Monte Carlo NEL corpo) sforava i 30s di default su macchina carica
(2 suite di fila) → timeout esplicito 600s da long-running; verificato 6/6.
Suite 339/339, biome, tsc core+UI, vite build.
**LA DIRETTA** (richiesta utente: guardare le partite CON sostituzioni e cambi
tattici che contano). Dettagli in MODULE_UI §9. Motore: xg.ts += drawXgCharacter
(tempo/forma al fischio, riusati 90') e simulateWindowXg (finestra [a,b): λ×share
— Poisson ADDITIVO ⇒ stessa distribuzione della gara intera comunque affettata;
game-state sul punteggio corrente; niente clamp minimo per finestra);
match-events += assignGoalsInWindow + export OnPitch/MATCH_END. season.ts:
playRound RIFATTORIZZATO in beginRound/collectPlayed/finishRound (byte-identico,
verificato coi test deterministici) + playRoundLive → LiveMatchSession: prepara
la gara utente (specchio di playMatch senza punteggio), gioca le altre in ordine
calendario, finestre spezzate sugli eventi strutturali (rossi/infortuni/cambi AI
dallo script; i cambi scriptati dell'utente SOPPRESSI — decide lui, infortuni
auto-coperti dalla panca o si resta in 10 col man-down), ratings/stili RICALCOLATI
per finestra dagli XI+piano correnti (i cambi contano!), sub() max 5 con timeline
OnPitch nostra, finish() = finalizzazione completa (squalifiche/infortuni/stats
G1/Elo/morale) + gare restanti + finishRound. Quick-result INTOCCATO. Guscio:
playRound → afterRound(s,res) condivisa; startLiveMatch/liveView (colori identity,
righe XI con badge, feed telecronaca da eventi+occasioni sintetizzate hash,
momentum dalle ultime finestre xG)/livePlayTo/liveSub/liveFinish; GameSession.live
runtime-only (non nei save). UI LiveMatch.tsx: scoreboard, barra momentum bicolore
con telecronaca dentro, XI sx/dx con badge, campo con pedine per ruolo, ritmo
×1/×2/×4+pausa+Al 90', pannello cambi (click uscente→panca), feed, overlay finale;
mappa: 'Vai allo stadio' + 'Rapido'. live-match.test.ts 4 test. Suite 343/343,
biome, tsc core+UI, vite build (bande calibrazione intatte: quick invariato,
finestre = stessa distribuzione).
FIX DIRETTA (prova utente: 'al primo cambio la panchina è sparita'): la panchina
esisteva SOLO nel pannello-modale del cambio (chiuso il cambio, spariva; dati
sempre sani, verificato con repro engine+shell). Ora vive SEMPRE sotto la colonna
della tua squadra: clicchi chi esce (ring ambra, ri-click annulla) → la panchina
si accende 'Chi entra?' → click e dentro; modale rimosso. In più: panchina VERA
da matchday (9, i migliori — prima tutta la rosa non schierata, 14+).
FIX PEDINE DIRETTA (screenshot utente: sovrapposte e fuori modulo): via il
piazzamento per ruolo-fine con offset; ora ogni squadra si dispone PER LINEE dal
modulo VERO (engine: LiveMatchSession.onPitchEntries con slot GK/DF/MF/FW;
equidistanti sulla linea → un 4-3-3 si VEDE 4-3-3, zero sovrapposizioni), e la
squadra dell'UTENTE usa le posizioni della LAVAGNA tattica (fase difensiva,
board 360×520 rimappata sulla metà campo; i subentrati senza punto cadono sulla
linea). Etichette più piccole/truncate. Test diretta 4/4, gates ok. FIX metà
campo: la linea FW stava oltre la mezzeria (y62<70) e le squadre si intrecciavano
→ linee 76/94/112/130, ognuno nella SUA metà.
**CAMBI ALL'INTERRUZIONE** (richiesta utente): la sostituzione si ANNUNCIA al
quarto uomo e entra alla prossima interruzione — fallo/rimessa simulata 1-3′ via
hash(match|minuto|out), o PRIMA se arriva un evento vero (scripted/infortunio);
sub() = annuncio (pendingSubs con executeAt, slot e panchinaro RISERVATI subito:
subsLeft/bench/coverInjury li contano), executePendingSubs in applyStructural
(dopo gli eventi: un rosso all'uscente fa saltare il cambio senza bruciare lo
slot), nextStructuralAfter spezza le finestre anche sugli executeAt, cancelSub
finché non è entrato. UI: chip ambra 'X ▸ per Y — alla prossima interruzione' con
annulla sotto la panchina, Help aggiornato. live-match.test.ts 5 test (annuncio→
esecuzione al minuto giusto, annullo con slot restituito).
**INTERVALLO + RECUPERO + PAGELLE VIVE** (richiesta utente: 'le statistiche e i
voti dei giocatori sono importanti… di TUTTI i giocatori'): FULL_TIME = 91-95
deciso al kickoff (hash match|recupero), quote-finestra normalizzate su FULL_TIME
→ λ totale IDENTICO al quick (stessa distribuzione); gol nel recupero attribuiti
al 90' sulle timeline e rimappati 90+X sul cronometro; il 45' è interruzione
STRUTTURALE (finestre spezzate lì, auto-pausa UI 'INTERVALLO', cambio annunciato
al 45' entra SUBITO negli spogliatoi, 'Duplice fischio' nel racconto).
matchRatings(): l'attribuzione G1 vera (accumulateMatchStats) su mappa
usa-e-getta coi parziali → LiveRating {pagella, minuti, gol, assist, tiri,
parate…} per TUTTI i 22+, deterministico, zero draw. UI: chip-voto colorato su
ogni riga dal 10', overlay finale PAGELLE due colonne col MIGLIORE IN CAMPO
(banner ambra), orologio 90+X. live-match.test.ts 7 test (recupero nei limiti,
pagelle stabili/nei limiti/somma-gol, cambio immediato al 45').
**G4 — IL MONDO CHE GIOCA** (richiesta utente: 'statistiche di tutti i giocatori
del mondo di gioco'): le altre divisioni non si simulano più in blocco a giugno —
GameSession.others[] le fa giocare giornata per giornata in afterRound (stessi
seed storici di closeSeason, ordine fisso → deterministico), closeSeason le LEGGE
(opts.preSeasons) invece di risimularle, il club utente è protetto dal loro
mercato AI (RunnerOptions.protectedClubId — findTarget scavalca le leghe per
design). worldPlayerStats() fonde gli store G1 di tutte le leghe (memo per
giornata, trasferito di gennaio = somma: mergeSeasonStats); percentili ora vs
pari-ruolo DEL campionato del giocatore, forma di mercato su scala mondo, riga
pubblica playerSeasonLine nel tavolo. STORICO: a ogni chiusura CareerSeasonLine
per OGNI giocatore (careerStats nel save, max 15 righe, ritirati fuori) —
tabella CARRIERA nella scheda giocatore, ultime 3 righe al tavolo. Save: altre
divisioni come la tua (stagione+snapshot in otherLeagues: si RIPRENDE, niente
replay/doppi trasferimenti); save vecchi → create al load col recupero giornate.
NOTA: stesso seed ≠ stessa carriera di prima (il mercato altrui muove il mondo
durante l'anno); calibrazione e determinismo intatti. world-stats.test.ts 4 test
(copertura tutti i club, determinismo interleave, preSeasons, merge). CLI
intatto. Infrastruttura più robusta (caricare TUTTE le rose altrove) rimandata
su scelta utente.
**CLASSIFICHE VIVE DEL MONDO** (follow-up G4, ok utente): il pannello dal chip
Posizione ha una scheda per divisione (★ la tua) — tabella viva, capocannonieri
top-5 (gol+assist) e migliori pagelle top-3 (≥3 pres) per OGNI campionato, via
worldTables() sugli store G1 dei runner interlacciati. tableRows resta (non più
usato da App).
FIX DOCK MAPPA (richiesta utente): il menu in basso della mappa era una pillola
centrata assoluta senza wrap né larghezza massima — su finestre strette sbordava
dai due lati (translate-x taglia entrambi) e risultato/nota facevano saltare la
larghezza. Ora è un dock: max-w-full dentro inset-x-0 con px, flex-wrap (va a
capo invece di sparire), bottom-9 sopra il ticker, nome-partita e ultimo
risultato troncati con title.
PANNELLO LEGHE INGRANDITO (richiesta utente): modale max-w-5xl a due colonne —
classifica con intestazioni (#/squadra/G/DR/PT) a sinistra, a destra tre card
leggibili: capocannonieri TOP 10 (gol grandi, pres+assist sotto), RE DEGLI
ASSIST top 5 (nuovo), migliori pagelle top 5 (media colorata, ≥3 pres). Righe a
due piani (nome; club · ruolo), 1º in ambra, giocatori del TUO club in verde.
worldTables: people con role/myClub, scorers 10, assistmen 5, ratings 5.
FIX SEDE (richiesta utente): il riquadro 'Ingaggi / settimana' (in k) della
sede del club ora è 'Monte ingaggi / anno' in milioni (weeklyBill×52/1e6, 1 dec)
— coerente con la Finanze e col tetto annuo dell'offseason.
REVISIONE (richiesta utente: 6 revisori subagent in parallelo sul codice intero,
~120 rilievi; io verifico e correggo a ondate) — ONDATA A, componenti UI:
CityHub ristrutturato (mappa creata UNA volta per città, marker in layerGroup
ridisegnato su firma-dati, handler da ref: prima OGNI setState di App
distruggeva la mappa, zoom perso e click-navigazione annullata); Stadium3D e
Structure3D con firma-dati come dipendenza + forceContextLoss e dispose di
texture/shadow-map (prima accumulavano contesti WebGL fino al limite ~16) +
fallback testuale senza WebGL; LiveMatch: RowList da componente-nel-render a
funzione (niente smontaggi a ogni tick sui bottoni dei cambi), key del feed
dall'indice originale, uscita di sicurezza se liveView è null (onAbort);
KitAtelier: colorInput come funzione (il picker si chiudeva a ogni colore),
upload trama validato (tipo/5MB/onerror) con crop centrale e origine azzerata;
FormationPitch: soglia anti-click (il click selezionava E spostava la pedina),
setPointerCapture, pointer-leave ANNULLA; CommercialMap: import basemap statico
(race su unmount), il click di piazzamento non apre più la nazione sotto;
App: reset dello stato locale al cambio sessione (niente residui tra save),
catch su chiusura stagione (niente autosave su mondo a metà), guard pannello
leghe su mondo vuoto, refresh dopo assunzione preparatore, barra sostenibilità
senza NaN; MatchPlan: LINE_Y con fallback; parseMoney condiviso (ui/num.ts):
'2,5' prima era NaN (bottone attivo!) o troncato a 2 nelle offerte.
REVISIONE — ONDATA B, stato e contabilità (engine/market/finances/guscio):
ID CONTRATTO ancorati al giocatore (ct-tr-anno-playerId + suffisso): il contatore
per prefisso collideva — rivendere un comprato dello stesso anno SOVRASCRIVEVA
il contratto di un altro giocatore (test di regressione in transfers.test.ts);
stesso fix in signing.ts. RATE: perYear col floor (col round la prima quota
diventava NEGATIVA su importi piccoli → cassa fantasma) e il ledger dell'anno
della firma registra SOLO la prima quota (prima fee piena + rate ri-registrate =
costi sovrastimati, cassa divergente dal ledger). FIDO: projectedRevenues esclude
transfer_out/plusvalenza (vendere una stella gonfiava il fido l'anno dopo, poi
crollo). loseToRival rivalida appartenenza e cassa/budget del rivale (giocatore
in due rose + fee fantasma); aiOffersForUser capped al budget del corteggiatore;
sellToAI rivalida budget e tetto rosa; SQUAD_CAP unico in market/ai (6 copie di
'27'). NB: il clamp della contropartita proposto dal revisore era FALSO POSITIVO
(il conguaglio a favore del compratore è voluto, il test lo specifica). ENGINE:
playRound su runner finito lancia (prima girava mercato/finanze a vuoto su round
undefined), partite GIÀ GIOCATE mai rigiocate (live-session abbandonata = Elo/
infortuni/statistiche doppi), finish() della diretta IDEMPOTENTE (memoizza il
RoundResult), closeSeason-fallback protegge il club utente dal mercato altrui,
resolveAssignment pretende l'appartenenza alla rosa (il venduto giocava per due
club con la formazione sticky). GUSCIO: sanitizeLineupAndPlan dopo ogni cessione
e a chiusura (battitore/rigorista/capitano/marcature su ceduti), pruneSession a
chiusura (shortlist/osservazioni/note-rinnovo/promesse/lavagna/agende senza
ritirati e liste senza crescita infinita nel save), counterOffer controlla
l'esito di sellToAI (+refreshTreasury), viaggio RIMBORSATO se il tavolo non si
apre, hot-list solo giocatori ancora tuoi. CLI manage: solo Invio/'gioca' gioca
la giornata (prima un refuso la giocava irreversibilmente).
REVISIONE — ONDATA C, motore (risultati CAMBIANO, ricalibrato): CALENDARIO —
l'orientamento fisso delle coppie non-pivot produceva serie di 9-19 gare
consecutive in casa/trasferta (misurato); ora campo assegnato con GREEDY
anti-serie sull'andata + ritorno a specchio INVERTITO (il cucito flippa il campo
per tutti) → serie massima 2, bilancio esatto, invarianti testati (scheduler
.test +2). Calibrate 20k: campione 83.7 (78-90), retrocessa 23.9 (22-32) — bande
ok. DIRETTA — gli swing di prestazione si estraggono UNA volta al fischio
d'inizio con gli stessi identici draw del quick (11 gaussiane/lato in ordine
entries: perfRng esce dalla gara nello stato ESATTO del quick) e le finestre li
riusano (matchStrength accetta fixedSwing); subentrati via Box-Muller su hash
(zero draw). Prima: 22 gaussiane A FINESTRA → la stessa gara cambiava secondo la
velocità di riproduzione, la varianza per giocatore si mediava (~1/√n), e perfRng
contaminava il resto della stagione in modo dipendente dalle pause. NB: il
flusso-PUNTEGGIO a finestre resta per design (additività di Poisson: stessa
distribuzione, realizzazione diversa per slicing). Test 'annullo cambio' reso
robusto al seed (slot già consumato da infortunio auto-coperto).
REVISIONE — ONDATA D, fondamenta: validateSave nel codec (integrità referenziale
rose/leghe/contratti + attributi coerenti col ruolo: un GK senza reflexes
crashava la sim al primo match; messaggi italiani 'Salvataggio corrotto: …',
chiamata in decodeSave, test). GENERAZIONE: squadSize funziona (composizione
scalata col metodo dei resti, min 2 GK, 25 = identica → mondi default invariati;
prima: TypeError sotto 25, ignorata sopra); free-agents mai id già materializzati
(ricostruire il pool nello stesso anno sovrascriveva un firmato); roster-pack:
connazionali non-trainedHere → vivaio di un ALTRO club della nazione via hash
(prima 'formati all'estero' → liste a rischio illegalità); centeredPersonality
UNICA (la copia in generate-world era identica draw-per-draw: dedupe a stream
invariato, test generation verdi). CLI: intArg validato su tutte le opzioni
numeriche ('--matches abc' dava NaN e Math.min()=Infinity in silenzio),
choices() per engine/league/role/archetipo, parseAsync.catch con messaggio
pulito; agent 'firma' valida pct/anni (NaN nei mandati); world-summary check
overall VERO (prima confrontava playerOverall con sé stesso). RNG: createRng
lancia su seed non finito (prima NaN→0 zitto). REPOSITORY SQLite: dichiarato
SOLO DIAGNOSTICA CLI nel docstring (diverge dal codec JSON), delete match_events
PRIMA di matches (FK senza CASCADE: risalvare falliva), loadLatestSeason accetta
leagueId (con più divisioni nello stesso anno ne tornava una arbitraria) e
carica solo gli eventi della stagione. MERCATO: anno ESPLICITO (season.year/
s.year) threaded in aiMarketRound/aiOffersForUser/sellToAI/solicitOffers/
returnOffer — l'euristica seasonYear sbagliava a inizio stagione (valori e
residui di un anno); fallback compat mantenuto. GUSCIO: via Math.random()*0 da
hirePreparatore (wiggle da hash), seed coppe allineato (seed+anno anche al primo
anno).
SPEZZATURA game.ts (revisione, ok utente): 5.647 righe → game.ts core (~1.180:
GameSession, advanceSeason/afterRound/playRound, mondo-che-gioca, dashboard) +
17 moduli in ui/src/game/ (shared, live, tactics, stats, market, negotiation,
renewals, hq, marketing, academy, kits, agenda, finance, events, cups,
commercial, sponsors). game.ts resta il BARREL (export * dai moduli): nessun
import della UI è cambiato. Puro spostamento, zero cambi di comportamento;
helper trasversali in game/shared.ts (gazzetta, refreshTreasury, currentDay,
allTables, formFor, hashStr, applyPlanToRunner, LEDGER_LABELS). I cicli
import tra core e moduli sono solo su funzioni dichiarate (hoisting ESM: ok).
3.371 import inutilizzati potati via script. NOTA OPERATIVA: gli script di
refactoring vanno SEMPRE su file .cjs via Write — gli heredoc di questa shell
collassano i doppi backslash (un  nei regex diventa backspace: la prima
potatura ha svuotato TUTTI gli header, ricostruito da zero); e git checkout
riporta CRLF (normalizzare a LF prima di matchare snippet).
SPEZZATURA App.tsx (revisione): 2.323 → 1.188 righe. Estratti: modals/
LeagueTableModal (classifiche vive G4), modals/CupModal, modals/PlayerCard
(scheda giocatore completa), screens/FinanceTab (il pannello Finanze da 520
righe), screens/StadiumScreen (3D+manto+irrigazione+builder), bits.tsx (Chip,
BackBar e il nuovo hook useEscape: PRIMA il tasto Esc non chiudeva mai nessuna
modale — il keydown stava su un div non focalizzabile; ora listener a livello
finestra nelle tre modali estratte). Pura rilocazione con prop esplicite
(StadiumScreen: onStartPlacing al posto degli stati interni di App). Solo ui/:
suite di src non toccata, gates tsc+build verdi.
RIFINITURA PERF (revisione, coda della spezzatura): searchPlayers filtra e
ordina i candidati "leggeri" e costruisce le righe di mercato (prezzo/stato/
forma) SOLO fino al limite — prima ~2000 righe complete a ogni tasto digitato;
liveView calcola le pagelle UNA volta per vista (prima 3 chiamate a
matchRatings); il tick della diretta legge minuto/durata dalla sessione senza
ricostruire l'intera vista una seconda volta per tick. Rimandati con criterio:
unificazione M/K (semantiche di arrotondamento diverse per file: cosmetica
rischiosa), slider marketing commit-on-release, memo delle viste-mondo.
SCHEDA GIOCATORE v2 — GIUDIZI, NON NUMERI (richiesta utente, da due sue slide:
scheda + scala dei livelli; "oltre alle statistiche, la valutazione dello staff
e quella complessiva espressa in giudizi, non con i numeri degli overall").
Docs prima del codice: GAME_DESIGN §7 (nuova sottosezione "La percezione in
UI"), SPEC §11.8 (etichetta fallibile via hash; DECISO CON L'UTENTE il radar
del carattere: forma qualitativa senza numeri, solo propri giocatori con
clubSeasons ≥ 1), MODULE_UI §11 (specifica completa). Nuovo ui/src/game/
scheda.ts (vista SchedaView) + scala in band.ts (ladderOf/gradinoOf: 9 gradini
coi NOMI VERI delle leghe della nazione utente, soglie 90/83/77/71/64/58/53/46
tarate sulla distribuzione reale: XI mediano T1≈68, big≈84-89, XI T2≈56; anche
il potenziale è un gradino, "Potrebbe valere: …"). CONOSCENZA a 5 livelli da
s.observations (piena/buona≥10/parziale≥5/scarsa≥1/sconosciuta) → sigma
9/6/4/2/0 che guida TUTTO: forbice di gradino, bande sugli attributi (6 chiave
per ruolo, giudizi-voto Eccellente≥85…Limitato, 1-2 "Da verificare" sotto
conoscenza parziale), etichetta carattere possibilmente SBAGLIATA (pRight =
0.35+0.08·oss, cap 0.9, come scouting/report.ts), valore a forbice
(±8%…±55%), ingaggio esatto solo per i propri. Rumore SOLO deterministico via
hash (zero draw di sim). Voci dello staff da template ancorati a fatti veri
(vice/preparatore/capo scouting per i propri — cartella clinica se proneness
≥0.6 —, osservatore per gli altri, affidabilità dalla conoscenza). Interesse
di mercato CONTATO davvero (club con XI migliorabile nel ruolo e reputazione
±20 → "N club di {lega}"); riga del procuratore da ambizione/lealtà o
auto-rappresentato. NUMERI DI MAGLIA derivati, mai memorizzati (shirtOf: pool
per ruolo, anziani prima, fallback primo libero — unicità verificata). La
scheda ora si apre per QUALSIASI giocatore del mondo (prima solo i propri;
morale solo per i propri); stats.ts: estratto seasonStatsView riusato da
playerDetail (invariato). PlayerCard.tsx riscritta sul layout della slide
(max-w-4xl: testata numero+gradino+conoscenza+legenda <details>, griglia a
pannelli: profilo/carattere/staff/mercato/stagione/carriera/movimenti/campo).
Probe deterministico su seed 42 verificato (own: nessuna forbice; sconosciuto:
bande larghe, 2 da-verificare, valore 6-21M vs 10-12M del noto; due chiamate
identiche → stessa vista). Moduli: ui/src/band.ts, ui/src/game/scheda.ts
(nuovo), ui/src/game/stats.ts, ui/src/game.ts (barrel), ui/src/modals/
PlayerCard.tsx, docs (GAME_DESIGN, SPEC, MODULE_UI).
CURVE DI CARRIERA + MINUTI + EROSIONE DEL POTENZIALE (richiesta utente, discussa
a fondo: «il potenziale è una finestra, non una promessa»; «non tutti calano dai
28»; lineare 31-33 e declino PER REPARTO suoi). Docs prima: SPEC §11.11-§11.12
(formule e costanti GROWTH), §11.2/§11.3/§11.5 ritoccate, GAME_DESIGN §5,
ARCHITECTURE §3.1. DECISIONE CHIAVE: la curva è DERIVATA, mai memorizzata —
nuovo core/growth.ts, growthOf(p) via hash FNV sull'id (stessa regola di overall
e archetipo): zero campi persistiti, zero draw RNG, i save legacy ottengono le
curve gratis. Cinque curve (precoce 12% declino 27-29 · lineare 55% declino
31-33 · tardivo 15% crescita forte 21-26 · esplosivo 10% surge ×2.5 per 2
stagioni a surgeAge 19-24 SOLO se gioca · evergreen 8% declino 33-35 dolce con
tech-decline 0.2), reparto su declineAge e pendenza fisica (GK +2/×0.75 con
CROLLO hash P=0.15 da declineAge+2 su riflessi/uscite/presa −6..−10; centrali
+1/×0.9; terzini −1/×1.15 — distinti con l'archetipo derivato df-fascia*),
ritiri spostati (evergreen +3, precoce −1). MINUTI: moltiplicatore sui delta
positivi in finestra (<600' ×0.5 · <1500' ×0.85 · ≥1500' ×1.1), EROSIONE
in finestra (gap×0.2×(1−min/1200)×(1.3−0.6·prof)) e chiusura oltre finestra
(gap×0.3/anno), floor overall+2; finestre per curva (precoce 19-21, lineare
20-23, tardivo 22-26, esplosivo 20-24). FLUSSO MINUTI: simulateSeason accetta
statsOut; closeSeason accetta opts.minutesByPlayer dal guscio e somma le leghe
che simula (ATTENZIONE EQUITÀ: senza minuti dal guscio il flusso resta spento
del tutto — una mappa parziale avrebbe eroso ingiustamente la lega utente);
playAllDivisions/runCareer li raccolgono sempre; cablati UI advanceSeason (da
worldPlayerStats), CLI manage (da runner.playerStats) e CLI agente. Generazione:
computePotential curve-aware via età efficace (tardivo −3, precoce +2), stesso
numero di draw: attributi del mondo byte-identici, cambiano solo i potenziali.
RNG: nessun draw aggiunto in progressione (uniform con parametri diversi, crollo
via hash) — i mondi multi-stagione cambiano nei valori, non negli stream.
VERIFICA SALUTE (probe 8 stagioni, seed 42, baseline nel transcript): media
mondo 62.0→61.9, gap 17-19 5.4→7.5 (giovani con più strada), 20-23 media
63.9→62.4 (chi non gioca non si fa), 29-32 media 58.6→61.0 e ≥80 28→48
(il declino 31-33 chiesto), 33+ attivi 90→141 con 10 over-80 (PRIMA ZERO
evergreen). Calibrate rilanciato: campione 83.8 (78-90), retrocessa 24.0
(22-32). Test: progression.test +7 (tardivo vs precoce, evergreen vs lineare,
surge solo se gioca, minuti sui ventenni, erosione+floor, crollo GK trovato per
scansione hash, ritiri per curva); il test del declino differenziale spostato a
36 anni (a 34 il lineare nuovo è nel declino dolce). UI (scheda v2.1,
MODULE_UI §11 esteso): pannello ATLETA (misure non voti: km/h da pace con
forbice, altezza, stacco da forza+altezza+duelli aerei VERI, km/gara, frasi-
confronto sui pari ruolo del campionato), PROIEZIONE a forbice del potenziale
(sigmaP floor 3 ANCHE per i propri: il potenziale non è mai letto), VERDETTO
taccuino per gli U23 (Predestinato/Da big/Futuro titolare/Da seguire/Curiosità
— con conoscenza bassa resta prudente qualunque sia il talento nascosto),
percentile sui coetanei («a 17 anni davanti al 97%»), avviso ambra finestra per
i PROPRI giovani senza minuti, indizio di curva dal capo scouting (esatto per i
tuoi, 70% con conoscenza buona, mai per il lineare). Moduli: src/core/growth.ts
(nuovo), engine/progression.ts, engine/season.ts, engine/career.ts,
generation/generate-world.ts, cli/manage.ts, cli/agent.ts, ui game.ts
(advanceSeason), ui/src/game/scheda.ts, ui/src/modals/PlayerCard.tsx, docs
(SPEC, GAME_DESIGN, ARCHITECTURE, MODULE_UI). Fix di passaggio: scheduler.test
useTemplate (pre-esistente, fuori dal vecchio scope di lint).
EDITOR LIBERO DELLE DIVISE — REACT-KONVA (richiesta utente: "un editor vero e
proprio", dall'analisi librerie: konva per l'editing, SVG per la visualizzazione,
react-colorful/culori proposte e rimandate). Docs prima: MODULE_STADIUM §3.4
E-bis. Dipendenze NUOVE (solo ui/): konva@9 + react-konva@18 — ATTENZIONE:
react-konva@19 richiede React 19, il progetto è su 18 → pinnata la major
allineata. Core additivo (save vecchi intatti): KitDecalShape += 'testo'|'logo',
KitFont (block/corsivo/serif, stack web-safe), KitDecal += text?/font?/image?
(dataURL PNG ≤128px con alpha). Nuovo ui/src/kitShapes.ts (DECAL_D/DECAL_LABEL/
GEOM_SHAPES/FONT_*/limiti MAX_DECALS 8, MAX_LOGOS 3, MAX_TEXT_LEN 14) condiviso
senza cicli tra KitShirt (SVG) e il nuovo ui/src/KitEditor.tsx: Stage react-konva
SOVRAPPOSTO alla maglia SVG nel tavolo da lavoro (stesse unità del viewBox 100×92
via scale dello Stage; durante l'editing la SVG riceve decals:[] e i decal vivono
solo sul canvas), clipFunc che replica il path del corpo maglia, nodi draggable
con Transformer (scala uniforme dagli angoli, rotazione dalla maniglia, boundBox
anti-zero), dragBound sul corpo, GUIDA DI CENTRATURA (calamita x=50 con linea
tratteggiata), tastiera Canc/Esc (ignorata negli input), loghi via useImg con
aspect conservato. KitAtelier: via tutta la gestione pointer manuale
(toView/draggingRef/onPreviewDown-Move-Up), toolbar += Scritta (default FORZA,
colore colletto) e Logo (upload validato tipo/2MB, resize ≤128 contain su canvas
→ PNG), pannello selezione esteso (input testo + 3 font con anteprima del
carattere, color picker nascosto per i loghi, livelli ↑/↓ = swap di indice — lo
z-order È l'ordine dell'array, come da regola del render). KitShirt resta l'UNICO
renderer di visualizzazione (miniature/archivio/bozzetti/lanciata) e ora disegna
anche <text> (dominantBaseline central) e <image> (preserveAspectRatio meet)
dentro il clip del corpo. kitVerdict invariato (hasha il JSON, testi/loghi
inclusi: deterministico). Bundle: 1.79→2.10MB (konva), accettato. Moduli:
src/core/types.ts (additivo), ui/src/kitShapes.ts (nuovo), ui/src/KitEditor.tsx
(nuovo), ui/src/KitAtelier.tsx, docs/MODULE_STADIUM.md.
COLOR PICKER + PALETTE E FOLLA DAI PAGANTI VERI (ok utente sulla coda della
ricetta-librerie). (1) Atelier: via gli <input type="color"> nativi — nuovo
ColorField (popover react-colorful: selettore + campo hex + griglia suggerimenti)
su tutti e 4 gli slot maglia e sul colore della forma selezionata; i suggerimenti
vengono da ui/src/palette.ts, fatto A MANO (zero dipendenze: hex↔HSL + luminanza
WCAG — culori valutata e scartata, 40 righe bastavano): colori sociali + classici
da maglia (bianco/nero/crema/oro) + ARMONIE del corpo attuale (complementare,
triadi, analoghi ±30°, chiaro/scuro), dedup, max 12; avviso ambra se corpo e
dettaglio hanno contrasto WCAG < 1.35 ("il pattern si vedrà poco"), mai su tinta
unita. Dipendenza nuova: react-colorful (2.8KB). (2) Stadio: la folla del render
3D non è più un 74% fisso — stadiumView.fill = riempimento VERO della gara-tipo
(marketingMatchGate con l'ufficio marketing, altrimenti formula FINANCES con
prezzo biglietti/reputazione/posizione attesa) → prop fill di Stadium3D (dentro
la firma JSON del rebuild), soglia della mano deterministica in addStand e
addCornerArc (floor 12%): prezzi popolari e alta classifica RIEMPIONO gli spalti
a vista, il premium a piazza tiepida li dirada. Docs MODULE_STADIUM §3.4 E-bis +
§4. Moduli: ui/src/palette.ts (nuovo), ui/src/ColorField.tsx (nuovo),
ui/src/KitAtelier.tsx, ui/src/game/hq.ts, ui/src/Stadium3D.tsx,
ui/src/screens/StadiumScreen.tsx.
SPONSOR A SCELTA + MAGLIA GRIFFATA (richiesta utente). (1) Partenza carriera: via
i 4 contratti preimpostati — newManagerCareer parte con club.sponsors=[] e genera
le offerte vere per tutti gli slot (sponsorOffersFor, RNG dal seed con lo stesso
schema di advanceSeason: deterministico); nuovo flag SessionExtras.sponsorKickoff
(codec+save) tiene aperto il "tavolo degli sponsor" — nuova schermata
SponsorKickoff che RIUSA SponsorPane (prop onSigned per il contatore) con bottone
"Si va in panchina": firmi o RIMANDI (slot vuoto = zero incassi; offerte restano
firmabili in stagione dal pannello Sponsor, e ogni estate gli slot scoperti ne
ricevono di fresche — la variabilità c'era già). initialSponsors resta per
CLI/test. Test nuovo in sponsors.test.ts: 2-4 offerte deterministiche per slot a
partenza + libro contratti [] → zero voci sponsor nel tick (stagione intera).
(2) Maglia: KitDesign.sponsorColor? (core additivo, fallback colletto — archivio
e save vecchi intatti) = colore della scritta sponsor, quinto ColorField
"Sponsor" in atelier (visibile solo con sponsor/tecnico firmato) + avviso ambra
se contrasto col corpo < 1.35; lo sponsor TECNICO firma la maglia: marchio sul
petto destro in KitShirt (glifo deterministico da hash del nome tra 6 formine +
sigla, colore = sponsorColor∥colletto), passato come prop maker (NON è un decal:
segue il contratto corrente, kitAtelierView.makerName) su anteprima, maglia
lanciata, bozzetti e archivio; slot tecnico vuoto = maglia non griffata. Docs
PRIMA: MODULE_SPONSORS §1 (partenza a scelta), MODULE_STADIUM §3.4 E-ter.
Moduli: src/core/types.ts (additivo), src/persistence/codec.ts (flag),
src/finances/sponsors.test.ts, ui/src/game.ts, ui/src/saves/session.ts,
ui/src/SponsorKickoff.tsx (nuovo), ui/src/SponsorPane.tsx, ui/src/KitAtelier.tsx,
ui/src/game/kits.ts, ui/src/App.tsx. Coda (richiesta utente): AUTO-FIT dei nomi
sponsor lunghi sulla maglia — niente più slice a 11 char: font che scala con la
lunghezza (clamp 3.2-8; marchio tecnico 1.4-2.6) + textLength SVG alla larghezza
del petto (46 unità; 16.5 il tecnico) con lengthAdjust spacingAndGlyphs, solo
sopra la soglia per non STIRARE i nomi corti ("Qatarina Airways" si legge intera).
FONT DELLO SPONSOR (richiesta utente): KitFont += 'impatto'|'mono'|'morbido'
(Impact/Courier/Comic — evocano aeree-scommesse/tech/food; corsivo era già la
cola, serif il lusso), stack web-safe in kitShapes.ts → le Scritte dell'editor li
ereditano gratis (bottoni da Object.keys). KitDesign.sponsorFont? (core additivo,
default 'block' = Verdana com'era): riga "Carattere sponsor" in atelier con
bottoni che si auto-presentano nel proprio font. Il marchio TECNICO invece non si
sceglie: font deterministico da hash del nome (MAKER_FONTS, l'identità è del
brand). Moduli: src/core/types.ts, ui/src/kitShapes.ts, ui/src/KitAtelier.tsx,
docs/MODULE_STADIUM.md.
CROMATURA DEI MENU + PIN ILLUMINATI (richiesta utente: "è tutto piatto" + "pin
troppo nascosti"). MODULE_UI §12. Tre materiali in index.css: card-su (pannello
sollevato: gradiente 1b1b1f→111113, filo di luce inset bianco 5%, ombra),
sub-card (incassata, sostituisce border-zinc-700 bg-zinc-950/60 in 6 file via
replace), stat-card (mattonelle dei numeri). --accent come CSS var sul root di
App (niente prop drilling) → sec-head (BackBar diventa testata: velo d'accento
che sfuma a destra, bottone ← a pillola, -mx-4 -mt-4 mangia il p-4 della card),
nuovo Tabs condiviso in bits.tsx (lineetta d'accento che SCIVOLA, misura
offsetLeft/Width della voce attiva + resize listener, CSS.escape) applicato a
sede (8 voci) e campo (3 voci con Ic), Chip con tacca d'accento sinistra. PIN
hub (CityHub): medaglione .hub-badge (disco radiale scuro, bordo 2px del colore
struttura, 32px strutture / 28px extras, bordo tratteggiato se in costruzione)
con GLOW su hover (box-shadow + drop-shadow via --pc) e etichetta che si accende
in sincrono (city-label-hot con --pc settato da JS su mouseover; labels 11px
bold con ombra, transizione); hub-pulse ora pulsa il badge; le altre mappe
(mercato/estate/commerciale) conservano l'hover scale sull'svg nudo (selettore
> svg figlio diretto). Zero logica, reduced-motion rispettato. Moduli:
ui/src/index.css, ui/src/bits.tsx, ui/src/App.tsx, ui/src/CityHub.tsx,
ui/src/screens/StadiumScreen.tsx, ui/src/screens/FinanceTab.tsx,
ui/src/EventsPane.tsx, ui/src/ContractsPane.tsx, ui/src/FormationPitch.tsx,
ui/src/SponsorPane.tsx, ui/src/SponsorKickoff.tsx, docs/MODULE_UI.md.
ICONE MATERIAL AL POSTO DELLE EMOJI + SCROLLBAR CUSTOM (richiesta utente:
"icone non consone", "scrollbar di default"). MODULE_UI §12-bis. Pin del
planisfero estivo (SummerMap) → medaglioni hub-badge con Material terrain
(verde, ritiro) / travel (azzurro, tour): pin-glow rifatto su box-shadow --pc
(la scelta pulsa col SUO colore), pin-off grayscale su badge, tooltip e pannello
stato con icHtml/Ic della stessa grafia, scheda meta con kind. Mercato
(MarketMap): tab del pannello (search/star/psychology/table_restaurant), righe
stato tavoli (table_restaurant/business_center/task_alt/close), chat (tavolo
presidente/procuratore), bottone Firma/Deposita (ink_pen/handshake), rinnovo in
corso (ink_pen), offerte in arrivo (mail), titles senza 📅. Umore ai tavoli:
moodIcon() in bits.tsx (sentiment_extremely_dissatisfied→handshake, colorato
con moodColor, fill) usato da MarketMap e ContractsPane al posto delle faccine.
ContractsPane: promesse (handshake), Tratta (ink_pen era 📠), esiti
(task_alt/hourglass_top/door_open/close), option senza emoji. EventsPane prose
con Ic. SCROLLBAR globali in index.css: scrollbar-width thin +
scrollbar-color (standard, Chrome 121+/FF) con fallback ::-webkit-scrollbar
(Safari) — thumb zinc-700 arrotondato su track trasparente, vale nelle modali.
Emoji restano solo come CONTENUTO (cartellini, semafori, soddisfazione).
Moduli: ui/src/index.css, ui/src/bits.tsx, ui/src/SummerMap.tsx,
ui/src/MarketMap.tsx, ui/src/ContractsPane.tsx, ui/src/EventsPane.tsx,
docs/MODULE_UI.md.
ROSA PER REPARTO + COLORI DI RUOLO CONDIVISI (richiesta utente: "le stelline non
si capiscono"). ROLE_COLOR condiviso in bits.tsx (GK marrone #a9743d — era
giallo solo nella lavagna — DF azzurro, MF verde, FW rosso). Rosa (App, tab
campo): header con etichette (Reparto/Giocatore/Età/Livello+Help che spiega le
stelle 1-5/Morale), ordinamento squadRows PER REPARTO GK→DF→MF→FW poi per forza
(tactics.ts), prima colonna = chip di ruolo con banda sinistra colorata (stessa
grafia dei Chip della home: bordo-l 2px colorato, gradiente, filo di luce),
separatore 2px tra i reparti. Lavagna tattica (FormationPitch): ROLE_COLOR
importato da bits, pedine ILLUMINATE (drop-shadow del colore reparto, più forte
da selezionate), pallini panchina con boxShadow. Moduli: ui/src/bits.tsx,
ui/src/App.tsx, ui/src/game/tactics.ts, ui/src/FormationPitch.tsx.
ROSA MASTER-DETAIL (richiesta utente, MODULE_UI §11-ter): il tab Rosa diventa
lista sinistra (230px: chip reparto + nome, gruppi GK→FW, attivo con inset
accent, ↑/↓ da tastiera, stato rosaSel resettato al cambio sessione) + scheda
giocatore INCORPORATA a destra. PlayerCardBody estratto da modals/PlayerCard
(prop embedded: radar percentili in testa al centro, "Sul campo" solo heatmap;
narrowing TS dei percentili rimesso inline — la const boolean non narrowava);
PlayerCard resta il guscio modale identico per mercato/classifiche/formazione.
Moduli: ui/src/modals/PlayerCard.tsx, ui/src/App.tsx, docs/MODULE_UI.md.
Rifinitura (richiesta utente): contenitore schermate max-w-5xl→7xl (più roba a
video); lista Rosa sticky top-4 con max-h calc(100vh-140px) (niente scrollbar
se lo spazio c'è, e resta in vista scrollando la scheda); panchina della
lavagna max-h 300→560px (scroll solo se sfora il campo); matita emoji ✏️ del
rinomina-settore (StadiumBuilder) → Ic edit. Moduli: ui/src/App.tsx,
ui/src/FormationPitch.tsx, ui/src/StadiumBuilder.tsx. Seguito: riallineamento
delle griglie alla larghezza nuova (Sede-mercato: offerte su 2 colonne,
Borsino|Gazzetta affiancati; Staff su 2 colonne; Progetti: Stadio|Strutture
affiancati) — App.tsx.
SPONSOR MONDIALI + PANNELLO NAZIONE ASCIUTTO (richiesta utente: "mi sa che sono
tutti italiani" — era vero: 106/215 brand ITA — e "non far vedere un elenco del
genere"). MODULE_SPONSORS §2 PRIMA. sponsor-brands.ts: il listino RAW_BRANDS
passa da una redistribuzione deterministica (hash FNV dell'id, zero RNG):
multinazionali/grandi tengono la nazione dichiarata (senza → spalmate sulle 21),
medie/piccole/micro pescano dal pool giocatori (16 NATIONALITIES + 5 emergenti,
tenuto in sync a mano con generation/names.ts) pesato ITA 30% · ENG 30% · resto
40%. sponsors.ts eligibleBrands: micro/piccola offrono SOLO nella nazione di
casa del club (homeNationOf) — "niente bar di Tokyo in Serie C"; benefico
sempre eleggibile com'era. Test nuovo: ≥15 nazioni nel listino, nessuna oltre
il 35%, e su 6 seed × 4 slot × 2 club ogni offerta micro/piccola è di casa.
UI (CommercialMap): il pannello "Sponsor {nazione}" non elenca più il listino —
solo FIRMATI e IN OFFERTA (nationBrands → {rows, total}), conteggio delle
aziende nel giro, e bottone "I tuoi sponsor →" (nuova prop onSponsors → Sede
tab sponsor). Moduli: src/finances/sponsor-brands.ts, src/finances/sponsors.ts,
src/finances/sponsors.test.ts, ui/src/game/commercial.ts,
ui/src/CommercialMap.tsx, ui/src/App.tsx, docs/MODULE_SPONSORS.md.
Fix Radar (richiesta utente): le etichette laterali lunghe ("Professionalità",
"Leadership") venivano troncate dal viewBox — margine orizzontale PAD 40 per
lato (width = size+80, esagono invariato). Vale per tutti i radar (carattere,
percentili, lavagna). Modulo: ui/src/Radar.tsx.
PREZZI PER SETTORE IN EURO + CONSIGLIO VIVO + GRAFICI LED (richiesta utente:
"decido io il prezzo di ogni settore, via le fasce", "tanti grafici o kpi",
"linee accese come led"). Docs PRIMA: MODULE_STADIUM §3.4 (prezzi €), MODULE_UI
§13. (1) MOTORE: TicketPlan.sectorEuro (additivo), MKT.SECTOR_PRICE_MULT
(principale 1.45 · distinti 1.05 · angoli 0.9 · curve 0.75 → CONSIGLIATO = base
× carattere), suggestedSectorEuro/sectorEuroOf (fallback fasce legacy 0.7/1.4×,
poi consigliato)/setSectorEuro; marketingMatchGate riscritto PER SETTORE
(fillBase comune + elasticità del settore −PRICE_ELASTICITY×SECTOR_ELASTICITY×
(€/consigliato−1) clampata, abbonati ripartiti sui posti, gate = Σ settori,
fill = media pesata; MatchGate.sectors espone il dettaglio). sectorFactors resta
solo legacy. Test nuovo (21° marketing): consigliati per carattere, curva
che si svuota al raddoppio e tribuna insensibile, somma settori = gate, fasce
legacy mappate. marketingSeasonGate/proiezioni seguono gratis. (2) UI
biglietteria: via le Seg di fascia (classe e settore) — listino per classe solo
STIME, settori con input € + bottone torna-al-consigliato + anteprima viva
(fill% e incasso/gara del settore dalla gara-tipo); setMatchPrice/
setSectorTicketPrice sostituiti da setSectorEuroAction. (3) Spark.tsx nuovo
(Spark/FormStrip/GaugeArc/MinutesRing, CSS spark-draw/spark-dot), consiglioView
in hq.ts (posizioni per giornata derivate pure, forma, gauge cap, KPI,
ordini del giorno) dentro il tab Consiglio, anello minuti + linea carriera
nella scheda (minutesPossible in schedaView), pannello "Botteghino per settore"
in Finanze (botteghinoSettori in game/finance). Moduli: src/core/types.ts,
src/finances/marketing.ts, src/finances/marketing.test.ts, ui/src/Spark.tsx
(nuovo), ui/src/index.css, ui/src/game/{marketing,hq,finance,scheda}.ts,
ui/src/MarketingPane.tsx, ui/src/App.tsx, ui/src/modals/PlayerCard.tsx,
ui/src/screens/FinanceTab.tsx, docs/MODULE_STADIUM.md, docs/MODULE_UI.md.
IL COPIONE DEI TAVOLI + DIALOGHI AI OPZIONALI (richiesta utente: "simula tante
conversazioni con i vari incastri… in locale, senza AI; in più chiave API per
chi vuole i dialoghi fatti da lei"). Docs PRIMA: MODULE_MARKET §8-quater,
ARCHITECTURE "AI generativa — il confine". (A) Nuovo src/market/dialogue.ts
PURO: banca battute scritta a mano per SCENA × VOCE — presidente con 4 voci
derivate dalla personalità (vulcanico temperament≥0.6 · vecchioStampo
ambition≤0.35 · squalo ambition≥0.65 · diplomatico; fallback hash senza
presidente, coerente col "vecchio stampo" delle call), procuratore con 4 voci
dall'hash dell'agenzia (squalo/paterno/ragioniere/selfmade). Scene: aperture
per status, insulto, rotture (insulto/fuori/ultimatum), fuori zona, concessioni
calda/fredda, ci-penso e rientri, rivale (pressa/arriva/rottura), malincuore,
ultimatum, porta sbattuta, accordo, struttura v3 (swap sì/no, recompra
offerta/pretesa, prestito, rate), ingaggio (apertura/fuori/concessione/
ultimatum/rottura/accordo/piazzaNo), rinnovi (rilancio/stallo/addio/rottura
tavolo) + LA VOCE DELL'ALLENATORE all'apertura del rinnovo (titolare/gregario/
giovane via hash). Segnaposto {p}{m}{v}{rival}{gg}{n}{ask}{sw}{anni}, fill via
regex. DETERMINISMO INTATTO: i siti ex-rng.pick usano speak (1 draw identico),
i siti ex-stringa-fissa usano speakHash (FNV, zero draw) — negotiation.ts e
renewal-negotiation.ts ricablati, 24 test market/renewal passano invariati +
5 test nuovi (dialogue.test.ts: voci, pool minimi, 1 draw esatto, purezza,
segnaposto noti). (B) AI opzionale SOLO UI: ui/src/ai/{settings,dialogue,
AiText} — chiave in localStorage (bench.ai.settings), toggle, modello
claude-haiku-5-5 default / claude-opus-5-5, client @anthropic-ai/sdk
(dangerouslyAllowBrowser: chiave dell'utente sul suo PC, maxRetries 0, timeout
10s), rewriteLine con cache+pending per battuta e GUARDIA sulle cifre (ogni
numero dell'originale deve sopravvivere, sennò si tiene il copione), prompt
"doppiatore" (stessi fatti, stesse cifre, 1-2 frasi); AiText mostra subito il
copione e sostituisce all'arrivo (anim-in), log salvato mai toccato. Bolle
agganciate in MarketMap (venditore+agente) e ContractsPane (agente). ⚙
Impostazioni nel MainMenu (SettingsModal: chiave, prova collegamento via
models.list — zero token, scelta modello). Dipendenza nuova: @anthropic-ai/sdk
(solo ui/). Moduli: src/market/dialogue.ts (nuovo), src/market/dialogue.test.ts
(nuovo), src/market/negotiation.ts, src/contracts/renewal-negotiation.ts,
ui/src/ai/* (nuovi), ui/src/SettingsModal.tsx (nuovo), ui/src/MainMenu.tsx,
ui/src/MarketMap.tsx, ui/src/ContractsPane.tsx, docs/MODULE_MARKET.md,
docs/ARCHITECTURE.md.
COPPE: NOMI NUOVI + TABELLONI DI TUTTO IL MONDO (richiesta utente "crea Coppa
Italia/FA Cup/Carabao" — esistevano già nel motore dal F3, ma la UI mostrava
solo la coppa della tua nazione). Rinomina in-game: Coppa Italia → COPPA
NAZIONALE, League Cup → CARABAO CUP (FA Cup invariata); gli ID restano gli
storici (coppa-italia/league-cup) → stream RNG e save byte-identici, i save in
corso mostrano il vecchio nome fino alla stagione nuova. cupView non filtra più
per nazione (tutte le coppe, le tue prime, flag mine/nation; status estero solo
in corso/conclusa); CupModal con TAB per coppa (estere da spettatore col codice
nazione). MODULE_CUPS §1/§6 aggiornati. Moduli: src/engine/cup.ts (soli nomi),
ui/src/game/cups.ts, ui/src/modals/CupModal.tsx, docs/MODULE_CUPS.md.
SERIE A COMPLETA NEI ROSTERPACK, NOMI REALI IN LOCALE (richiesta utente:
"tutta la Serie A, nomi veri per ora; online useremo i distorti" — NIENTE
scraping SoFIFA: ToS/IP, rose scritte dalla conoscenza di Claude a inizio
2026). PackPlayer.name: commento aggiornato (nomi reali ammessi SOLO nei pack
personali locali; prima dell'online → mappa di distorsione, GAME_DESIGN §9.2
resta il gate). 20 pack totali per città+colore kit (mondo seed 42, tutte le
20 mappature trovate): real-ita.ts riscritto (Inter/Milan nomi veri),
seriea-nord.ts e seriea-centrosud.ts nuovi (Juve/Toro/Atalanta/Como/Verona/
Udinese/Genoa/Samp/Monza/Parma + Napoli/Roma/Lazio/Fiorentina/Bologna/
Cagliari/Empoli/Lecce), 14-21 profili l'uno con archetipi/standouts/tratti/
vivaio/confidenza (B reale = confidenza bassa). Probe seed 42: 20/20 applicati,
zero skipped (Baldanzi spostato MF trequartista). NOTA APERTA da rivedere: i
club generati fortissimi (Parma Crociati rep 95, Blucerchiati 89) tengono i
loro big generati sopra i profili reali del pack — scelta conservativa (la
forza del club segue la reputazione del mondo). Moduli:
src/generation/roster-pack.ts (commento), ui/src/packs/* (2 nuovi + 2
riscritti), memoria progetto aggiornata.
STADIO "PLASTICO ARCHITETTONICO" + ANNOTAZIONI NUMERATE (richiesta utente, due
riferimenti Sketchfab ricostruiti in procedurale, mai copiati). MODULE_STADIUM
§4. Stadium3D: podio ovale smussato (ExtrudeGeometry+bevel), anello giardini a
spicchi con 6 passerelle radiali (illuminate di notte: podio blu alla "Royal
Club Arena"; giorno maquette bianco-gesso alla "Cattedrale"), ~44 alberi
instanced via hash, LAMELLE verticali di facciata (168 listelli instanced, ≥15k
posti), camera dentro il catino (minDistance 90→20) con inquadratura che
sopravvive ai rebuild (camState ref). MEDAGLIONI numerati 1-8 (sprite canvas,
depthTest off) su ogni settore costruito: click = selezione toggle (raycast con
soglia click-vs-drag 5px), anello d'accento a terra, barra ‹ Seleziona un
settore › in overlay; buildStadium ora RITORNA i marker. Sincronia col builder:
props selectedSector/onPickSector/sectorNames su Stadium3D, selectedSector/
onSelectSector su StadiumBuilder (riga evidenziata e cliccabile), stato in
StadiumScreen; la selezione entra nella firma JSON (rebuild ~istantaneo).
SECTOR_ORDER esportato. Moduli: ui/src/Stadium3D.tsx,
ui/src/screens/StadiumScreen.tsx, ui/src/StadiumBuilder.tsx,
docs/MODULE_STADIUM.md.
G4 — RICALIBRAZIONE VALORI DI MERCATO (ok utente sull'àncora reale: un 85 in-game
valeva ~9M contro i 30M pagati nel mondo vero). MARKET_VALUE.ELASTICITY 3.5→11 e
UPLIFT 1.5→2.0, V_REF invariato (pivot: 70 overall = 5M): sopra il pivot i valori
salgono (85 pieno ≈42M, 91 ≈90M, 95 ≈145M, bande per fascia: 88-91 avg 72M,
80-83 avg 26M), sotto crollano realisticamente (60-63 avg 1.2M). Nuovo
src/market/value.test.ts con 8 àncore numeriche (pivot esatto + bande). Effetto
collaterale corretto in solicitOffers (market/ai.ts): il pretendente ora si
sceglie tra chi può pagare il BID SCONTATO (prima si sceglieva al buio e con i
valori nuovi il bid superava il suo budget → zero offerte hot); returnOffer
rilancia ×1.12 ma mai oltre il budget ("torna con tutto quello che ha", null se
non può superare il bid rifiutato). Draw-neutral: stessi 2 draw (chance, int).
Budget in src/core/finance.ts NON toccati (READ-ONLY e realistici: il
fuoriclasse da 120M di ask che nessuno può pagare per intero è il motivo per cui
l'addio annunciato si incassa scontato). Sonda volume (3 mondi × 4 leghe ×
stagione): 226→162 affari AI (−28%, mercato vivo), fee media 9.6→18.3M, colpo
massimo 23.7→70.2M — numeri da calcio vero. RICH_BUDGET invariato.
Moduli: src/market/value.ts, src/market/value.test.ts, src/market/ai.ts,
docs/MODULE_SCOUTING.md §4 (costanti + paragrafo ricalibrazione).
4ª ITERAZIONE STADIO (feedback utente: 27k "tutto deformato" + screenshot —
denti rossi tra i settori e lame nere sospese). Causa: layout default ≥15k =
4 principali alti/coperti con angoli a zero; hAt a 3 campioni ±6° era un
gradino → cliff verticali; le tettoie inseguivano quel profilo da d=6.5 (sul
campo) in roofMat quasi nero → sciabole torte. Fix in buildBowl: profilo
continuo (coseno rialzato ±12° precalcolato Float32Array[360]/anello, lerp),
topSmoothAt = max(topYAt, media) così il guscio non si fa bucare, tettoie
piatte per settore (quota = max dell'arco, arretrate a dStart(1), canopyMat
chiaro di giorno/scuro metallico di notte, fascia sotto il bordo).
Modulo: ui/src/Stadium3D.tsx, docs/MODULE_STADIUM.md §4.
REGIA DAL CAMPO — FASE A (ok utente; stile editor stadio di FC). Stadium3D:
prop `editor` nella firma; in regia autorotate off, minDistance 6, tween
ease-in-out cubico di camera+target nel RAF loop (flyTo), cancellato
dall'evento `start` dei controls se l'utente afferra il mouse; ingresso =
discesa a bordo campo, selezione settore = volo dal prato opposto a inquadrarlo
(ringPoint dell'arco), uscita = risalita al plastico; anello di selezione che
respira (scala+opacità). StadiumScreen: toggle "Regia" (icona videocam),
auto-selezione del primo settore costruito, card-lavori in overlay sul 3D
(dati settore + cantiere + EBtn +1k/+2k/+5k/Copri/Anello via
stadiumQuote/buildStadiumProject). FASE B DECISA (non ancora implementata):
cosmetici per settore con piccola spesa una tantum; palette vs colori liberi
da decidere. Moduli: ui/src/Stadium3D.tsx, ui/src/screens/StadiumScreen.tsx,
docs/MODULE_STADIUM.md. Feedback successivo: barra ‹ ›, regia e anello di
selezione ora coprono anche i settori VUOTI (angoli da costruire) — il motore
li espandeva già, era la UI a filtrarli su seats>0.
IL MODELLINO (richiesta utente: zip `bench-stadium` analizzato e voluto "proprio
quello"): porting adattato in ui/src/StadiumKit.ts (nuovo, ~550 righe) —
tribune staccate a file con 2°/3° anello, tetti su colonne, hospitality
vetrata, torri a griglia, campo FIFA con reti/bandierine/panchine
plexi/cartelloni LED nei colori del club. Adattamenti: 8 settori del motore
(angoli = spalti a 45° tra le testate, tribune accorciate 96/56 per aprirli),
file derivate dai posti (rowsFor, cap 30/22/18), orientamento allineato agli
archi del catino, giorno/notte. Stadium3D: vestito per taglia aggiornato —
<1k tribunetta legacy, 1k-40k MODELLINO, ≥40k catino grand; campo kit in
tutte le vie con l'erba (terra battuta resta su texture); folla kit instanced
dai paganti; fix orientamento normale degli angoli (localZ=(−uz,ux)).
Moduli: ui/src/StadiumKit.ts, ui/src/Stadium3D.tsx, docs/MODULE_STADIUM.md
§4-quater. RICETTA RENDER della demo adottata (utente: "online si vede
meglio"; l'artifact non era leggibile ma demo.ts era nello zip): ACES filmic
+ sRGB out (prima mancava il tone mapping), PCFSoft 4096 + normalBias, diurna
hemi 1.1/sole 2.6 exposure 0.8, cielo #8fb3dc fog 340-950; post sdoppiato —
giorno pulito, notte GTAO+bloom+film. Vignetta poi RIMOSSA del tutto (feedback:
alone oliva a cornice sotto ACES), grana 0.14, exposure notte 1.15.
UFFICIO DEL PRESIDENTE — 3 porting dalla demo (ok utente): (1) INQUADRATURE
preset Aerea/Regia TV/Panchina/Curva sotto il 3D (prop `view` con nonce,
flyTo tween; cliccarle esce dalla regia); (2) CARD-LAVORI stile demo in regia:
righe full-width con costo · giornate · +N posti in verde e motivo del blocco
scritto inline (non più tooltip); (3) FASE B.1 VERNICE: campo
`Stadium.style?` (core esteso docs-first, persistenza gratis via JSON intero),
`repaintStadium`/`repaintQuote` in engine/stadium.ts (14€/posto arrotondato
10k, istantaneo senza cantiere, fido-aware, ledger 'stadio', 2 test nuovi),
pannello "Vernice e colori" in StadiumScreen con anteprima DAL VIVO sul 3D
(id3d con override primary/secondary, si paga solo alla conferma) + bottone
Colori sociali. L'"annulla decisione" della demo NON portato (salvadanaio
magico). Fase B.2 (per-settore, vertex colors) resta in roadmap.
Moduli: ui/src/Stadium3D.tsx, ui/src/screens/StadiumScreen.tsx,
ui/src/game/hq.ts, src/core/types.ts, src/engine/stadium.ts(+test),
docs/MODULE_STADIUM.md.
MANDATO DI RICERCA sul mercato (richiesta utente: "cerca → si illuminano i
club", più gameplay). La ricerca si LANCIA col bottone (huntMarket in
ui/game/market.ts: righe max 40 + perClub + total), la mappa si accende: città
con match pulsanti e badge numerato (cityIcon a 3 stati base/hot/dim,
.hub-hot/.hunt-badge/.hub-dim in index.css, effetto dichiarato DOPO la
costruzione mappa), le altre si spengono; Azzera resetta. Filtro nuovo
"Livello ★ minimo". SVOLTA GAMEPLAY (scelta utente: niente overall numerico da
nessuna parte): filtro/ordinamento/stelle/fascia delle righe usano la STIMA
scouting — nuovo stimaOverall esportato da ui/game/scheda.ts (stessa
matematica della scheda: vero + noise det. × SIGMA_BY_LEVEL[conoscenza]) —
righe con uncertain→"?" accanto alle stelle quando sigma≥4; marketClubSquad
eredita (rosa altrui = occhi degli osservatori). DS commenta il mandato (0 o
>120 risultati). initialNationality lancia il mandato già acceso.
Moduli: ui/src/game/market.ts, ui/src/game/scheda.ts, ui/src/MarketMap.tsx,
ui/src/index.css, docs/MODULE_MARKET.md §8.1. CORREZIONE su feedback: via le
stelle dal mercato — righe e filtro usano i GRADINI della scheda (gradinoOf +
ladderNames esportato, select "almeno: Titolare da big…" via marketLadder,
campo MarketPlayerRow.gradino, minStars→minGradino).
TRATTATIVE v4 — GALATEO, SPINTA, CONTROMOSSE (ok utente; MODULE_MARKET
§8.1-bis). Tutto ADDITIVO e draw-neutral (hash01/speakHash, zero draw RNG
nuovi): 'annunciato' (default) = numeri bit-identici a prima (test dedicato).
(1) GALATEO: apertura 'freddo' senza appuntamento — floor/mood/pazienza
per-voce (squalo immune), vecchio stampo può NON rispondere (FREDDO_NO_P 0.6,
mai di persona/deadline); UI: bottoni Chiama ora/Appuntamento/Vola con dritte
del DS (presidentStyle). (2) SPINTA: playerAcceptsMove valutato ALL'APERTURA —
spingeSi floor×0.97, spingeNo ×1.04, battute agente per-voce; agentLogFrom
fissato dal motore (la chat-ingaggio non si anticipa). (3) CONTROMOSSE: dal 2°
giro a gap≥12% (COUNTER_P 0.6) il presidente CHIEDE un tuo giocatore (0.9×base,
respondCounterAsk, floor×0.98 se accetti) o OFFRE un esubero in vetrina
(0.8×base, respondBundle, floor×0.96+ask×0.98; bundle nel deal con guardie
rosa/fido in executeDeal, secondo transfer). UI tavolo: pazienza a pallini
LED, banner ULTIMA PAROLA, bivi accetta/rifiuta, badge a freddo/spinta.
Copione: PRES.aFreddo/chiedeContropartita/contropartitaOk/bundleOffre,
PRES_PLAIN.freddoNo/contropartitaRifiutata/bundleNo/bundleOk,
AGENT.spingeSi/spingeNo. 6 test nuovi (negotiation.test.ts 19/19).
FASE 2 — PRESTITI (ok utente; MODULE_MARKET §8.1-ter, docs-first). CORE:
`Player.loan?: PlayerLoan {ownerClubId, untilYear, optionFee?}` — il giocatore
STA nella rosa di chi lo schiera (formazione/minuti/ingaggio seguono da sé),
cartellino del proprietario. PERSISTENZA: colonna JSON `loan` su players +
mini-migrazione ALTER guardata in openSave (salvataggi vecchi validi;
round-trip verde). MOTORE (src/market/loans.ts): LOANS {FEE_PCT 0.08,
OPTION_MULT 1.05, MAX_AGE 23}; executeLoan (rose+record+canone a ledger),
redeemLoan (riscatto fido-aware, contract.clubId passa), processLoanReturns
nell'offseason (hook in progression PRIMA dei rinnovi; AI riscatta via hash se
overall≥64 e budget; il club UTENTE mai in automatico) → headline in
OffseasonReport.loanEvents → OffseasonSummary.loanNews → card "il giro dei
prestiti" in OffseasonScreen. LEVE AL TAVOLO: askForLoan (U23 non incedibili
con reparto ≥ ROLE_TARGET: canone+riscatto fissati, tavolo CHIUSO senza stage
ingaggio — la firma passa da executeLoan in closeNegotiation, finestra
obbligatoria, altrimenti il tavolo resta vivo); terza contromossa
chiedePrestitoGiovane ("fammi crescere il tuo U21"): respondLoanAsk → floor
×0.93, loanOutPlayerId sul deal, executeLoan buyer→seller (canone 0) in
executeDeal. UI: sezione "Prestito" sul tavolo (secco/diritto), bivio del
patto, badge prestito + bottone "Riscatta · xM" nella scheda giocatore
(finestra aperta), scheda espone v.loan. Copione: PRES.prestitoSi/prestitoNo/
chiedePrestitoGiovane + PLAIN.prestitoGiovaneOk/No. 6 test nuovi
(loans.test.ts); fix regola spare: depth ≥ target (a organico pieno si
presta). NON in questa fase (dichiarato): prestiti AI↔AI di mercato aperto,
prestiti nel manage CLI.
Moduli: src/market/negotiation.ts, src/market/dialogue.ts,
src/market/negotiation.test.ts, ui/src/game/negotiation.ts,
ui/src/MarketMap.tsx, docs/MODULE_MARKET.md.
PROTOTIPO "bench-lavagna" (zip utente: page.html + model.js + pitch3d.js +
brain3d.js) ANALIZZATO; piano a 3 fasi APPROVATO con le scelte consigliate:
plancia 3D ACCANTO alla lavagna 2D (interruttore "Plancia", la 2D resta
l'editor a due fasi); intesa SOLO informativa (niente effetto sul motore, niente
ricalibrazione); cervello in cima alla scheda in modale E in Rosa.
FASE 1 — LA MENTE DI GIOCO (MODULE_UI §11-quater, docs-first): ui/src/game/
brain.ts (brainView, derivazione pura: 5 aree × 21 tratti, GK con tecnica
propria; tipicità = FORMA degli attributi vs la media del giocatore, come
playerArchetype → mai il livello; carattere = personalità vera; nebbia da
conoscenzaOf.pct + rumore det. ∝ (1−pct) per i non tuoi; didascalie dai conteggi
veri della stagione; impulsi dal morale, <0.45 nervoso) e ui/src/Brain3D.tsx
(porting di brain3d.js: nuvola a seed fisso calcolata una volta, renderer UNO
per istanza riusato tra giocatori, rebuild del solo gruppo via firma JSON,
dispose+forceContextLoss all'unmount, loop fermo a vista nascosta,
reduced-motion, etichette d'area sempre visibili, filtro per area con conteggi,
HUD numero/nome/"quanto lo conosci"). PRIMA sezione di PlayerCardBody (480
modale / 400 Rosa), resto della scheda invariato; findByName esportato da
scheda.ts. Primo sguardo dell'utente (screenshot): cervello che usciva a
destra → spostato a sinistra del centro e alzato (viewOffset/zoom in
Brain3D); SCHEDA OMOGENEA nel vetro blu notte (.pc-glass/.pc-h in index.css,
Pannello e testata convertiti, doppioni numero/nome/conoscenza tolti, modale
in gradiente notte); HEATMAP riscritta nello stile del prototipo (canvas
verticale a strisce, gaussiane sulla griglia vera, sfocata <3 osservazioni) —
vale per scheda, tavolo di trattativa e ovunque si usi HeatCard. Poi heatmap
ruotata in ORIZZONTALE (attacco a destra) su richiesta utente.
FASE 2 LAVAGNA (MODULE_UI §11-quinquies, docs-first). MOTORE: archivio
`recentForm` nel runner (season.ts) — ultime 6 gare di LEGA per giocatore
{r,m,v}, scritto da accumulateMatchStats con parametro opzionale (le pagelle
live usa-e-getta NON lo passano), fuori da PlayerSeasonStats (che
mergeSeasonStats somma campo per campo), in RunnerSnapshot.recentForm
(opzionale, salvataggi vecchi → vuoto), letture runner.recentForm(pid) e
runner.isFatigued(pid); zero RNG → risultati byte-identici; 2 test nuovi in
player-stats.test.ts (coerenza voti/minuti, resume = run diretto). UI:
ui/src/game/readiness.ts (readinessOf: fisico da carico ultime 2 + età +
fatica coppa, ritmo da minuti ultime 3 70% + quota stagione 30%, testa =
morale, tattica = fitAt verde4/ambra2/rosso1, rischio da fatica/propensione;
forma ultime 5 ★/+/=/−/vuoto; candidatesFor; formationDiagnosis;
matchBarView) e ui/src/LavagnaPanels.tsx (MatchBar, ReadyStates a pips+parola,
FormStrip5 con tooltip «contro chi», CandidatesPanel con Schiera qui=boardSwap
e confronto VS a due, DiagnosisPanel, readyArcs). FormationPitch: barra in
testa, anello a 4 spicchi attorno a ogni pedina, candidati al posto della
panchina con pedina selezionata (bottone «← panchina»), diagnosi sotto il
campo. Cup: la forma recente conta solo la lega (dichiarato).
FASE 3 LAVAGNA (MODULE_UI §11-sexies, docs-first; SOLO UI, motore intatto).
ui/src/game/staffboard.ts: intesaOf/intesaLinks (SOLO informativa: tenure
clubSeasons + gare insieme dalla forma recente + stessa nazionalità, ×0.6 in
ambientamento; 2 vicini per pedina), threatsView (3 minacce dell'XI avversario
per duelThreat, ciascuna al tuo marcatore migliore senza ripetere, stesso
punteggio del duello di giornata → good/mid/bad), staffReport con lo staff
VERO di club.staff (vice: fino a 3 cambi su prontezza + livello STIMATO con
rumore ∝ 100−qualità, applyViceProposal; preparatore: fisico/ritmo; vice
firma anche i duelli), issuesView (+ settori con ≥2 coppie fragili),
matchBarView spostata qui (conta TUTTI i punti deboli, chip intesa e duelli),
planciaView. readiness.ts: formationDiagnosis ridotta a
disponibilità/ruolo/testa, nextMatchInfo/xiReadyMean. ui/src/Pitch3D.tsx
(porting pitch3d.js: lastra di vetro, colonne di luce con 4 anelli, sinapsi
d'intesa con impulsi, minacce con zona rossa/tubo/scia in porta, viste
porta/alto/panchina, etichette-bottone, anteprima olografica, pulviscolo da
hash niente Math.random, renderer per istanza distrutto alla chiusura).
FormationPitch: interruttore «Plancia 3D» (la 2D resta l'editor; click su
colonna = selezione → candidati), anteprima olografica passando su candidati
e cambi del vice, StaffCards in fondo. Non ancora verificato a occhio.
Ritocco leggibilità plancia (feedback utente): bug DPR — setSize(w,h,false)
lasciava il canvas alla risoluzione interna (×densità) → campo fuori riquadro
ed etichette staccate; corretto in Pitch3D e Brain3D (setSize con stile).
Camere che inquadrano tutto il campo, riquadro 500×560, etichette piccole,
intese: solide + 3 più fragili (o solo quelle del selezionato), legenda sotto.
VALUTAZIONE INFRASTRUTTURA PER STEAM (richiesta utente, nessuna modifica):
solidi motore puro/test/docs/astrazione SaveStore; bloccanti = guscio desktop
(consigliato ELECTRON per WebGL uniforme e Steam Deck), salvataggi su FILE per
Steam Cloud (può rendere superfluo Supabase per i salvataggi), mappa offline
(oggi tile.openstreetmap.org), revisione nomi/marchi; poi CI, Web Worker,
i18n, migrazioni dei salvataggi + scrittura atomica, chiave AI nel keychain.
CI (primo passo, ok utente): .github/workflows/ci.yml — su push/PR/manuale,
ubuntu + Node 22 con cache npm sui due lockfile, npm ci motore e ui, biome
check ., tsc motore, tsc ui, vitest --no-file-parallelism, vite build;
concurrency che annulla la corsa precedente sullo stesso ramo, timeout 25'.
Verificati in locale: biome sull'intero repo (escluso .github/modernize,
hook di un'estensione esterna non tracciati) e npm ci su copie dei due
lockfile (in sincrono).
GUSCIO DESKTOP — PROVA PRATICA (ok utente; docs/MODULE_DESKTOP.md,
docs-first). desktop/ (pacchetto isolato, electron ^33): main.cjs serve
ui/dist dal protocollo privilegiato app://bench/ (niente file://: i percorsi
/assets di Vite), dev con BENCH_DEV_URL, contextIsolation+sandbox, niente
navigazione esterna (link nel browser di sistema), protocollo chiuso dentro
ui/dist; salvataggi su FILE in <userData>/saves (<id>.bench + <id>.meta.json,
scrittura atomica tmp→.bak→rinomina, lettura col .bak se manca il
principale, id solo [A-Za-z0-9_-]); preload.cjs espone window.benchDesktop.
UI: ui/src/saves/file.ts (FileSaveStore, stesso contratto SaveStore) e
localStore che sceglie da solo file/IndexedDB. MAPPA: base vettoriale
world-atlas 50m (code-split, 754 KB) in un pane SOTTO le tessere in
addBasemap → senza internet terre e mari invece del vuoto; mappe di città a
zoom stradale = DECISIONE APERTA (pacchetto offline OSM / fornitore / mappe
stilizzate). COLLAUDO BENCH_SMOKE=1 sull'app vera: OK (ponte, 89 elementi,
giro salvataggi, traversal rifiutato). Comandi nel CLAUDE.md di radice.
PROSSIMO: decisione sulle mappe di città; Web Worker; i18n; poi pacchetto
installabile e Steamworks. Backlog dichiarato (coppe nel manage CLI,
prestiti AI↔AI, ecc.).
STILE «CURVA POP» — FASE A (prototipo utente bench-divise + locandina: il
seggiolino blu col graffito "Bench", cemento con strisce gialle; piano ok
utente: tema cemento della locandina, 4 divise e prezzo replica nel motore
DECISI per le fasi B e C). docs/MODULE_UI.md §14 (docs-first). Caratteri
INCLUSI via @fontsource (anton, caveat, permanent-marker, barlow-condensed
600/800) in main.tsx — offline per Steam. Kit CSS riusabile in index.css
sotto .pop: cemento (grana feTurbulence + strisce gialle da gradino),
.pop-card crema con nastro, .pop-seat seggiolino blu con viti, .pop-btn
(.y/.b), .pop-chip, .pop-tab, .pop-h con sottolineatura spray che cola
(isolation per restare sopra al riquadro), .pop-quote/.pop-tag/.pop-label,
.pop-fig figurina inclinata, .pop-sticker (bordo bianco a drop-shadow),
.pop-launch (<dialog> nativo azzerato), animazioni con reduced-motion.
ui/src/pop.tsx: Splat (spray deterministico dal seme), Bottoms
(pantaloncini=dettaglio, calzettoni=corpo con righe), KitSticker,
curvaLine (verdetto → battuta della curva). KitAtelier: logica INVARIATA
(righe 1-612), disegno riscritto — testata col titolo spray e la figurina
della maglia dell'anno; seggiolino col banco di lavoro (maglia adesiva +
editor konva allineato + pantaloncini/calzettoni, etichetta di fedeltà a
pennarello, Lancia); editor a schede (Colori e motivo con le 24 miniature,
Sponsor e stile, Trama e forme); bozzetti e archivio come figurine;
maglia lanciata = seggiolino + parere della curva; PRESENTAZIONE in portal
con spray, maglia che cade, battuta e incasso. ColorField variante pop.
Non ancora visto a occhio.
LE QUATTRO DIVISE — prototipo bench-divise portato 1:1 (feedback utente sullo
screenshot: "no, me lo devi fare così, con tutte le animazioni"; piano ok).
docs-first MODULE_STADIUM §3.4 E-quater. Core additivo: KitSlot, KitCrest,
KitBack, KitCollarCut/CrestShape/NumberFont; KitDesign += accent, collarCut,
longSleeves, sleevesBody, cuffs, crest, back, shorts, socks; KitPattern +=
spray; KitFont += poster/pennarello/classico; kits += set/launched/prices;
KitArchiveEntry.slot?. NUOVO src/finances/kit-checks.ts (resolveKit coi
default delle maglie vecchie, PATTERN_COVERAGE, WCAG+OKLab, kitChecks a
codici: colori sociali, numero, sponsor, distinzione, novità, spaiato).
marketing.ts: kitVerdict ctx.checks (+3/−4/−9, assente = di sempre),
kitPriceFactor ((69/p)^1.5·(p−16)/53, =1 a 69 €), kitPrice,
kitLaunchEstimate, launchKitSlot (uno per slot a stagione, quote slot
1/.44/.25/.09; casa a 69 € byte-identica), launchKitDeal = wrapper casa.
2 test nuovi (marketing 23/23). UI: KitArt.tsx (render.js del prototipo in
React: 25 motivi, colletti, maniche, polsini, stemma, sponsor, marchio
tecnico, nome+numero, pantaloncini/calzettoni, trama e forme rimappate con
DECAL_MAP su un clip del busto); KitEditor riscritto nello spazio della
divisa (Stage −6/10 512×806, Path2D del busto); game/kits.ts: palette
della curva, defaultKitSet dai colori sociali, kitSet (casa vecchia =
maglia presentata), kitSetView (controlli+stime per slot, rosa vera coi
numeri derivati shirtOf), saveKitDesign/setKitPrice/resetKitDesign,
inspireKit seminato, presentKit. KitAtelier riscritto come il prototipo:
4 divise in alto, palco scuro con "Gira la maglia" e miniatura dell'altro
lato, giro su se stesso (scaleX) a ogni cambio divisa/lato, 6 schede (le 5
del prototipo + Forme e stile per stile/trama/forme libere), parere della
curva + magazzino col prezzo, Presenta/Ispirami/Scarica immagine (PNG
fronte+retro via renderToStaticMarkup, woff2 ?url incorporati, offline)/
Ripristina, presentazione in portal; bozzetti e archivio con slot.
index.css: kit pop coi valori del prototipo (variabili --pop-* su :root,
.pop-pad, .pop-stage, .pop-kt, .pop-big/.flip, .pop-sw, .pop-pats,
.pop-checks, .pop-money, .pop-launch). Font +big-shoulders-stencil-display
(import SENZA .css: il pacchetto lo aggiunge da sé) +barlow. pop.tsx ridotto
a Splat/rng/curvaLine. VISTO A OCCHIO via Electron offscreen (pagina di
prova temporanea, rimossa): testata, giro a metà animazione, retro con nome
e numero, colletto, forme con maniglie, magazzino, presentazione. Gates
verdi, suite 396/396. PROSSIMO (richiesta utente): tutta la grafica del
gioco nello stile curva pop, ogni sezione col suo scotch.
CURVA POP SU TUTTO IL GIOCO — Fase 1 (base + menu + Sede; piano ok "si vai").
docs-first MODULE_UI §14 Fase D. index.css: :root ridefinisce le scale
Tailwind zinc (invertita) / emerald / amber / red / sky; .theme-dark,
.leaflet-container, div:has(> canvas) ripristinano la scala originale
(palchi scuri). card-su = crema + bordo bianco + ombra + scotch; sub-card,
stat-card, .sec-head, .tab-row pillole, .pop-bg, .pop-back, .hub-title,
menu-*; regole globali: button.text-zinc-950 → bottone da cartellone giallo,
h1/h2 tinti → inchiostro. pop.tsx: inkAccent (hsl → L 32 %); App usa acc
per le schermate chiare. Spark/charts: hex fissi → var(--color-…).
Ritoccati: MainMenu (cartello con scotch sulla scena notturna), ClubShowcase,
CityMap (testata), SponsorKickoff, BackBar/Tabs (bits), header della Sede,
morale rosa coi colori da carta. VISTO A OCCHIO via Electron offscreen:
menu, vetrina, tavolo sponsor, hub, Sede (Consiglio, Finanze, Sponsor,
Staff). Gates verdi, suite 396/396. PROSSIMO: le altre schermate una alla
volta (calendario, staff, marketing, giovanili, mercato, campo, scheda
giocatore, diretta, modali) — restano colori fissi da tema scuro da migrare.
CURVA POP — Fase 2 (agenda + tratto d'inchiostro ovunque; utente "si").
MODULE_UI §14 Fase D 2° passo. CalendarScreen rifatta (BackBar con `right`,
.cal-list/.cal-day: oggi giallo, partite bordo spesso, bloccati tratteggiati).
index.css: regole :where a specificità zero per pannelli rounded-xl/2xl
border, vetri backdrop-blur, bottoni con bordo, select/input (fondo bianco in
@layer components: le utility di stato vincono); .pc-glass marcato theme-dark
(LavagnaPanels, PlayerCard) e pieno su carta. MarketMap/CommercialMap: titolo
hub-title, accento inkAccent nei pannelli (i marker restano col colore vero).
VISTO A OCCHIO: agenda, marketing, giovanili, campo (formazione, scheda
giocatore, rosa con la mente 3D), stadio, ufficio commerciale, mercato.
Restano: colori fissi #34d399/#f87171/... in FormationPitch, MatchPlan,
MarketMap, ContractsPane, PlayerCard, LeagueTableModal, OffseasonScreen,
diretta (LiveMatch), salvataggi.
CURVA POP — Fase 3 (feedback utente su foto di un muro grunge: "usa un'immagine
simile per lo sfondo; menu e home del club con la mappa come stavano, rollback;
il resto va bene"). MODULE_UI §14 Fase D 3° passo. public/wall.jpg generato
(ui/tools/wall: wall.html procedurale seminato + gen.cjs via Electron offscreen)
come fondo di .pop-bg/.pop. MainMenu ripristinato dal commit 148a2e0; home-mappa
in App ripristinata (titolo, sottotitolo, id.accent); radici con theme-dark
theme-orig (font di sistema, titoli esclusi dalla regola Anton). Rimosso il
CSS .menu-*. VISTO A OCCHIO: menu, hub, Sede. Gates verdi.
CURVA POP — Fase 4: la DIRETTA (utente "continua con la diretta"). MODULE_UI §14
Fase D 4° passo. LiveMatch: tabellone .live-board (theme-dark) con .live-team,
.live-score, .live-clock; .live-pitch, .live-feed; bottoni pop-btn/pop-chip;
fischio finale su card-su con pop-h. BUG pre-esistente corretto: dopo
liveFinish (session.live = undefined) il render cadeva sul ramo "diretta non
disponibile" e le pagelle non si vedevano: vista congelata in un ref al fischio.
VISTO A OCCHIO: pre-partita, intervallo, ×4, al fischio, pagelle, ritorno
in città (risultato e autosalvataggio ok).
CURVA POP — Fase 5: fine stagione e salvataggi (utente "si continua").
MODULE_UI §14 Fase D 5° passo. OffseasonScreen: pop-bg, pop-h, striscia
colori club, .season-verdict (up/down/stay), card-su, .season-mine, pop-btn.
SavesScreen: pop-bg, pop-back, pop-chip (tab e icone), card-su (cloud),
.save-row/.save-auto, pop-btn y. SaveDialog invariato (home-mappa originale).
VISTO A OCCHIO: stagione intera giocata con Rapido → chiudi la stagione →
fine stagione; menu → Continua partita con l'autosalvataggio.
2ª ITERAZIONE STADIO — IL CATINO CONTINUO (feedback utente: "non ci siamo, li
voglio come nelle foto, rivoluziona la grafica" + 3 screenshot Royal Club Arena
da altre angolazioni). buildBowl sostituisce le 4 tribune a scatola quando ci
sono i sectors: ciotola unica su superellisse swept (helper sweep →
BufferGeometry a strisce chiuse, ringPoint con normale), 3 anelli raccordati
morbidi sui posti veri per settore (hAt con finestra ±6°, SECTOR_ARCS),
scalinate radiali accento instanced, ringhiere, folla sul profilo, bordocampo
LED e nastro-sponsor luminoso (adsTexture canvas deterministica con filetti
HDR), CUPOLA con oculo luminoso + nastro LED quando tutto coperto / tettoie ad
arco altrimenti; piloni spostati fuori dal guscio (92/76), facciata legacy
chiarita di giorno; addStand/addCornerArc/addFins restano per la via legacy
(campetti e chiamanti senza sectors). MODULE_STADIUM §4 riscritto. Modulo:
ui/src/Stadium3D.tsx. 3ª iterazione (feedback utente): guscio/cupola/tettoie su
quota LISCIATA ±14° (via l'ondulazione), cupola da bordo piatto al colmo;
scalinate = strisce swept nella pendenza (via i "pali bianchi" instanced);
maxischermi solo legacy (via gli "schermi nell'aria"); VIA i medaglioni
numerati (inutili per l'utente — selezione da barra ‹ › e lista builder,
anello a terra); VESTITO PER TAGLIA: <3k tribunette legacy, 3k-15k catino
provinciale aperto in cemento (BowlMats.grand=false), ≥15k pelle+nastro+cupola.
SEGNATO su richiesta utente (MODULE_STADIUM §5): roadmap ARCHETIPI di stadio —
l'unità edilizia dipende dal tipo (tribune staccate → tribuna/curva; catino →
anello intero; arena → piano); due nuovi tipi visivi dai riferimenti ("cattedrale"
a lamelle verticali; "tubolare bianco" con 4 tribune staccate, tetto a tubo curvo,
portali ad arco agli angoli, recinzione — più variante senza archi); campo con una
sola tribunetta. Verificato già vero oggi: copertura acquistabile per settore
(engine/stadium kind 'copertura') e club nati ≥15k posti partono tutti coperti
(core/stadium defaultStadium coveredAll).
PROSSIMO (dichiarato): coda storica: coppe nel
`manage` CLI; rotazione manuale in coppa (formazione dedicata); impero v3 (momento-
conquista animato nell'offseason, storia rivali); fix parallelismo vitest;
`tools/statsbomb-archetypes.mjs`; pack Juve/Napoli/City/Arsenal/Liverpool con revisione
insieme; Palazzina scouting in UI; riga-cronaca dei duelli.
Prossimo UI-1: edifici restanti (scouting/mercato-bid/infermeria/giovanile), report
partita, formazione; poi UI-2 presidente, UI-3 procuratore, polish(+Tauri). Web Worker
quando arrivano le sim lunghe. TODO: **prestiti** (rimandati su scelta utente), carosello
panchine AI, svincolati contesi dall'AI, rinnovi v2 (promesse lato allenatore,
`perAppearance` liquidabile quando le presenze saranno tracciate).

### Prossimo: FASE 4 — profondità (morale S2/S3+affinità, rapporto manager↔presidente,
negoziazione multi-passo, mercato IA attivo, sotto-procuratori/partnership, xG v2 tiratori)
Contratti procuratore–giocatore §6.3 → scommessa sul potenziale §7 → acquisizione clienti →
agenzia (procuratori/osservatori) → guerra dei talenti (9 leve) → hype/bolle. Da pianificare.
Contratti §6.1 → finanze/sponsor/TV §6.2 → mercato lato club → gestione allenatore/staff →
modalità presidente puro vs presidente+manager. Da pianificare e confermare.

## Storico: FASE 0 — COMPLETATA

Consegne (tutte verificate, 137 test verdi, tsc/biome puliti):

- **A) Struttura repo §11**: `docs/` (GAME_DESIGN, ARCHITECTURE, SPEC, CLAUDE), `src/core`
  (ex `src/domain`), `src/engine`, placeholder con README per `manager/ president/ agent/
  contracts/ finances/ market/ morale/ scouting/`.
- **B) src/core** (READ-ONLY da ora, vedi ARCHITECTURE §5):
  - `Player` con attributi taggati fisico/tecnico (`attributeKind`), `potential` nascosto,
    11 tratti §5 (solo dati), morale [0,1], `agencyId`, `trainedClubId`.
    **`overall` RIMOSSO dallo stato**: derivato via `playerOverall()` (`core/ratings.ts`).
  - `Contract` con lordo settimanale, `startYear`/`endYear` (durata derivata), campi
    agenzia/fee/bonus/merch predisposti (§6.3).
  - `Club.finances: FinancialState` (transferBudget, wageBudget, cash, ledger entrate/uscite
    vuoti — §6.2). Sostituisce i vecchi budget/wageBudget/cash sparsi.
  - `Manager` / `President` (personality riusata, reputazione, flag `exPlayer`; morale sul
    manager). Generati 1+1 per club (solo dati, zero AI).
  - `Agency` (ex `Agent`) con `staff: AgencyStaff[]` (sotto-procuratori/osservatori) + clienti.
  - Contenitori futuri SOLO tipi: `RelationshipStore` sparso (+`relationKey`), `AffinityGroup`,
    `World.relationships`/`affinityGroups` (vuoti).
- **C) Persistenza**: schema aggiornato (tabelle `agencies`/`managers`/`presidents`/
  `relationships`; clubs con finanze; **nessuna colonna overall**; scalari [0,1] su REAL).
  Round-trip **deep-equal su ogni entità** + test "overall mai persistito" verdi.
- **D) docs/ARCHITECTURE.md**: contratto di dato rigido (nomi/tipi esatti), shared vs locale,
  read-only policy, owner delle mutazioni, punti di aggancio dei moduli futuri.
- **E) CLI diagnostico**: `world-summary --seed N [--minimal]` (profilo minimo: 1 nazione,
  1 divisione ~20 club). Stampa struttura, distribuzioni, etichette carattere, check
  overall-derivato, budget e liste.

## Eredità validata (pre-Fase 0, attiva e ricollocata)

Motore Poisson+Dixon-Coles+Elo calibrato (casa ~45%, pari ~25%, gol ~2.87, campione ~83 pt);
stagione/career con promo-retro per nazione; eventi partita; infortuni; invecchiamento
per-attributo con personalità; morale Strato 1; mondo standard 2 nazioni (ITA UE / ENG non-UE)
× 2 divisioni × 20 club con liste/quote vivaio-UE (§6.5); economia contratti, agenzie,
rinnovi AI-passivi, pool svincolati. La trattativa via procuratore era in corso e riprende
nelle Fasi 2/3. Storia di dettaglio: git log + `docs/SPEC.md`.

## Prossima fase: FASE 1 — Ruolo MANAGER completo (GAME_DESIGN §10)

Gran parte è già in piedi (control loop, invecchiamento, Tier A, morale S1). Mancano:
evoluzione motore verso xG (con diagnostica), scouting con incertezza (base), proposte al
presidente (IA). Da pianificare e confermare prima di implementare.

## Sessione corrente — moduli toccati

Fase 0 completa: `docs/*` (nuovi/spostati), `src/domain→src/core` (+nuove entità),
`src/generation` (people/agencies, finances), `src/persistence` (schema v2 + round-trip),
`src/cli` (world-summary), placeholder moduli. Suite 137 verdi; calibrazione invariata
(45.2/25.3/29.4, gol 2.88).
