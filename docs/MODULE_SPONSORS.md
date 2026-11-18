# MODULE_SPONSORS.md — F2: gli sponsor come contratti veri

> Owner: `finances/sponsors.ts` (+ libreria `finances/sponsor-brands.ts`, ~200 aziende).
> Solo per il CLUB UTENTE (`Club.sponsors`, core additivo): i club AI restano alla riga
> sponsor aggregata (bande salve). Decisioni utente registrate: scommesse solo per club
> facoltosi/di massa con costo reputazione + malus tifosi; sponsor benefico (zero soldi,
> reputazione e tifosi felici); il soddisfatto può rinnovare ALLA STESSA CIFRA
> ("progetto" a lungo termine che alza piano); nomi ispirati al reale ma DISTORTI.

## 1. I 4 slot e il contratto

`maglia` (main) · `tecnico` (kit maker) · `stadio` (naming+cartelloni) · `allenamento`.
`SponsorContract { slot, brandId, brandName, annualValue, startYear, endYear,
expectation (posizione-obiettivo), satisfaction [0,1], clause? }` su `Club.sponsors`.
**Partenza carriera A SCELTA (richiesta utente)**: la UI apre il "tavolo degli
sponsor" — per ogni slot le 2-4 offerte vere del mercato (§3, stesso
`sponsorOffersFor`, RNG derivato dal seed → deterministico), si firma o si
RIMANDA ("non prendere uno sponsor subito"): slot vuoto = zero incassi su quella
voce finché non firmi (le offerte restano firmabili dal pannello Sponsor in
stagione; a ogni estate gli slot scoperti ricevono offerte fresche). Il flag
`SessionExtras.sponsorKickoff` tiene aperto il tavolo finché l'utente non va in
panchina. `initialSponsors` (4 contratti hash, somma ≈ la vecchia riga sponsor,
quote 45/30/15/10, scadenze SFALSATE 2-4 anni) resta per CLI/test e carriere
automatiche.

## 2. La libreria brand (200, `sponsor-brands.ts`)

5 taglie — `micro · piccola · media · grande · multinazionale` — tutti i settori
(aviolinee, tech, auto, energia, banche/assicurazioni, telco, food/beverage, moda,
retail, logistica, gomme, orologi, gaming, streaming, turismo, farmaceutica, birre,
caffè, e-commerce, edilizia, agroalimentare locale…), kit maker dedicati (slots
tecnico/allenamento), **scommesse** e **benefiche**. Nomi distorti in chiave parodica
(mai identici ai reali). Carattere: `esigente` (aspettative alte, paga di più) ·
`paziente` (aspettative morbide) · `progetto` (rinnova alla stessa cifra e alza ~5%
a rinnovo). `nation` (dal pool nazionalità del mondo) abilita la clausola merch.
**Distribuzione MONDIALE (richiesta utente — prima 106/215 brand erano ITA)**:
multinazionali e grandi tengono la nazione dichiarata nel listino (flavor
realistico; senza nazione → spalmate via hash); medie/piccole/micro ricevono la
nazione via hash dell'id (zero RNG, deterministico) sul pool giocatori (16
nazionalità + 5 emergenti = 21, tutte su NATION_COORDS → clausola merch sempre
pagabile), con le due nazioni dei CAMPIONATI pesate (ITA 30% · ENG 30% · resto
spalmato): i partner piccoli vivono nel mercato di casa. **Eleggibilità locale**
(§3): micro e piccole offrono SOLO ai club della loro nazione — niente bar di
Tokyo in Serie C; medie e su, mondiali. UI mappa commerciale: il pannello
"Sponsor {nazione}" non elenca più il listino intero — mostra SOLO firmati e
offerenti + conteggio aziende nel giro + scorciatoia a Sede → Sponsor.

## 3. Il mercato delle offerte

A slot scaduto/vuoto: **2-4 offerte** (`sponsorOffers`, RNG iniettato dal guscio) da
brand di taglia compatibile col club (rep: ≥82 multinazionale, ≥68 grande, ≥55 media,
≥45 piccola, sotto micro; ±1 di tolleranza). Valore = quota-slot × riga-sponsor del club
× moltiplicatore taglia (×1.5/1/0.55/0.3/0.12) × rumore; scommesse ×1.35; benefico 0.
Aspettativa dal carattere (esigente: attesa−3 o top-4; paziente: attesa+3; progetto:
attesa+1). L'**incumbent** soddisfatto rientra tra le offerte come RINNOVO: `progetto`
×1.05, contento (≥0.7) ×1.12, altrimenti STESSA CIFRA; sotto 0.35 **non rinnova**
(headline "L'AZIENDA SCARICA IL CLUB").

## 4. Clausole e speciali

- **nazionalità** (`merch`): con ≥1 giocatore in rosa della nazione del brand a fine
  stagione → bonus voce `merch` = 15-25% del valore annuo.
- **vetrina**: multinazionali esigenti — premio una tantum (20% annuo) se centri
  l'obiettivo dichiarato.
- **scommesse**: eleggibile SOLO se reputazione ≥70 O capienza ≥40k; paga ×1.35 ma alla
  firma reputazione −1 e, finché attivo, **botteghino −4%** (boicottaggio strisciante).
- **benefico**: `annualValue = 0`; finché attivo botteghino +3% (tifosi orgogliosi) e a
  ogni conguaglio reputazione +1 (cap 99). Sempre eleggibile.

## 5. Flussi e conguaglio (innesto nel tesoro, MODULE_FINANCES §5)

