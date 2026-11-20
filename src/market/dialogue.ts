/**
 * IL COPIONE (MODULE_MARKET §8-quater, richiesta utente): la banca delle battute
 * dei tavoli di trattativa, organizzata per SCENA × VOCE, scritta a mano — così
 * i dialoghi restano in locale, vari e deterministici, senza alcuna AI.
 *
 * Voci DERIVATE (mai memorizzate): il presidente dalla personalità vera
 * (coerente col "vecchio stampo" delle call), il procuratore dall'hash
 * dell'agenzia. Segnaposto: {p}=giocatore, {m}=cifra principale, {v}=valutazione,
 * {club}=controparte, {rival}, {gg}=giorni, {n}=numero generico.
 *
 * Determinismo: i siti con RNG usano `speak` (rng.pick = 1 draw, come prima);
 * i siti che erano stringhe fisse usano `speakHash` (zero draw RNG).
 */

import type { President } from '../core/types.js';
import type { Rng } from '../rng/rng.js';

export type PresVoice = 'vulcanico' | 'vecchioStampo' | 'squalo' | 'diplomatico';
export type AgentVoice = 'squalo' | 'paterno' | 'ragioniere' | 'selfmade';

function h01(s: string): number {
  let h = 0x811c9dc5;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** La voce del presidente venditore: personalità vera, fallback hash sul club. */
export function presVoiceOf(pres: President | undefined, fallbackKey: string): PresVoice {
  if (!pres) {
    const voices = ['diplomatico', 'squalo', 'vecchioStampo', 'vulcanico'] as const;
    return voices[Math.floor(h01(`${fallbackKey}|voce`) * voices.length)] ?? 'diplomatico';
  }
  const p = pres.personality;
  if (p.temperament >= 0.6) return 'vulcanico';
  if (p.ambition <= 0.35) return 'vecchioStampo';
  if (p.ambition >= 0.65) return 'squalo';
  return 'diplomatico';
}

/** La voce del procuratore: hash dell'agenzia; senza agenzia parla il giocatore. */
export function agentVoiceOf(agencyId: string | null | undefined): AgentVoice {
  if (agencyId === null || agencyId === undefined) return 'selfmade';
  const voices = ['squalo', 'paterno', 'ragioniere'] as const;
  return voices[Math.floor(h01(`${agencyId}|voce`) * voices.length)] ?? 'paterno';
}

export type Vars = Record<string, string | number>;

const fill = (tpl: string, vars: Vars): string =>
  tpl.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? String(vars[k]) : m));

/** Pesca con l'RNG del tavolo (1 draw, come il vecchio rng.pick inline). */
export function speak(rng: Rng, pool: readonly string[], vars: Vars = {}): string {
  return fill(rng.pick([...pool]), vars);
}

/** Pesca deterministica via hash (per i siti che non hanno RNG in mano). */
export function speakHash(key: string, pool: readonly string[], vars: Vars = {}): string {
  return fill(pool[Math.floor(h01(key) * pool.length)] ?? pool[0] ?? '', vars);
}

type VoicePool = Record<PresVoice, readonly string[]>;
type AgentPool = Record<AgentVoice, readonly string[]>;

// ═════════════════════════════ IL PRESIDENTE VENDITORE ═════════════════════════════

