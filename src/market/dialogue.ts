/**
 * IL COPIONE (MODULE_MARKET §8-quater, richiesta utente): la banca delle battute
 * dei tavoli di trattativa, organizzata per SCENA × VOCE, scritta a mano — così
 * i dialoghi restano in locale, vari e deterministici, senza alcuna AI.
 *
 * Voci DERIVATE (mai memorizzate): il presidente dalla personalità vera
 * (coerente col "vecchio stampo" delle call), il procuratore dall'hash
 * dell'agenzia. Segnaposto: {p}=giocatore, {m}=cifra principale, {v}=valutazione,
 * {club}=controparte, {rival}, {gg}=giorni, {n}=numero generico,
 * {opt}=coda opzionale già formattata (es. " + riscatto a 3.2M", o vuota).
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
  // GALATEO (richiesta utente): la chiamata A FREDDO, senza annunciarsi.
  aFreddo: {
    vulcanico: [
      `"Chi vi ha dato questo numero? Avete trenta secondi prima che riattacchi."`,
      `"Si chiama così, adesso? Senza nemmeno un appuntamento? Parlate, e che sia buono."`,
      `"Io a quest'ora guardo gli allenamenti. Sbrigatevi."`,
    ],
    vecchioStampo: [
      `"Di solito chi vuole qualcosa da me si annuncia. Farò un'eccezione, ma non è un bel biglietto da visita."`,
      `"Mio padre riceveva solo su appuntamento. Io sono più moderno, ma non troppo: ascolto, e basta."`,
    ],
    squalo: [
      `"Niente convenevoli? Perfetto, li detesto. Il prezzo è l'unica lingua che parlo."`,
      `"Dritti al punto, senza calendario: mi piacete già. Sentiamo la cifra."`,
      `"Una chiamata a freddo vale quanto una calda, se dentro ci sono abbastanza zeri."`,
    ],
    diplomatico: [
      `"Oh. Non vi aspettavo — di solito queste cose si fissano. Ma prego, ditemi pure."`,
      `"Un po' irrituale, come approccio. Sorvoliamo: vi ascolto."`,
    ],
  },
  // LE CONTROMOSSE (richiesta utente): il presidente usa i TUOI strumenti.
  chiedeContropartita: {
    vulcanico: [
      `"I soldi non mi bastano, e lo sapete. Ma il vostro {sw}... quello sì. Mettetelo nel pacchetto a {m} e si ragiona."`,
      `"Volete {p}? Allora io voglio {sw}. Dentro l'affare a {m}, o continuate a parlare col vento."`,
    ],
    vecchioStampo: [
      `"Il mister mi tormenta da mesi: gli serve uno come il vostro {sw}. Mettetelo dentro — ve lo riconosco {m} — e la strada si spiana."`,
      `"Facciamo alla vecchia maniera: un po' di contanti e un giocatore vero. {sw}, a {m} dentro il pacchetto."`,
    ],
    squalo: [
      `"Vi faccio io una proposta: il vostro {sw} dentro l'affare, valutato {m}. Le operazioni migliori sono quelle dove tutti perdono qualcosa."`,
      `"Ho studiato la vostra rosa: {sw} è sottovalutato da voi e servirebbe a me. {m} dentro il pacchetto, e il tavolo cambia faccia."`,
    ],
    diplomatico: [
      `"Posso permettermi una proposta? Il vostro {sw} ci completerebbe: dentro l'affare a {m}, e troviamo l'accordo prima."`,
      `"C'è un modo per avvicinarci: {sw}. Ve lo valuto {m} nel pacchetto, se la cosa non vi dispiace."`,
    ],
  },
  contropartitaOk: {
    vulcanico: [
      `"ORA sì che si parla! {sw} da noi e il resto in contanti. Vedete che quando volete sapete trattare?"`,
      `"{sw} in squadra mia. Bene. Benissimo. Il tavolo ora mi piace molto di più."`,
    ],
    vecchioStampo: [
      `"Avete capito lo spirito: {sw} vestirà la nostra maglia e io me ne ricorderò. Proseguiamo con più calma."`,
      `"Così si fa, tra società serie. {sw} da noi, e il discorso si fa in discesa."`,
    ],
    squalo: [
      `"Operazione intelligente: {sw} a {m} dentro il pacchetto. Il resto, contanti veri."`,
      `"Affare strutturato come piace a me. {sw} è nostro, parliamo del saldo."`,
    ],
    diplomatico: [
      `"Vi ringrazio: {sw} ci serviva davvero. Vedrete che ora ci avviciniamo in fretta."`,
      `"Ottimo. Con {sw} dentro, la distanza si accorcia parecchio."`,
    ],
  },
  bundleOffre: {
    vulcanico: [
      `"Vi faccio un regalo che non merito di fare: prendetevi anche il mio {sw}, {m} e ve lo porto io in macchina. E su {p} divento più morbido."`,
      `"Ho uno spogliatoio pieno! Portatevi via anche {sw} per {m} e vedrete che su {p} ci mettiamo d'accordo."`,
    ],
    vecchioStampo: [
      `"C'è un ragazzo che qui non trova più spazio e mi spiace vederlo in tribuna: {sw}. Prendetelo per {m}, e su {p} vi vengo incontro."`,
      `"Vi propongo una cosa da gentiluomini: {sw} nel pacchetto a {m} — da voi giocherebbe — e il prezzo di {p} si addolcisce."`,
    ],
    squalo: [
      `"Occasione nell'occasione: {sw} a {m} dentro l'operazione. Due cartellini, un bonifico, e su {p} scendo. Fate i conti."`,
      `"Il mio {sw} vi costerebbe il doppio a gennaio. Oggi: {m} nel pacchetto, e la richiesta su {p} cala."`,
    ],
    diplomatico: [
      `"Un'idea per avvicinarci: vi cedo anche {sw} per {m} — da noi è chiuso, da voi no — e su {p} trovo margine."`,
      `"Se vi può interessare, {sw} è in uscita: {m} nel pacchetto e il discorso su {p} si alleggerisce."`,
    ],
  },
  // PRESTITI (Fase 2): la risposta alla richiesta di prestito di un giovane.
  prestitoSi: {
    vulcanico: [
      `"In prestito? E va bene, ma trattatemelo come un figlio: canone {m}{opt}. Se me lo rovinate vengo a riprendermelo di notte."`,
      `"Il ragazzo deve giocare, su questo avete ragione. {m} di canone{opt}, e guai a farlo marcire in panchina."`,
    ],
    vecchioStampo: [
      `"Un anno a farsi le ossa da voi può valere più di dieci allenamenti qui. {m} di canone{opt} — e mi raccomando, fatelo crescere."`,
      `"Ai miei tempi si chiamava gavetta. Va bene: {m}{opt}, e lo rivoglio uomo."`,
    ],
    squalo: [
      `"Il prestito è un investimento: {m} di canone{opt}, e se gioca il suo valore sale — per ME. Affare fatto."`,
      `"Mi piace: voi lo fate giocare, io incasso {m}{opt} e il cartellino ingrassa. Firmiamo."`,
    ],
    diplomatico: [
      `"Mi sembra la soluzione giusta per tutti: {m} di canone{opt}. Al ragazzo serve il campo."`,
      `"Proposta sensata. {m}{opt}, e sentiamoci a fine stagione."`,
    ],
  },
  prestitoNo: {
    vulcanico: [
      `"In PRESTITO? {p} mi serve QUI, altroché. O lo comprate o niente."`,
      `"Non presto niente a nessuno, figuriamoci {p}. Cifre vere o arrivederci."`,
    ],
    vecchioStampo: [
      `"{p} fa parte del progetto: qui gioca, qui cresce. Il prestito non se ne parla."`,
      `"Lo capisco, ma no: {p} resta dov'è. Se volete parliamo di una cessione vera."`,
    ],
    squalo: [
      `"Il prestito di {p} non mi rende: o cassa vera o il ragazzo resta a produrre valore qui."`,
      `"Prestito? Il mio commercialista riderebbe. {p} si vende, non si presta."`,
    ],
    diplomatico: [
      `"Temo di no: {p} rientra nei piani del mister per quest'anno. Una cessione, semmai."`,
      `"Non è il profilo che prestiamo volentieri, mi spiace. Parliamo d'altro."`,
    ],
  },
  // La TERZA contromossa: "fammi crescere il tuo giovane un anno".
  chiedePrestitoGiovane: {
    vulcanico: [
      `"Facciamo così: su {p} posso scendere, MA voglio il vostro ragazzo, {sw}, qui da me un anno. Da noi gioca, da voi fa muffa."`,
      `"Vi serve {p}? A me serve gioventù: {sw} in prestito secco fino a giugno, e il prezzo si addolcisce."`,
    ],
    vecchioStampo: [
      `"Vi propongo un patto all'antica: {sw} viene a farsi le ossa da noi per una stagione — ve lo restituisco cresciuto — e su {p} vi vengo incontro."`,
      `"Il vostro {sw} ha stoffa e da voi non gioca. Lasciatemelo un anno, e su {p} troviamo la quadra."`,
    ],
    squalo: [
      `"Operazione a tre punte: voi prendete {p}, io prendo {sw} in prestito per la stagione, e la richiesta scende. Tutti guadagnano, soprattutto io."`,
      `"Il vostro {sw} da me gioca trenta partite e raddoppia di valore — valore VOSTRO. In cambio, su {p} faccio un prezzo."`,
    ],
    diplomatico: [
      `"Un'idea che aiuterebbe entrambi: {sw} in prestito da noi per un anno — minuti veri, ve lo curiamo — e su {p} trovo margine."`,
      `"Se {sw} venisse a giocare da noi una stagione, su {p} potrei ragionare con più generosità."`,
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
  // GALATEO: il vecchio stampo che NON risponde alla chiamata a freddo.
  freddoNo: [
    `Il centralino del {club} vi lascia in attesa venti minuti, poi la segretaria: "Il presidente riceve solo su appuntamento."`,
    `"Il presidente non risponde ai numeri che non conosce" — e la linea cade. Fatevi annunciare, o presentatevi in sede.`,
    `Squilla a vuoto. Più tardi un messaggio della segreteria: "Per {p} si viene di persona, o con un appuntamento."`,
  ],
  // Le contromosse rifiutate dall'utente.
  contropartitaRifiutata: [
    `"{sw} non si tocca, eh? Peccato. Allora servono più contanti, e più pazienza."`,
    `"Capisco, ognuno tiene ai suoi. Ma il tavolo torna in salita."`,
    `"Come volete. Era la strada più corta, ne resta una più ripida."`,
  ],
  bundleNo: [
    `"Non lo volete? Pazienza, resterà a far panchina da me. Torniamo a {p}."`,
    `"Offerta ritirata, non si ripete. Dove eravamo?"`,
  ],
  bundleOk: [
    `"Affare nell'affare: {sw} è vostro per {m}. E su {p}, come promesso, scendo: {ask}."`,
    `"{sw} viaggia con {p}: {m} per lui, e la richiesta scende a {ask}. Due firme, una cena."`,
  ],
  // Prestiti (Fase 2): le risposte al patto sul giovane.
  prestitoGiovaneOk: [
    `"{sw} da noi un anno: ve lo curo io, parola. E su {p} la richiesta scende a {ask}."`,
    `"Affare all'antica: {sw} gioca qui fino a giugno e {p} vi costa {ask}. Stretta di mano."`,
  ],
  prestitoGiovaneNo: [
    `"Ve lo tenete in panchina? Contenti voi. Ma su {p} torno rigido."`,
    `"Peccato: avrebbe giocato ogni domenica. Il prezzo resta quello pieno."`,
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
  // LA SPINTA (richiesta utente): il giocatore fa sapere se vuole venire o no.
  spingeSi: {
    squalo: [
      `"Confidenza da amico: {p} ha già chiesto di voi. Il presidente lo sa, e trema. Usatelo."`,
      `"Il mio assistito spinge per questa destinazione. Il che, al tavolo, vale oro: il club non può tenerlo controvoglia."`,
    ],
    paterno: [
      `"Ve lo dico col cuore: il ragazzo sogna questa maglia. Mi ha chiamato lui, non io."`,
      `"{p} mi ha detto: 'portami lì'. Quando un ragazzo vuole una cosa così, il club lo asseconda."`,
    ],
    ragioniere: [
      `"Nota a margine: il giocatore ha espresso formale gradimento per la destinazione. Il dato è noto alla controparte."`,
    ],
    selfmade: [
      `"Ve lo dico io, senza giri: VOGLIO venire. E quando voglio una cosa, il mio presidente lo sa."`,
    ],
  },
  spingeNo: {
    squalo: [
      `"Devo essere onesto: {p} non è entusiasta della destinazione. Il suo club lo sa, e farà il prezzo di chi non ha fretta."`,
      `"Il mio assistito ha altre preferenze. Potete trattare lo stesso, ma remate controcorrente."`,
    ],
    paterno: [
      `"Il ragazzo è legato a quella piazza, ve lo dico subito: strapparlo costerà il doppio della fatica."`,
      `"Non vi illudo: {p} lì sta bene. Il presidente lo sa e si farà pagare la serenità."`,
    ],
    ragioniere: [
      `"Il dossier segnala scarso gradimento della destinazione. Prevedibile irrigidimento della controparte."`,
    ],
    selfmade: [
      `"Parlo chiaro perché gioco chiaro: non è il mio sogno, venire da voi. Poi i soldi parlano, eh."`,
    ],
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