Con `Club.sponsors` presente: il tick paga i contratti in 2 tranche (g.1 e metà, nota
"slot: Brand") al posto della riga sponsor-base; i modificatori gate (±) si applicano al
botteghino del tick. Il conguaglio (`settleSponsors` dentro `settleUserSeason`):
soddisfazione ±(0.2/−0.25) su obiettivo centrato/mancato, bonus clausole (merch/vetrina),
benefico (+1 rep), scadenze → il guscio genera le offerte per gli slot vuoti
(`SessionExtras.sponsorOffers`) e le headline entrano nel riepilogo
(`OffseasonSummary.sponsorNews`). Slot lasciato vuoto = zero incassi finché non firmi.

## 6. Validazione

- Iniziali ≈ vecchia riga sponsor (±10%), scadenze sfalsate; grandi club → offerte da
  multinazionali, piccoli → micro/piccole; scommesse ineleggibile per il piccolo club.
- Scommesse: rep −1 alla firma e gate ridotto nel tick; benefico: gate aumentato e rep
  +1 al conguaglio. Clausola merch paga solo con la nazionalità in rosa.
- Obiettivo mancato → satisfaction giù → a scadenza niente rinnovo dall'incumbent.
- Bande AI intatte; determinismo pieno (offerte da RNG derivato dal seed).

## 7. Mercati esteri e clausola mercato-obiettivo (richiesta utente)

- **Mercati emergenti nel mondo**: `EMERGING_NATIONS` (CHN/JPN/USA/KOR/IND) — ~4.5%
  degli STRANIERI generati arriva da lì (override hash sull'id, SOLO sul percorso
  straniero: quote-vivaio intatte, zero draw RNG). Trovarne uno è una caccia di mercato
  vera (e sono extra-UE: il cap morde).
- **Clausola `mercato`** (brand multinazionali/grandi, p≈0.3): "l'azienda investe in
  {nazione}: portaci un giocatore" — bonus 20-30% dell'annuo se in rosa a fine stagione,
  e la crescita della fanbase lì RADDOPPIA finché lo sponsor investe.
- **Clausola `tour`** (brand multinazionali/grandi, p≈0.2 — MODULE_EVENTS §2): "porta
  il tour estivo in {nazione}" — bonus 10-20% dell'annuo se `touredNation` coincide al
  conguaglio (`settleSponsors` riceve la nazione del tour dal guscio).
- **Fanbase estera** (`Club.foreignFans: Record<nazione, {fans, streak}>`, `FANBASE`):
  il mercato si CONQUISTA, non è un aumento a prescindere (richiesta utente). Un
  giocatore emergente in rosa APRE il mercato anche senza sponsor. Crescita/stagione =
  `GROWTH 60k × fama × concorrenza × stella × sponsor` dove:
  - **fama** = `(reputazione/100)²` — il piccolo resta invisibile per anni (crescita
    ~2-5k/stagione, sotto la soglia ricavi per molto tempo); il "Manchester" con fama
    ~0.8 decolla. Anche il CAP scala con la fama (`5M × max(0.1, fama)`).
  - **concorrenza** = `0.35 + 0.65 × quota` dove quota = peso del club / peso mondiale
    sul mercato (peso = n° giocatori della nazione × 1.5 se stella × fama del club):
    TUTTI i club del mondo che schierano quella nazione si contendono gli stessi tifosi.
  - stella ≥80 in rosa ×2; sponsor con clausola `mercato` ×2.
  Senza giocatori: ×0.7 e la **stirpe si spezza** (sotto 3k il mercato si spegne).
  Merchandising annuo = tifosi × 2 (voce `merch`, da 20k tifosi in su).
- **Asset nei territori (impero v2, richiesta utente)**: `ForeignMarket.shops?` e
  `fanClubs?` (core additivo). **Negozi del club**: costruiti dall'utente
  (`buildShop`, costo `SHOP_COST 2M`, max per rango: 0 sotto i 20k tifosi, 1 colonia,
  2 roccaforte, 4 impero) → merchandising del mercato ×(1 + `SHOP_MERCH 0.15` ×
  negozi). **Fan club con sede**: AUTOMATICI alla fidelizzazione (fans ≥
  `FANCLUB_AUTO_FANS 100k` e stirpe ≥ 3 → +1 a stagione fino a `FANCLUB_MAX 3`,
  headline) oppure fondati prima dall'utente (`foundFanClub`, `FANCLUB_COST 1M`,
  richiede ≥ 20k tifosi) → crescita ×(1 + `FANCLUB_GROWTH 0.1` × club) e decadenza
  più dolce senza giocatori (`DECAY + FANCLUB_RETENTION 0.06 × club`, cap 0.92): i
  fidelizzati non ti mollano subito. Costi a voce `other` (nota col territorio).
  `rivalPresence(world, club, nation)` esporta i 3 rivali più presenti (per la mappa).
- **Stirpe → diritti TV locali** (richiesta utente): `streak` = stagioni CONSECUTIVE con
  ≥1 giocatore della nazione. Da `TV_STREAK_FROM 3` stagioni le tue partite si vendono
  lì: voce `tv` = `120k × min(streak, 8) × (0.4 + fama)` — somma piccola ma interessante
  (~0.2-1.2M), si azzera se la stirpe si interrompe (headline dedicata).
- UI: SponsorPane → "I tuoi mercati esteri" (nazione, tifosi, ▲/▼, 📺 stirpe,
  ⚔ n° rivali sul mercato, 💼 sponsor investe).