export const PRES = {
  aperturaIncedibile: {
    vulcanico: [
      `"{p} non si tocca. Siete qui solo perché mia moglie dice che devo essere gentile."`,
      `"Ho già la curva sotto casa per molto meno. Volete {p}? Portate una follia o sparite."`,
      `"Dieci minuti. Poi ho cose più serie di chi vuole smontarmi la squadra."`,
      `"{p}? Ma stiamo scherzando? Va bene, sedetevi. Ma giuro che non so perché vi ascolto."`,
      `"Parlate. Ma se sento una cifra ridicola il tavolo lo ribalto io."`,
    ],
    vecchioStampo: [
      `"{p} l'ho visto crescere. Certe cose non hanno prezzo, ma l'educazione impone di ascoltarvi."`,
      `"Mio padre diceva: ascolta tutti, vendi niente. Accomodatevi."`,
      `"Qui le bandiere non si ammainano. Però un caffè non si nega a nessuno: parlate."`,
      `"Vi ricevo per rispetto, non per interesse. {p} è casa nostra."`,
      `"Ho rifiutato cifre che non immaginate. Ma sentiamo cosa vi porta fin qui."`,
    ],
    squalo: [
      `"{p} è il nostro asset migliore, e gli asset migliori costano. Stupitemi."`,
      `"Tutto ha un prezzo, anche l'incedibile. Il suo, però, inizia con una cifra che non avete."`,
      `"Non è sul mercato. Il che, tra gentiluomini, significa: raddoppiate."`,
      `"Vi ascolto. Ma sappiate che ogni minuto di questo tavolo fa salire la richiesta."`,
      `"Il cartellino di {p} vale più del vostro monte ingaggi. Però parliamo, mi diverte."`,
    ],
    diplomatico: [
      `"{p} è il cuore di questa squadra. Ma sentiamo cosa avete in mente…"`,
      `"Vi ascolto solo per cortesia: servirebbe una follia per {p}."`,
      `"Non è il giocatore giusto da chiederci. Però apprezzo la franchezza: proseguite."`,
      `"La società non ha necessità di vendere, tantomeno {p}. Ma le porte qui sono aperte."`,
      `"Capisco l'interesse, è il nostro migliore. Proprio per questo partiamo male."`,
    ],
  },
  aperturaCedibile: {
    vulcanico: [
      `"Per {p} valutiamo offerte VERE. {m} è la base: sotto, mi arrabbio."`,
      `"{m}. Non è una trattativa, è un fatto. Poi vediamo se siete gente seria."`,
      `"Vi dico subito {m} così non perdiamo tempo in convenevoli."`,
      `"Il ragazzo piace, lo so. {m} e nessuno si fa male."`,
      `"Odio i giri di parole: {m}. Avanti."`,
    ],
    vecchioStampo: [
      `"Non lo svendiamo, ma il calcio è fatto di occasioni: {m} e ne parliamo."`,
      `"Per {p} serve una proposta rispettosa: {m}. Qui si tratta col cappello in mano."`,
      `"{m} è la cifra. Da qui si ragiona, da galantuomini."`,
      `"Il ragazzo merita rispetto, e il rispetto parte da {m}."`,
      `"Ai miei tempi bastava una stretta di mano. Oggi serve anche {m}."`,
    ],
    squalo: [
      `"Per {p} valutiamo offerte serie. Partiamo da {m}."`,
      `"{m}, e vi dico già che ho altre telefonate in agenda stasera."`,
      `"La valutazione è {m}. Il mercato dice che sono pure generoso."`,
      `"{m}. E vi conviene chiudere in fretta: ogni gol che segna costa un milione in più."`,
      `"Apro io: {m}. Rilanciate o accomodatevi all'uscita."`,
    ],
    diplomatico: [
      `"Per {p} valutiamo offerte serie. Partiamo da {m}."`,
      `"Non lo svendiamo, ma il calcio è fatto di occasioni: {m} e ne parliamo."`,
      `"La richiesta è {m}: ragionevole per il valore del ragazzo, credo."`,
      `"Siamo gente pratica: {m} e troviamo la quadra."`,
      `"{m} come punto di partenza. Il resto lo fa il dialogo."`,
    ],
  },
  aperturaVetrina: {
    vulcanico: [
      `"{p} può partire, sì. {m} e ve lo impacchetto pure. Ma decidetevi OGGI."`,
      `"Non mi serve più, non lo nascondo. {m} e via, prima che cambi idea per ripicca."`,
      `"{m}. È in vetrina, non in saldo: non confondete le due cose."`,
    ],
    vecchioStampo: [
      `"Cerchiamo una sistemazione per {p}: {m}, trattabili. Al ragazzo voglio bene, merita di giocare."`,
      `"È giusto che {p} trovi il suo campo altrove. {m} e lo accompagniamo alla porta con una stretta di mano."`,
      `"Non è più centrale nel progetto, inutile fingere. {m} e si fa un favore a tutti."`,
    ],
    squalo: [
      `"{p} può partire, non lo nascondo. {m} e trovate un accordo rapido."`,
      `"Vi serve? A noi meno. {m} ed è un prezzo che domani non trovate più."`,
      `"Operazione semplice: {m}, firma, bonifico. Il resto sono chiacchiere."`,
    ],
    diplomatico: [
      `"{p} può partire, non lo nascondo. {m} e trovate un accordo rapido."`,
      `"Cerchiamo una sistemazione per {p}: {m}, trattabili."`,
      `"Siamo in quella fase: il ragazzo cerca spazio, noi equilibrio. {m} e si chiude bene per tutti."`,
    ],
  },
  insulto: {
    vulcanico: [
      `"È un'OFFESA, altro che offerta! La richiesta ora è {m}, così imparate."`,
      `"Ma come vi permettete? {m}, e ringraziate che non vi butto fuori."`,
      `"Quasi quasi la incornicio, questa proposta. Da ridere. {m}!"`,
      `"Mi state prendendo in giro in casa mia. {m} e non un euro di meno."`,
    ],
    vecchioStampo: [
      `"Questa proposta manca di rispetto, a noi e al ragazzo. La richiesta sale a {m}."`,
      `"Ai miei tempi per certe cifre non si usciva nemmeno di casa. {m}."`,
      `"Mi deludete. Pensavo foste gente seria: {m}, e dimostratemi il contrario."`,
      `"Il rispetto prima di tutto. E questa cifra non ne ha: {m}."`,
    ],
    squalo: [
      `"Se scherzate, noi rilanciamo: {m} e non un euro di meno."`,
      `"Interessante strategia: offendere il venditore. Risultato: {m}."`,
      `"Questa offerta vale meno della penna con cui l'avete scritta. {m}."`,
      `"Ora so che siete disperati. E coi disperati il prezzo sale: {m}."`,
    ],
    diplomatico: [
      `"È un'offesa, non un'offerta. La richiesta ora è {m}."`,
      `"Partiamo male. Molto male. Riproviamo da {m}, va'."`,
      `"Vogliamo essere seri? Perché questa cifra non lo è. {m}."`,
      `"Facciamo finta di non aver sentito. {m}, e ripartiamo."`,
    ],
  },
  rotturaInsulto: {
    vulcanico: [
      `"FUORI. E ringraziate che oggi sono di buon umore."`,
      `"Il tavolo è chiuso e pure il portone. Arrivederci mai."`,
      `"Ho perso mezz'ora di vita che nessuno mi ridarà. Via!"`,
    ],
    vecchioStampo: [
      `"Ci avete fatto perdere tempo, e il tempo è l'unica cosa che non perdono. Buona giornata."`,
      `"Qui finisce la cortesia. Il tavolo è chiuso."`,
      `"Tornate quando avrete imparato come si sta al mondo."`,
    ],
    squalo: [
      `"Con queste cifre non trattiamo: arrivederci."`,
      `"Il mio tempo costa più della vostra offerta. Chiudiamo qui."`,
      `"Ho smesso di ascoltare tre cifre fa. Fuori dal mio ufficio."`,
    ],
    diplomatico: [
      `"Ci avete fatto perdere tempo. Il tavolo è chiuso."`,
      `"Meglio fermarci prima di dire cose di cui pentirci. Arrivederci."`,
      `"Non ci sono le condizioni, ed è evidente. Buon proseguimento di mercato."`,
    ],
  },
  fuoriZona: {
    vulcanico: [
      `"La valutazione è {v} e con offerte così non si muove NIENTE. Restiamo a {m}."`,
      `"State girando intorno al nulla. {m}, e svegliatevi."`,
      `"Mi sta salendo il nervoso: la cifra è {m}, il resto è rumore."`,
      `"No, no e no. {m}. Tre lettere, una cifra."`,
    ],
    vecchioStampo: [
      `"La nostra parola è {m}, e la parola qui vale più dei contratti."`,
      `"Con queste proposte si resta fermi: {m}, come detto dal primo giorno."`,
      `"Il prezzo non cambia perché insistete: {m}. La pazienza, invece, scende."`,
      `"Vi ripeto {m} con la calma dei vecchi: è la stessa cifra di prima."`,
    ],
    squalo: [
      `"La nostra valutazione è {v} e non cambia con offerte così. Restiamo a {m}."`,
      `"Con queste cifre non ci muoviamo di un euro: {m}."`,
      `"Il mercato vi ride dietro: {p} vale {v}. La richiesta resta {m}."`,
      `"State negoziando con voi stessi. Io resto a {m} e mi godo lo spettacolo."`,
    ],
    diplomatico: [
      `"La nostra valutazione è {v} e non cambia con offerte così. Restiamo a {m}."`,
      `"Apprezzo lo sforzo, ma siamo distanti: {m} è il punto."`,
      `"Non ci siamo. La richiesta resta {m}: serve un passo vero da parte vostra."`,
      `"Capisco i vostri conti, ma i nostri dicono {m}."`,
    ],
  },
  rotturaFuori: {
    vulcanico: [
      `"Basta, mi avete stancato. Troppa distanza: il tavolo salta."`,
      `"Fine. Avete giocato al ribasso e avete perso il giocatore."`,
    ],
    vecchioStampo: [
      `"Troppa distanza, e troppo tempo perso. Meglio fermarci qui, da signori."`,
      `"Non era destino. Il ragazzo resta, e noi restiamo amici. Forse."`,
    ],
    squalo: [
      `"Troppa distanza, e troppo tempo perso. Meglio fermarci qui."`,
      `"Opportunità persa, per voi. Il prezzo che rifiutate oggi domani rimpiangerete."`,
    ],
    diplomatico: [
      `"Troppa distanza, e troppo tempo perso. Meglio fermarci qui."`,
      `"Le posizioni sono inconciliabili, inutile insistere. Chiudiamo."`,
    ],
  },
  concessioneCalda: {
    vulcanico: [
      `"Va bene, va bene: {m} e chiudiamo STASERA, prima che mi penta."`,
      `"{m}! Ultima parola vera. Datemi quella mano e finiamola."`,
      `"Mi state simpatici, è il mio punto debole: {m} e brindiamo."`,
    ],
    vecchioStampo: [
      `"Ci stiamo avvicinando: {m} e chiudiamo stasera, con una stretta di mano vera."`,
      `"{m}. Lo faccio per il ragazzo, che con voi giocherà. Non ditelo in giro."`,
      `"Sento che siete gente perbene: {m} e l'affare si fa."`,
    ],
    squalo: [
      `"Facciamo {m} e non se ne parla più."`,
      `"{m}: è matematica, non generosità. Chiudete ora."`,
      `"Vi concedo {m} perché il tempo è denaro, e ne stiamo bruciando troppo."`,
    ],
    diplomatico: [
      `"Ci stiamo avvicinando: {m} e chiudiamo stasera."`,
      `"Facciamo {m} e non se ne parla più."`,
      `"{m} mi sembra il punto d'incontro giusto: cogliamolo."`,
    ],
  },
  concessioneFredda: {
    vulcanico: [
      `"Scendo a {m} ma non chiedetemi di sorridere: la valutazione resta {v}."`,
      `"{m}. Contenti? Io no."`,
      `"Va bene {m}, ma solo perché voglio chiudere questa storia."`,
    ],
    vecchioStampo: [
      `"Scendo a {m} per buona volontà, ma la mia valutazione resta {v}."`,
      `"{m}: è già un passo verso di voi, e i passi qui si contano."`,
      `"Un gesto di apertura: {m}. Non scambiatelo per debolezza."`,
    ],
    squalo: [
      `"Scendo a {m}, ma la mia valutazione resta {v}."`,
      `"{m}: è già un passo verso di voi, non aspettatevi regali."`,
      `"Ritocco a {m}. Il prossimo passo è vostro, e dev'essere più lungo."`,
    ],
    diplomatico: [
      `"Scendo a {m}, ma la mia valutazione resta {v}."`,
      `"{m}: è già un passo verso di voi, non aspettatevi regali."`,
      `"Proviamo a {m}: dimostriamo entrambi di volere l'accordo."`,
    ],
  },
  ciPenso: {
    vulcanico: [
      `"Offerta seria, lo ammetto. Ma voglio sentire il mercato: {gg}, poi vi dico. E non chiamatemi prima!"`,
      `"Mh. Non dico no. {gg} per pensarci, e guai a chi mi mette fretta."`,
    ],
    vecchioStampo: [
      `"Offerta seria, ne prendo atto. Una notte di sonno non si nega a nessuna decisione: ci risentiamo tra {gg}."`,
      `"Le cose fatte bene chiedono tempo: {gg} e avrete la mia parola, quella definitiva."`,
    ],
    squalo: [
      `"Non dico no. Datemi {gg}: un presidente valuta TUTTE le offerte."`,
      `"Proposta interessante. {gg} per farla fruttare — pardon, per rifletterci."`,
    ],
    diplomatico: [
      `"Offerta seria, ne prendo atto. Ma voglio pensarci — e sentire cosa dice il mercato. Ci risentiamo tra {gg}."`,
      `"Non dico no. Datemi {gg}: un presidente valuta tutte le offerte."`,
    ],
  },
  malincuore: {
    vulcanico: [
      `Un pugno sul tavolo, poi la resa: "E va bene, {m}! Ma non chiamatelo affare, chiamatelo furto."`,
      `"{m}, maledizione. Portatevelo via prima che ci ripensi."`,
    ],
    vecchioStampo: [
      `Lungo silenzio, poi un sospiro: "E va bene. {m}, a malincuore. Trattatelo come si deve."`,
      `"{m}. Lo dico col cuore pesante: certe firme costano più dei soldi che portano."`,
    ],
    squalo: [
      `"E va bene: {m}. Non è la cifra che volevo, ma la liquidità ha le sue ragioni."`,
      `Un sospiro da ragioniere: "{m}. Chiudiamo e non pensiamoci più."`,
    ],
    diplomatico: [
      `Lungo silenzio, poi un sospiro: "E va bene. {m}, a malincuore."`,
      `"{m}. Avete vinto voi, stavolta. Firmiamo."`,
    ],
  },
  ultimatum: {
    vulcanico: [
      `"ULTIMA parola: {m}. Prendere o lasciare, e decidete in fretta."`,
      `"{m}. Lo dico una volta sola, poi il telefono lo stacco."`,
    ],
    vecchioStampo: [
      `"Ultima parola, e qui la parola è sacra: {m}. Prendere o lasciare."`,
      `"{m}: è l'ultima offerta di un uomo che non torna mai sui suoi passi."`,
    ],
    squalo: [
      `"Ultima parola: {m}. Prendere o lasciare."`,
      `"{m}, offerta finale. Tra un'ora la ritiro e il prezzo risale."`,
    ],
    diplomatico: [
      `"Ultima parola: {m}. Prendere o lasciare."`,
      `"Siamo arrivati al capolinea: {m}. Decidete voi come scendere."`,
    ],
  },
  rotturaUltimatum: {
    vulcanico: [
      `"Vi avevo AVVISATO. Il tavolo è chiuso, e stavolta per davvero."`,
      `"L'ultima parola era l'ultima. Fuori."`,
    ],
    vecchioStampo: [
      `"Vi avevo dato la mia ultima parola, e la parola non si rimangia. Il tavolo è chiuso."`,
      `"Peccato. Si chiude senza stretta di mano, e mi dispiace per il ragazzo."`,
    ],
    squalo: [
      `"Vi avevo dato l'ultima parola. Il tavolo è chiuso."`,
      `"Offerta ritirata. Il mercato ringrazia: rivenderemo meglio."`,
    ],
    diplomatico: [
      `"Vi avevo dato l'ultima parola. Il tavolo è chiuso."`,
      `"Avevamo fissato un limite ed è passato. Chiudiamo qui, senza rancore."`,
    ],
  },
  portaSbattuta: {
    vulcanico: [
      `"Sapete cosa? Ho cambiato idea: {p} resta QUI." Il presidente ribalta la sedia e sbatte la porta.`,
      `"Basta, mi avete fatto girare le scatole: {p} non si muove più!" La porta trema ancora.`,
    ],
    vecchioStampo: [
      `"Mi sono svegliato stamattina col pensiero: certe maglie non si vendono. {p} resta." Si alza e chiude la porta piano, che fa più paura.`,
      `"Ci ho ripensato: ai nipoti voglio raccontare che {p} ha chiuso la carriera qui." Fine della trattativa.`,
    ],
    squalo: [
      `"Ho fatto due conti: mi rende più lui in campo che i vostri soldi in banca. Addio."`,
      `"Cambio di strategia: {p} non è più sul mercato. Il mercato siete voi, e non pagate abbastanza."`,
    ],
    diplomatico: [
      `"Sapete cosa? Ho cambiato idea: {p} resta qui." Il presidente si alza e chiude il tavolo.`,
      `"Ci ho riflettuto meglio: non è il momento di vendere. Scusate il disturbo."`,
    ],
  },
  accordo: {
    vulcanico: [
      `"AFFARE FATTO! {m} e {p} è vostro. Ora convincete il ragazzo, e guai se me lo rovinate."`,
      `"{m}, stretta di mano e si chiude. Vi siete comprati un pezzo del mio cuore, sappiatelo."`,
    ],
    vecchioStampo: [
      `Stretta di mano lunga, occhi negli occhi: "{m} e {p} è vostro. Ora convincete il ragazzo."`,
      `"Affare fatto a {m}, parola data. Il resto è tra voi e il suo entourage."`,
    ],
    squalo: [
      `"Affare fatto a {m}. Il resto è tra voi e il suo entourage. È stato un piacere fare affari."`,
      `"{m}: firmiamo. Vi dirò, pensavo di spuntare di più."`,
    ],
    diplomatico: [
      `Stretta di mano: "{m} e {p} è vostro. Ora convincete il ragazzo."`,
      `"Affare fatto a {m}. Il resto è tra voi e il suo entourage."`,
    ],
  },
} satisfies Record<string, VoicePool>;

// Scene SENZA voce (contesto meccanico): pesca via hash, zero draw RNG.
export const PRES_PLAIN = {
  rivalePressa: [
    `"Il {rival} è a {m}: sotto quella cifra non c'è discussione."`,
    `"Ve lo ripeto volentieri: il {rival} ha già messo {m} sul tavolo. Superatelo o guardatelo giocare contro di voi."`,
    `"C'è una busta del {rival} qui davanti: dentro c'è {m}. La vostra dov'è?"`,
  ],
  rivaleRottura: [
    `"Ho di meglio sul tavolo. {p} va al {rival}."`,
    `"Tempo scaduto: il {rival} ha fatto sul serio, voi no. {p} parte."`,
    `"Avete temporeggiato troppo: {p} è del {rival}. Buon proseguimento."`,
  ],
  rivaleArriva: [
    `"Come temevate: il {rival} ha messo sul tavolo {m}. Se la vostra non sale, {p} va lì. La richiesta ora è {ask}."`,
    `"Novità dal mercato: {m} dal {rival}, nero su bianco. Ora la richiesta è {ask} — la fila si paga."`,
  ],
  rientroAccordo: [
    `"Ci ho pensato: nessuno ha offerto di più. {m} e {p} è vostro."`,
    `"Ho dormito poco e deciso tanto: va bene {m}. Chiudiamo prima che il mercato si svegli."`,
    `"La notte porta consiglio: la vostra offerta è la migliore. {m} e stretta di mano."`,
  ],
  rientroSconto: [
    `"Ci ho pensato. Scendo a {m}: ora tocca a voi fare sul serio."`,
    `"Riflessione fatta: {m}. È il mio passo, adesso voglio il vostro."`,
    `"Ho sentito il mercato: parla meno forte di quanto pensassi. {m}, e muovetevi."`,
  ],
  rosaPiena: [
    `"Abbiamo la rosa piena: solo contanti."`,
    `"Contropartite? Non saprei dove metterle: la rosa scoppia. Contanti."`,
  ],
  swapNo: [
    `"{sw}? No, grazie: non è quello che ci serve. Parliamo di cifre."`,
    `"Con rispetto per {sw}: non ci risolve nulla. Torniamo ai numeri."`,
    `"{sw} non rientra nei piani del mister. Contanti, piuttosto."`,
  ],
  swapSi: [
    `"{sw} ci interessa, non lo nego. Ve lo valutiamo {m} dentro l'affare — il resto in contanti."`,
    `"Il mister stravede per {sw}: dentro l'affare vale {m}. Sul resto, contanti veri."`,
    `"{sw} è un nome che ci piace: {m} di valutazione dentro il pacchetto. Proseguiamo."`,
  ],
  recompraPretesa: [
    `"A una condizione, non negoziabile: RECOMPRA a {m} entro {n} anni. Ai talenti teniamo la porta aperta."`,
    `"Si firma solo con la recompra: {m} entro {n} anni. Se esplode, torna a casa."`,
  ],
  recompraOk: [
    `"Una recompra a {m} entro {n} anni? Questo cambia il discorso: scendiamo a {ask}."`,
    `"La recompra è musica: {m} entro {n} anni e la richiesta scende a {ask}."`,
  ],
  prestitoOk: [
    `"Ce lo lasciate un anno? Così non smontiamo la squadra a metà corsa. Va bene: {m}."`,
    `"Un anno ancora con noi? Il mister vi ringrazia: si scende a {m}."`,
  ],
  rateNo: [
    `"Rate? Qui servono CONTANTI, e subito. Tutto alla firma o niente."`,
    `"La banca bussa ogni lunedì: contanti alla firma, o niente affare."`,
  ],
  rateSi: [
    `"{n} rate annuali si può fare, ma il prezzo sale un filo: {m}."`,
    `"Dilazionare costa: con {n} rate siamo a {m}. La finanza non fa sconti."`,
  ],
  rateReset: [
    `"Tutto alla firma? Perfetto: si torna a {m}."`,
    `"Contanti subito? Parole sante: {m}."`,
  ],
} as const;

// ═════════════════════════════ IL PROCURATORE ═════════════════════════════

export const AGENT = {
  ingaggioApertura: {
    squalo: [
      `"Parliamo di ingaggio: il mio assistito vale {m}, e lo sapete bene."`,
      `"Veniamo ai numeri veri: {m}. E vi avviso, ho il telefono che squilla."`,
      `"{m}. È la cifra da cui non si scende, solo da cui si sale."`,
    ],
    paterno: [
      `"Parliamo di ingaggio: per il ragazzo chiedo {m}. Non per avidità — per il suo futuro."`,
      `"Il ragazzo si trasferisce, cambia vita: {m} è il minimo per farlo sereno."`,
      `"{m}: è quello che serve alla sua famiglia per dire sì col sorriso."`,
    ],
    ragioniere: [
      `"Veniamo al contratto: la richiesta è {m}, in linea col percentile di mercato del ruolo."`,
      `"I numeri dicono {m}: media di fascia, età, minutaggio. Tutto documentato."`,
      `"{m} lordi annui. Ho qui il prospetto, se volete verificarlo voce per voce."`,
    ],
    selfmade: [
      `"Parlo per me: voglio {m}. Niente giri di parole, mi rappresento da solo."`,
      `"La mia richiesta è {m}. Semplice, diretta, come gioco io."`,
    ],
  },
  ingaggioFuori: {
    squalo: [
      `"Così non ci siamo proprio. La richiesta resta {m}, e non è tattica."`,
      `"State scherzando? {m}, o il mio telefono inizia a comporre altri numeri."`,
      `"Offerte così le cestino prima di colazione. {m}."`,
    ],
    paterno: [
      `"Così il ragazzo si sentirebbe poco voluto, e io pure. La richiesta resta {m}."`,
      `"Non fategli questo torto: {m} è una questione di considerazione, non di soldi."`,
      `"Vi prego, non roviniamo tutto: {m}, ed è già un prezzo d'affetto."`,
    ],
    ragioniere: [
      `"La proposta è fuori banda di mercato: la richiesta resta {m}, come da prospetto."`,
      `"Sotto la mediana di ruolo non si firma: {m}."`,
      `"Ricalcolo fatto: la vostra offerta non regge il confronto coi pari fascia. {m}."`,
    ],
    selfmade: [
      `"No. Io in campo do tutto, voi sul contratto no. {m}."`,
      `"Mi rispetto abbastanza da dire no: {m} o niente."`,
    ],
  },
  ingaggioConcessione: {
    squalo: [
      `"Scendiamo a {m}, ma è l'ultima parola."`,
      `"{m}. Lo faccio per chiudere, non per debolezza."`,
      `"Va bene, {m}: considerelo il mio regalo di benvenuto."`,
    ],
    paterno: [
      `"Il ragazzo si convince con {m}: vuole venire, aiutatemi ad accontentarlo."`,
      `"{m} e il ragazzo firma col sorriso. Ve lo chiedo da padre, più che da agente."`,
      `"Facciamo {m}: la voglia di vestire la vostra maglia vale lo sconto."`,
    ],
    ragioniere: [
      `"Rivisto il prospetto: {m} è accettabile, con i bonus a compensare."`,
      `"{m}: arrotondiamo per difetto e chiudiamo la pratica."`,
      `"Posso giustificare {m} in sede di commissione. Non un euro sotto."`,
    ],
    selfmade: [
      `"Va bene {m}. Mi fido: non deludetemi."`,
      `"{m} e ci stringiamo la mano. Senza carte bollate tra noi."`,
    ],
  },
  ingaggioUltimatum: {
    squalo: [
      `"Ultima parola del mio assistito: {m}. Poi salutiamo."`,
      `"{m}, offerta finale. Alla prossima telefonata rispondo a un altro club."`,
    ],
    paterno: [
      `"Ultima parola, e mi costa dirla: {m}. Oltre non posso accompagnarvi."`,
      `"{m}: è l'ultimo ponte che costruisco tra voi e il ragazzo."`,
    ],
    ragioniere: [
      `"Cifra di chiusura: {m}. Sotto, il dossier si archivia."`,
      `"{m}: ultima riga del prospetto. Prendere o archiviare."`,
    ],
    selfmade: [`"Ultima parola, la mia: {m}. Poi vado dove mi vogliono davvero."`],
  },
  ingaggioRottura: {
    squalo: [
      `"Le strade si separano qui: troppa distanza sull'ingaggio."`,
      `"Non siete seri. Il mio assistito merita di più: trattativa chiusa."`,
      `"Peccato: avevate il giocatore, vi è mancato il coraggio. Addio."`,
    ],
    paterno: [
      `"Mi dispiace davvero: il ragazzo ci sperava. Ma così non posso firmare per lui."`,
      `"Le strade si separano, e mi si stringe il cuore. Trattativa chiusa."`,
    ],
    ragioniere: [
      `"Il delta è irriducibile: pratica chiusa. Restiamo in contatto per il futuro."`,
      `"Numeri incompatibili: archivio il dossier. Buon mercato."`,
    ],
    selfmade: [`"Ho capito quanto valgo per voi: poco. Si chiude qui."`],
  },
  ingaggioAccordo: {
    squalo: [
      `"Affare fatto: {m}."`,
      `"{m}: firmiamo. Avete preso un campione, trattatelo da campione."`,
    ],
    paterno: [
      `"Affare fatto: {m}. Abbiatene cura, ve lo affido."`,
      `"{m} e il ragazzo è vostro. Fatelo crescere come merita."`,
    ],
    ragioniere: [
      `"Affare fatto: {m}. Invio il contratto in giornata, clausole standard."`,
      `"{m}: quadra tutto. Procedo con le firme digitali."`,
    ],
    selfmade: [`"Affare fatto: {m}. Ci vediamo al campo."`],
  },
  piazzaNo: {
    squalo: [
      `"Il mio assistito non ritiene la vostra piazza all'altezza: non se ne fa nulla."`,
      `"Ragazzi, siamo onesti: lui punta più in alto. Niente da fare."`,
    ],
    paterno: [
      `"Ci ho parlato a lungo: il ragazzo non se la sente, la piazza non lo convince. Mi spiace davvero."`,
      `"Non è pronto per questo salto — o il salto non è quello giusto. Non se ne fa nulla."`,
    ],
    ragioniere: [
      `"Valutazione del dossier-piazza negativa: il giocatore declina. Pratica chiusa."`,
    ],
    selfmade: [`"Ve lo dico in faccia, come gioco: la vostra piazza non mi convince. No."`],
  },
} satisfies Record<string, AgentPool>;

// ═════════════════════════════ I RINNOVI ═════════════════════════════

export const RENEWAL_AGENT = {
  rilancio: {
    squalo: [
      `"Non basta. Ci vediamo a {m} e ne parliamo{anni}."`,
      `"Il mercato per lui è caldo: {m}{anni}, o ascolto chi chiama."`,
      `"{m}{anni}. E sbrigatevi: la riconoscenza ha una scadenza."`,
    ],
    paterno: [
      `"Il ragazzo qui sta bene, ma merita {m}{anni}. Fatelo sentire importante."`,
      `"Non basta ancora: {m}{anni}. Non per i soldi — per il segnale."`,
      `"Vi vuole bene, e io voglio bene a lui: {m}{anni} e si firma."`,
    ],
    ragioniere: [
      `"Il benchmark di ruolo dice {m}{anni}. Adeguatevi e chiudiamo."`,
      `"Non basta: {m}{anni}, come da tabelle. I numeri non hanno sentimenti."`,
    ],
    selfmade: [
      `"Non basta. Voglio {m}{anni}: so quanto do a questa squadra."`,
      `"{m}{anni}. Me lo sono guadagnato sul campo, giornata dopo giornata."`,
    ],
  },
  addio: {
    squalo: [
      `"Abbiamo deciso: {p} arriverà a scadenza e sceglierà altrove. Grazie di tutto."`,
      `"Il futuro è altrove, ed è un futuro più ricco. Si va a scadenza."`,
    ],
    paterno: [
      `"Mi spiace dirlo: {p} ha bisogno di un'altra storia. Andrà a scadenza, da signore."`,
      `"Il ciclo è finito, e va accettato: {p} saluterà a fine contratto. Con gratitudine."`,
    ],
    ragioniere: [
      `"Decisione presa: scadenza naturale e parametro zero. Niente di personale, solo numeri."`,
    ],
    selfmade: [
      `"Ho deciso da solo, come sempre: arrivo a scadenza e cambio aria. Grazie di tutto."`,
    ],
  },
} satisfies Record<string, AgentPool>;

export const RENEWAL_PLAIN = {
  stallo: [
    `"Mi prendo qualche settimana: ci sono altri club alla porta e sarebbe sciocco non ascoltarli. Ci risentiamo."`,
    `"Congeliamo tutto: voglio vedere come finisce la stagione, e chi altro bussa."`,
  ],
  rotturaTavolo: [
    `Il tavolo salta: l'entourage non risponderà per {n} giornate.`,
    `Porte chiuse: l'entourage si fa risentire tra {n} giornate, forse.`,
  ],
} as const;

/** La voce dell'ALLENATORE all'apertura del rinnovo (via hash, zero draw). */
export const COACH_RENEWAL = {
  titolare: [
    `Il mister è passato in sede: "Per me si fa, e in fretta: {p} è l'ossatura di questa squadra."`,
    `Il tuo allenatore, lapidario: "Senza {p} cambio modulo. Decidete voi quanto vi costa."`,
    `Dal campo il mister fa sapere: "{p} titolare lo è adesso e lo sarà domani: trattatelo bene."`,
  ],
  gregario: [
    `Il mister, interpellato: "{p} è utile alla causa, ma senza follie: lo spogliatoio guarda i numeri di tutti."`,
    `Il tuo allenatore alza le spalle: "Se resta sono contento, se parte mi adatto. Fate i conti giusti."`,
    `Dal campo: "{p} dà equilibrio, non è una bandiera. Rinnovo sì, ma con misura."`,
  ],
  giovane: [
    `Il mister ci tiene: "Su {p} costruirei: blindatelo ora che costa ragionevole."`,
    `Il tuo allenatore: "Il ragazzo ha fame. Dategli un contratto che lo tenga affamato ma sereno."`,
    `Dal campo: "{p} tra due anni vale il doppio: il rinnovo giusto è quello firmato ieri."`,
  ],
} as const;
