/**
 * Copernic AI — Base de Données Phonétique, Diction & Accent Anglais
 *
 * Contient :
 * 1. Une base structurée de mots irréguliers français, termes techniques IA/Dev,
 *    acronymes, extensions de fichiers, abréviations, unités et correspondances IPA.
 * 2. Des règles de prononciation adaptées selon le moteur vocal :
 *    - Voix française (Windows SAPI5 / Navigateur fr-FR) : `phoneticFr`
 *    - Voix anglaise lisant du français hors-ligne (`en-GB`) : `phoneticEn`
 *    - TTS Neural Gemini avec accent anglais (`forNeuralEnglishAccent`) : termes tech,
 *      acronymes, unités, heures, versions, mots irréguliers pièges + entrées personnalisées.
 * 3. Support complet des entrées personnalisées ajoutées par l'utilisateur (`backend/data/phonetic_lexicon.json`).
 */

export type AccentMode = 'english' | 'native';

export type PhoneticCategory =
  | 'french_irregular'
  | 'tech_ai'
  | 'acronyms'
  | 'units_symbols'
  | 'abbreviations'
  | 'english_irregular'
  | 'custom';

export interface PhoneticEntry {
  id: string;
  word: string;
  pattern: string;
  phoneticFr: string;
  phoneticEn: string;
  ipa: string;
  category: PhoneticCategory;
  lang: 'fr' | 'en' | 'both';
  notes?: string;
  enabled: boolean;
}

export interface SpeechPrepOptions {
  forNeuralEnglishAccent?: boolean;
  forEnglishVoiceReadingFrench?: boolean;
  customEntries?: PhoneticEntry[];
}

function e(
  id: string,
  word: string,
  pattern: string,
  phoneticFr: string,
  phoneticEn: string,
  ipa: string,
  category: PhoneticCategory,
  lang: 'fr' | 'en' | 'both' = 'fr',
  notes?: string,
): PhoneticEntry {
  return { id, word, pattern, phoneticFr, phoneticEn, ipa, category, lang, notes, enabled: true };
}

export const DEFAULT_PHONETIC_DATABASE: PhoneticEntry[] = [
  // === 1. Mots français irréguliers & pièges orthographiques (lettres muettes, -ch-=/k/, œ, -gn-, etc.) ===
  e('fr-oignon', 'oignon', '\\boignons?\\b', 'ognon', 'ohn-yohn', '/ɔ.ɲɔ̃/', 'french_irregular', 'fr', 'Le i est muet'),
  e('fr-messieurs', 'messieurs', '\\bmessieurs\\b', 'méssieu', 'may-syuh', '/me.sjø/', 'french_irregular', 'fr', 'Le r final est muet'),
  e('fr-monsieur', 'monsieur', '\\bmonsieur\\b', 'meussieu', 'muh-syuh', '/mə.sjø/', 'french_irregular', 'fr', 'On prononce meu-sieu'),
  e('fr-femme', 'femme', '\\bfemmes?\\b', 'fame', 'fahm', '/fam/', 'french_irregular', 'fr', 'Le e se prononce a'),
  e('fr-aout', 'août', '\\baoût\\b', 'oût', 'oot', '/u(t)/', 'french_irregular', 'fr', 'Le a est muet'),
  e('fr-accueil', 'accueil', '\\baccueils?\\b', 'akeuil', 'ah-kuhy', '/a.kœj/', 'french_irregular', 'fr'),
  e('fr-orgueil', 'orgueil', '\\borgueils?\\b', 'orgueil', 'or-guhy', '/ɔʁ.ɡœj/', 'french_irregular', 'fr'),
  e('fr-recueil', 'recueil', '\\brecueils?\\b', 'rekeuil', 'ruh-kuhy', '/ʁə.kœj/', 'french_irregular', 'fr'),
  e('fr-ecureuil', 'écureuil', '\\bécureuils?\\b', 'ékureuil', 'ay-koo-ruhy', '/e.ky.ʁœj/', 'french_irregular', 'fr'),
  e('fr-cercueil', 'cercueil', '\\bcercueils?\\b', 'cèrkeuil', 'sair-kuhy', '/sɛʁ.kœj/', 'french_irregular', 'fr'),
  e('fr-oeil', 'œil', '\\b(?:oeil|œil)\\b', 'euil', 'uhy', '/œj/', 'french_irregular', 'fr'),
  e('fr-yeux', 'yeux', '\\byeux\\b', 'yeu', 'yuh', '/jø/', 'french_irregular', 'fr'),
  e('fr-oeufs', 'œufs', '\\b(?:oeufs|œufs)\\b', 'eu', 'uh', '/ø/', 'french_irregular', 'fr', 'Au pluriel, f et s sont muets'),
  e('fr-oeuf', 'œuf', '\\b(?:oeuf|œuf)\\b', 'euf', 'uhf', '/œf/', 'french_irregular', 'fr'),
  e('fr-boeufs', 'bœufs', '\\b(?:boeufs|bœufs)\\b', 'beu', 'buh', '/bø/', 'french_irregular', 'fr', 'Au pluriel, f et s sont muets'),
  e('fr-boeuf', 'bœuf', '\\b(?:boeuf|bœuf)\\b', 'beuf', 'buhf', '/bœf/', 'french_irregular', 'fr'),
  e('fr-coeur', 'cœur', '\\b(?:coeurs?|cœurs?)\\b', 'keur', 'kur', '/kœʁ/', 'french_irregular', 'fr'),
  e('fr-choeur', 'chœur', '\\b(?:choeurs?|chœurs?)\\b', 'keur', 'kur', '/kœʁ/', 'french_irregular', 'fr'),
  e('fr-noeud', 'nœud', '\\b(?:noeuds?|nœuds?)\\b', 'neu', 'nuh', '/nø/', 'french_irregular', 'fr'),
  e('fr-voeu', 'vœu', '\\b(?:voeux|vœux|voeu|vœu)\\b', 'veu', 'vuh', '/vø/', 'french_irregular', 'fr'),
  e('fr-soeur', 'sœur', '\\b(?:soeurs?|sœurs?)\\b', 'seur', 'sur', '/sœʁ/', 'french_irregular', 'fr'),
  e('fr-paon', 'paon', '\\bpaons?\\b', 'pan', 'pahn', '/pɑ̃/', 'french_irregular', 'fr', 'Se lit pan'),
  e('fr-faon', 'faon', '\\bfaons?\\b', 'fan', 'fahn', '/fɑ̃/', 'french_irregular', 'fr'),
  e('fr-taon', 'taon', '\\btaons?\\b', 'ton', 'tohn', '/tɔ̃/', 'french_irregular', 'fr'),
  e('fr-saoul', 'saoul', '\\b(?:saouls?|soûls?)\\b', 'sou', 'soo', '/su/', 'french_irregular', 'fr'),
  e('fr-poele', 'poêle', '\\bpoêles?\\b', 'pouale', 'pwahl', '/pwal/', 'french_irregular', 'fr'),
  e('fr-moelle', 'moelle', '\\bmoelles?\\b', 'mouale', 'mwahl', '/mwal/', 'french_irregular', 'fr'),
  e('fr-aiguille', 'aiguille', '\\baiguilles?\\b', 'éguille', 'eh-gweey', '/e.ɡɥij/', 'french_irregular', 'fr', 'On prononce le u'),
  e('fr-aiguiser', 'aiguiser', '\\baiguiser\\b', 'éguizé', 'eh-gwee-zay', '/e.ɡɥi.ze/', 'french_irregular', 'fr'),
  e('fr-pays', 'pays', '\\bpays\\b', 'pé-i', 'pay-ee', '/pe.i/', 'french_irregular', 'fr'),
  e('fr-paysage', 'paysage', '\\bpaysages?\\b', 'pé-izage', 'pay-ee-zahzh', '/pe.i.zaʒ/', 'french_irregular', 'fr'),
  e('fr-paysan', 'paysan', '\\bpaysans?\\b', 'pé-izan', 'pay-ee-zahn', '/pe.i.zɑ̃/', 'french_irregular', 'fr'),
  e('fr-abbaye', 'abbaye', '\\babbayes?\\b', 'abé-i', 'ah-bay-ee', '/a.be.i/', 'french_irregular', 'fr'),
  e('fr-asthme', 'asthme', '\\basthme\\b', 'asme', 'ahsm', '/asm/', 'french_irregular', 'fr', 'th muet'),
  e('fr-isthme', 'isthme', '\\bisthme\\b', 'isme', 'eesm', '/ism/', 'french_irregular', 'fr'),
  e('fr-bapteme', 'baptême', '\\bbaptêmes?\\b', 'batême', 'bah-tem', '/ba.tɛm/', 'french_irregular', 'fr', 'p muet'),
  e('fr-baptiser', 'baptiser', '\\bbaptiser\\b', 'batiser', 'bah-tee-zay', '/ba.ti.ze/', 'french_irregular', 'fr'),
  e('fr-sculpteur', 'sculpteur', '\\bsculpteurs?\\b', 'sculteur', 'skool-tur', '/skyl.tœʁ/', 'french_irregular', 'fr', 'p muet'),
  e('fr-sculpture', 'sculpture', '\\bsculptures?\\b', 'sculture', 'skool-toor', '/skyl.tyʁ/', 'french_irregular', 'fr'),
  e('fr-compte', 'compte', '\\bcomptes?\\b', 'conte', 'kohnt', '/kɔ̃t/', 'french_irregular', 'fr', 'p muet'),
  e('fr-compter', 'compter', '\\bcompter\\b', 'conté', 'kohn-tay', '/kɔ̃.te/', 'french_irregular', 'fr'),
  e('fr-prompt', 'prompt', '\\bprompts?\\b', 'pron', 'prohn', '/pʁɔ̃/', 'french_irregular', 'fr'),
  e('fr-dompter', 'dompter', '\\bdompter\\b', 'donté', 'dohn-tay', '/dɔ̃.te/', 'french_irregular', 'fr'),
  e('fr-automne', 'automne', '\\bautomne\\b', 'autone', 'oh-tohn', '/o.tɔn/', 'french_irregular', 'fr', 'm muet'),
  e('fr-condamner', 'condamner', '\\bcondamner\\b', 'condaner', 'kohn-dah-nay', '/kɔ̃.da.ne/', 'french_irregular', 'fr', 'm muet'),
  e('fr-solennel', 'solennel', '\\bsolennelle?s?\\b', 'solanel', 'soh-lah-nel', '/sɔ.la.nɛl/', 'french_irregular', 'fr'),
  e('fr-indemnite', 'indemnité', '\\bindemnit[eé]s?\\b', 'indamnité', 'an-dahm-nee-tay', '/ɛ̃.dam.ni.te/', 'french_irregular', 'fr'),
  e('fr-secondaire', 'secondaire', '\\bsecondaires?\\b', 'segondaire', 'suh-gohn-dair', '/sə.ɡɔ̃.dɛʁ/', 'french_irregular', 'fr', 'c se lit g'),
  e('fr-seconde', 'seconde', '\\bsecondes?\\b', 'segonde', 'suh-gohnd', '/sə.ɡɔ̃d/', 'french_irregular', 'fr'),
  e('fr-second', 'second', '\\bseconds?\\b', 'segond', 'suh-gohn', '/sə.ɡɔ̃/', 'french_irregular', 'fr'),
  e('fr-tabac', 'tabac', '\\btabac\\b', 'taba', 'tah-bah', '/ta.ba/', 'french_irregular', 'fr', 'c final muet'),
  e('fr-estomac', 'estomac', '\\bestomac\\b', 'estoma', 'es-toh-mah', '/ɛs.tɔ.ma/', 'french_irregular', 'fr'),
  e('fr-porc', 'porc', '\\bporcs?\\b', 'por', 'por', '/pɔʁ/', 'french_irregular', 'fr'),
  e('fr-clef', 'clef', '\\bclefs?\\b', 'clé', 'klay', '/kle/', 'french_irregular', 'fr'),
  e('fr-cerf', 'cerf', '\\bcerfs?\\b', 'cèr', 'sair', '/sɛʁ/', 'french_irregular', 'fr'),
  e('fr-gars', 'gars', '\\bgars\\b', 'ga', 'gah', '/ɡa/', 'french_irregular', 'fr', 'rs muet'),
  e('fr-fils', 'fils', '\\bfils\\b', 'fisse', 'feess', '/fis/', 'french_irregular', 'fr', 'l muet, s prononcé'),
  e('fr-gentil', 'gentil', '\\bgentil\\b', 'janti', 'zhahn-tee', '/ʒɑ̃.ti/', 'french_irregular', 'fr'),
  e('fr-outil', 'outil', '\\boutils?\\b', 'outi', 'oo-tee', '/u.ti/', 'french_irregular', 'fr'),
  e('fr-fusil', 'fusil', '\\bfusils?\\b', 'fuzi', 'foo-zee', '/fy.zi/', 'french_irregular', 'fr'),
  e('fr-persil', 'persil', '\\bpersil\\b', 'pèrsi', 'pair-see', '/pɛʁ.si/', 'french_irregular', 'fr'),
  e('fr-sourcil', 'sourcil', '\\bsourcils?\\b', 'soursi', 'soor-see', '/suʁ.si/', 'french_irregular', 'fr'),
  e('fr-nombril', 'nombril', '\\bnombrils?\\b', 'nombri', 'nohm-bree', '/nɔ̃.bʁi/', 'french_irregular', 'fr'),
  e('fr-aspect', 'aspect', '\\baspects?\\b', 'aspè', 'ahs-peh', '/as.pɛ/', 'french_irregular', 'fr', 'ct final muet'),
  e('fr-respect', 'respect', '\\brespects?\\b', 'rèspè', 'res-peh', '/ʁɛs.pɛ/', 'french_irregular', 'fr'),
  e('fr-suspect', 'suspect', '\\bsuspects?\\b', 'suspè', 'soos-peh', '/sys.pɛ/', 'french_irregular', 'fr'),
  e('fr-instinct', 'instinct', '\\binstincts?\\b', 'instin', 'an-stan', '/ɛ̃s.tɛ̃/', 'french_irregular', 'fr'),
  e('fr-exact', 'exact', '\\bexact\\b', 'ègzakte', 'eg-zahkt', '/ɛɡ.zakt/', 'french_irregular', 'fr'),
  e('fr-chaos', 'chaos', '\\bchaos\\b', 'kao', 'kah-oh', '/ka.o/', 'french_irregular', 'fr', 'ch se lit k, s muet'),
  e('fr-chaotique', 'chaotique', '\\bchaotiques?\\b', 'kaotique', 'kah-oh-teek', '/ka.ɔ.tik/', 'french_irregular', 'fr'),
  e('fr-orchestre', 'orchestre', '\\borchestres?\\b', 'orkestre', 'or-kes-truh', '/ɔʁ.kɛstʁ/', 'french_irregular', 'fr'),
  e('fr-echo', 'écho', '\\béchos?\\b', 'éko', 'ay-koh', '/e.ko/', 'french_irregular', 'fr'),
  e('fr-chorale', 'chorale', '\\bchorales?\\b', 'korale', 'koh-rahl', '/kɔ.ʁal/', 'french_irregular', 'fr'),
  e('fr-chronologie', 'chronologie', '\\bchronologies?\\b', 'kronologie', 'kroh-noh-loh-zhee', '/kʁɔ.nɔ.lɔ.ʒi/', 'french_irregular', 'fr'),
  e('fr-chronique', 'chronique', '\\bchroniques?\\b', 'kronique', 'kroh-neek', '/kʁɔ.nik/', 'french_irregular', 'fr'),
  e('fr-psychologie', 'psychologie', '\\bpsychologies?\\b', 'psikologie', 'psee-koh-loh-zhee', '/psi.kɔ.lɔ.ʒi/', 'french_irregular', 'fr'),
  e('fr-technique', 'technique', '\\btechniques?\\b', 'tèknike', 'tek-neek', '/tɛk.nik/', 'french_irregular', 'fr'),
  e('fr-technologie', 'technologie', '\\btechnologies?\\b', 'tèknologie', 'tek-noh-loh-zhee', '/tɛk.nɔ.lɔ.ʒi/', 'french_irregular', 'fr'),
  e('fr-archeologie', 'archéologie', '\\barch[eé]ologie\\b', 'arkéologie', 'ar-kay-oh-loh-zhee', '/aʁ.ke.ɔ.lɔ.ʒi/', 'french_irregular', 'fr'),
  e('fr-yacht', 'yacht', '\\byachts?\\b', 'yote', 'yot', '/jɔt/', 'french_irregular', 'fr'),
  e('fr-aquarium', 'aquarium', '\\baquariums?\\b', 'akouariome', 'ah-kwah-ryohm', '/a.kwa.ʁjɔm/', 'french_irregular', 'fr'),
  e('fr-equation', 'équation', '\\b[eé]quations?\\b', 'ékouassion', 'ay-kwah-syohn', '/e.kwa.sjɔ̃/', 'french_irregular', 'fr'),
  e('fr-examen', 'examen', '\\bexamens?\\b', 'ègzamin', 'eg-zah-man', '/ɛɡ.za.mɛ̃/', 'french_irregular', 'fr'),
  e('fr-exemple', 'exemple', '\\bexemples?\\b', 'ègzanple', 'eg-zahn-pluh', '/ɛɡ.zɑ̃pl/', 'french_irregular', 'fr'),
  e('fr-exercice', 'exercice', '\\bexercices?\\b', 'ègzèrcice', 'eg-zair-seess', '/ɛɡ.zɛʁ.sis/', 'french_irregular', 'fr'),
  e('fr-zinc', 'zinc', '\\bzinc\\b', 'zingue', 'zang', '/zɛ̃ɡ/', 'french_irregular', 'fr'),
  e('fr-aujourdhui', "aujourd'hui", "\\baujourd['’]hui\\b", "aujourd'hui", 'oh-zhoor-dwee', '/o.ʒuʁ.dɥi/', 'french_irregular', 'fr'),
  e('fr-bonjour', 'bonjour', '\\bbonjour\\b', 'bonjour', 'bohn-zhoor', '/bɔ̃.ʒuʁ/', 'french_irregular', 'fr'),
  e('fr-merci', 'merci', '\\bmerci\\b', 'mèrci', 'mair-see', '/mɛʁ.si/', 'french_irregular', 'fr'),
  e('fr-beaucoup', 'beaucoup', '\\bbeaucoup\\b', 'beaucoup', 'boh-koo', '/bo.ku/', 'french_irregular', 'fr'),
  e('fr-maintenant', 'maintenant', '\\bmaintenant\\b', 'maintenant', 'man-tuh-nahn', '/mɛ̃.tə.nɑ̃/', 'french_irregular', 'fr'),
  e('fr-toujours', 'toujours', '\\btoujours\\b', 'toujours', 'too-zhoor', '/tu.ʒuʁ/', 'french_irregular', 'fr'),
  e('fr-peutetre', 'peut-être', '\\bpeut-être\\b', 'peut-être', 'puh-teh-truh', '/pø.t‿ɛtʁ/', 'french_irregular', 'fr'),
  e('fr-questceque', "qu'est-ce que", "\\bqu['’]est-ce\\s+que\\b", 'kèske', 'kess-kuh', '/kɛs.kə/', 'french_irregular', 'fr'),
  e('fr-estceque', 'est-ce que', '\\best-ce\\s+que\\b', 'èske', 'ess-kuh', '/ɛs.kə/', 'french_irregular', 'fr'),
  e('fr-silvousplait', "s'il vous plaît", "\\bs['’]il\\s+vous\\s+pla[iî]t\\b", "s'il vous plaît", 'seel voo pleh', '/s‿il vu plɛ/', 'french_irregular', 'fr'),

  // === 2. Termes Tech, IA, Dev & Anglais courants en français ===
  e('tech-copernic', 'Copernic', '\\bcopernic\\b', 'Ko-pèr-nik', 'Ko-pair-neek', '/kɔ.pɛʁ.nik/', 'tech_ai', 'both'),
  e('tech-opencode', 'OpenCode', '\\bopencode\\b', 'Opène Code', 'Open Code', '/ˈoʊ.pən koʊd/', 'tech_ai', 'both'),
  e('tech-openai', 'OpenAI', '\\bopenai\\b', 'Opène A-I', 'Open A-I', '/ˈoʊ.pən eɪ aɪ/', 'tech_ai', 'both'),
  e('tech-openrouter', 'OpenRouter', '\\bopenrouter\\b', 'Opène Routeur', 'Open Router', '/ˈoʊ.pən ˈraʊ.tər/', 'tech_ai', 'both'),
  e('tech-chatgpt', 'ChatGPT', '\\bchatgpt\\b', 'Tchat G-P-T', 'Chat G-P-T', '/tʃæt dʒiː piː tiː/', 'tech_ai', 'both'),
  e('tech-deepseek', 'DeepSeek', '\\bdeepseek\\b', 'Dipe-sik', 'DeepSeek', '/diːp siːk/', 'tech_ai', 'both'),
  e('tech-anthropic', 'Anthropic', '\\banthropic\\b', 'Anthropique', 'Anthropic', '/ænˈθrɒp.ɪk/', 'tech_ai', 'both'),
  e('tech-gemini', 'Gemini', '\\bgemini\\b', 'Djé-mi-naï', 'Gemini', '/ˈdʒɛm.ɪ.naɪ/', 'tech_ai', 'both'),
  e('tech-claude', 'Claude', '\\bclaude\\b', 'Clôde', 'Claude', '/klɔːd/', 'tech_ai', 'both'),
  e('tech-copilot', 'Copilot', '\\bcopilot\\b', 'Ko-paï-lote', 'Copilot', '/ˈkoʊ.paɪ.lət/', 'tech_ai', 'both'),
  e('tech-ollama', 'Ollama', '\\bollama\\b', 'O-la-ma', 'Ollama', '/oʊˈlɑː.mə/', 'tech_ai', 'both'),
  e('tech-faster-whisper', 'faster-whisper', '\\bfaster-whisper\\b', 'Fasteur Ouis-peur', 'Faster Whisper', '/ˈfæs.tər ˈwɪs.pər/', 'tech_ai', 'both'),
  e('tech-whisper', 'Whisper', '\\bwhisper\\b', 'Ouis-peur', 'Whisper', '/ˈwɪs.pər/', 'tech_ai', 'both'),
  e('tech-pytorch', 'PyTorch', '\\bpytorch\\b', 'Paï-tortche', 'PyTorch', '/ˈpaɪ.tɔːrtʃ/', 'tech_ai', 'both'),
  e('tech-tensorflow', 'TensorFlow', '\\btensorflow\\b', 'Tène-seur-flô', 'TensorFlow', '/ˈtɛn.sər.floʊ/', 'tech_ai', 'both'),
  e('tech-langchain', 'LangChain', '\\blangchain\\b', 'Langue-tchéne', 'LangChain', '/ˈlæŋ.tʃeɪn/', 'tech_ai', 'both'),
  e('tech-cursor', 'Cursor', '\\bcursor\\b', 'Keur-seur', 'Cursor', '/ˈkɜːr.sər/', 'tech_ai', 'both'),
  e('tech-github', 'GitHub', '\\bgithub\\b', 'Guite-heub', 'GitHub', '/ˈɡɪt.hʌb/', 'tech_ai', 'both'),
  e('tech-gitlab', 'GitLab', '\\bgitlab\\b', 'Guite-lab', 'GitLab', '/ˈɡɪt.læb/', 'tech_ai', 'both'),
  e('tech-git', 'Git', '\\bgit\\b', 'Guite', 'Git', '/ɡɪt/', 'tech_ai', 'both'),
  e('tech-fastapi', 'FastAPI', '\\bfastapi\\b', 'Fast A-P-I', 'Fast A-P-I', '/fæst eɪ piː aɪ/', 'tech_ai', 'both'),
  e('tech-typescript', 'TypeScript', '\\btypescript\\b', 'Taïpe-scripte', 'TypeScript', '/ˈtaɪp.skrɪpt/', 'tech_ai', 'both'),
  e('tech-javascript', 'JavaScript', '\\bjavascript\\b', 'Java-scripte', 'JavaScript', '/ˈdʒɑː.və.skrɪpt/', 'tech_ai', 'both'),
  e('tech-nodejs', 'Node.js', '\\bnode\\.js\\b', 'Node Ji-èsse', 'Node J-S', '/noʊd dʒeɪ ɛs/', 'tech_ai', 'both'),
  e('tech-nextjs', 'Next.js', '\\bnext\\.js\\b', 'Nèxte Ji-èsse', 'Next J-S', '/nɛkst dʒeɪ ɛs/', 'tech_ai', 'both'),
  e('tech-threejs', 'Three.js', '\\bthree\\.js\\b', 'Sri Ji-èsse', 'Three J-S', '/θriː dʒeɪ ɛs/', 'tech_ai', 'both'),
  e('tech-react', 'React', '\\breact\\b', 'Ri-acte', 'React', '/riˈækt/', 'tech_ai', 'both'),
  e('tech-powershell', 'PowerShell', '\\bpowershell\\b', 'Pawer-shell', 'PowerShell', '/ˈpaʊ.ər.ʃɛl/', 'tech_ai', 'both'),
  e('tech-electron', 'Electron', '\\belectron\\b', 'Électron', 'Electron', '/ɪˈlɛk.trɒn/', 'tech_ai', 'both'),
  e('tech-tailwind', 'Tailwind', '\\btailwind\\b', 'Téle-ouinde', 'Tailwind', '/ˈteɪl.wɪnd/', 'tech_ai', 'both'),
  e('tech-windows', 'Windows', '\\bwindows\\b', 'Ouine-dôze', 'Windows', '/ˈwɪn.doʊz/', 'tech_ai', 'both'),
  e('tech-android', 'Android', '\\bandroid\\b', 'An-dro-ïde', 'Android', '/ˈæn.drɔɪd/', 'tech_ai', 'both'),
  e('tech-bluetooth', 'Bluetooth', '\\bbluetooth\\b', 'Bloutouf', 'Bluetooth', '/ˈbluː.tuːθ/', 'tech_ai', 'both'),
  e('tech-wifi', 'Wi-Fi', '\\bwi-?fi\\b', 'Waï-faï', 'Wi-Fi', '/ˈwaɪ.faɪ/', 'tech_ai', 'both'),
  e('tech-webrtc', 'WebRTC', '\\bwebrtc\\b', 'Ouèb R-T-C', 'Web R-T-C', '/wɛb ɑːr tiː siː/', 'tech_ai', 'both'),
  e('tech-rfcomm', 'RFCOMM', '\\brfcomm\\b', 'R-F-Kom', 'R-F-Comm', '/ɑːr ɛf kɒm/', 'tech_ai', 'both'),
  e('tech-websocket', 'WebSocket', '\\bwebsockets?\\b', 'Ouèb-sokète', 'WebSocket', '/ˈwɛb.sɒk.ɪt/', 'tech_ai', 'both'),
  e('tech-webgl', 'WebGL', '\\bwebgl\\b', 'Ouèb G-L', 'Web G-L', '/wɛb dʒiː ɛl/', 'tech_ai', 'both'),
  e('tech-docker', 'Docker', '\\bdocker\\b', 'Dokeur', 'Docker', '/ˈdɒk.ər/', 'tech_ai', 'both'),
  e('tech-kubernetes', 'Kubernetes', '\\bkubernetes\\b', 'Koubèr-né-tèsse', 'Koo-ber-net-eez', '/ˌkuː.bərˈnɛt.iːz/', 'tech_ai', 'both'),
  e('tech-kubectl', 'kubectl', '\\bkubectl\\b', 'Koube C-T-L', 'Kube C-T-L', '/kjuːb siː tiː ɛl/', 'tech_ai', 'both'),
  e('tech-nginx', 'Nginx', '\\bnginx\\b', 'Èn-jine-ixe', 'Engine X', '/ˈɛn.dʒɪn ɛks/', 'tech_ai', 'both'),
  e('tech-postgresql', 'PostgreSQL', '\\bpostgresql\\b', 'Post-grèsse Q-L', 'Postgres Q-L', '/ˈpoʊst.ɡrɛs kjuː ɛl/', 'tech_ai', 'both'),
  e('tech-sqlite', 'SQLite', '\\bsqlite\\b', 'S-Q-Laïte', 'S-Q-Lite', '/ɛs kjuː laɪt/', 'tech_ai', 'both'),
  e('tech-mysql', 'MySQL', '\\bmysql\\b', 'Maï S-Q-L', 'My S-Q-L', '/maɪ ɛs kjuː ɛl/', 'tech_ai', 'both'),
  e('tech-mongodb', 'MongoDB', '\\bmongodb\\b', 'Mongo D-B', 'Mongo D-B', '/ˈmɒŋ.ɡoʊ diː biː/', 'tech_ai', 'both'),
  e('tech-oauth', 'OAuth', '\\boauth\\b', 'O-Auth', 'O-Auth', '/ˈoʊ.ɔːθ/', 'tech_ai', 'both'),
  e('tech-localhost', 'localhost', '\\blocalhost\\b', 'lo-cal-hôste', 'localhost', '/ˈloʊ.kəl.hoʊst/', 'tech_ai', 'both'),
  e('tech-ffmpeg', 'FFmpeg', '\\bffmpeg\\b', 'èf-èf-èm-pègue', 'F-F-M-peg', '/ɛf ɛf ɛm pɛɡ/', 'tech_ai', 'both'),
  e('tech-uvicorn', 'Uvicorn', '\\buvicorn\\b', 'you-vi-korne', 'Uvicorn', '/ˈjuː.vɪ.kɔːrn/', 'tech_ai', 'both'),
  e('tech-pydantic', 'Pydantic', '\\bpydantic\\b', 'paï-dantike', 'Pydantic', '/paɪˈdæn.tɪk/', 'tech_ai', 'both'),
  e('tech-pyttsx3', 'pyttsx3', '\\bpyttsx3\\b', 'paï-té-té-èsse-trois', 'pie-t-t-s-x-3', '/paɪ tiː tiː ɛs ɛks θriː/', 'tech_ai', 'both'),
  e('tech-aiortc', 'aiortc', '\\baiortc\\b', 'aï-o-èr-té-cé', 'A-I-O-R-T-C', '/eɪ aɪ oʊ ɑːr tiː siː/', 'tech_ai', 'both'),
  e('tech-psutil', 'psutil', '\\bpsutil\\b', 'pé-èsse-utile', 'P-S-util', '/piː ɛs juː tɪl/', 'tech_ai', 'both'),
  e('tech-qrcode', 'QR code', '\\bqrcode\\b', 'ku-èr-kode', 'Q-R code', '/kjuː ɑːr koʊd/', 'tech_ai', 'both'),
  e('tech-startup', 'startup', '\\bstartup\\b', 'starte-eup', 'startup', '/ˈstɑːrt.ʌp/', 'tech_ai', 'fr'),
  e('tech-setup', 'setup', '\\bsetup\\b', 'sète-eup', 'setup', '/ˈsɛt.ʌp/', 'tech_ai', 'fr'),
  e('tech-backup', 'backup', '\\bbackup\\b', 'bak-eup', 'backup', '/ˈbæk.ʌp/', 'tech_ai', 'fr'),
  e('tech-feedback', 'feedback', '\\bfeedback\\b', 'fid-bak', 'feedback', '/ˈfiːd.bæk/', 'tech_ai', 'fr'),
  e('tech-workflow', 'workflow', '\\bworkflow\\b', 'ouork-flô', 'workflow', '/ˈwɜːrk.floʊ/', 'tech_ai', 'fr'),
  e('tech-framework', 'framework', '\\bframeworks?\\b', 'fréme-ouork', 'framework', '/ˈfreɪm.wɜːrk/', 'tech_ai', 'fr'),
  e('tech-backend', 'backend', '\\bbackend\\b', 'bak-ènde', 'backend', '/ˈbæk.ɛnd/', 'tech_ai', 'fr'),
  e('tech-frontend', 'frontend', '\\bfrontend\\b', 'fronte-ènde', 'frontend', '/ˈfrʌnt.ɛnd/', 'tech_ai', 'fr'),
  e('tech-dashboard', 'dashboard', '\\bdashboard\\b', 'dache-borde', 'dashboard', '/ˈdæʃ.bɔːrd/', 'tech_ai', 'fr'),
  e('tech-firewall', 'firewall', '\\bfirewall\\b', 'faïeur-wôl', 'firewall', '/ˈfaɪər.wɔːl/', 'tech_ai', 'fr'),
  e('tech-streaming', 'streaming', '\\bstreaming\\b', 'strimingue', 'streaming', '/ˈstriː.mɪŋ/', 'tech_ai', 'fr'),
  e('tech-stream', 'stream', '\\bstream\\b', 'strime', 'stream', '/striːm/', 'tech_ai', 'fr'),
  e('tech-cloud', 'cloud', '\\bcloud\\b', 'claoude', 'cloud', '/klaʊd/', 'tech_ai', 'fr'),
  e('tech-debug', 'debug', '\\bdebug\\b', 'débeug', 'debug', '/diːˈbʌɡ/', 'tech_ai', 'fr'),
  e('tech-bug', 'bug', '\\bbugs?\\b', 'beug', 'bug', '/bʌɡ/', 'tech_ai', 'fr'),
  e('tech-prompt', 'prompt', '\\bprompts?\\b', 'prompte', 'prompt', '/prɒmpt/', 'tech_ai', 'fr'),
  e('tech-token', 'token', '\\btokens?\\b', 'tô-kène', 'token', '/ˈtoʊ.kən/', 'tech_ai', 'fr'),
  e('tech-webhook', 'webhook', '\\bwebhooks?\\b', 'ouèb-houk', 'webhook', '/ˈwɛb.hʊk/', 'tech_ai', 'fr'),
  e('tech-plugin', 'plugin', '\\bplugins?\\b', 'pleug-ine', 'plugin', '/ˈplʌɡ.ɪn/', 'tech_ai', 'fr'),
  e('tech-skill', 'skill', '\\bskills?\\b', 'skil', 'skill', '/skɪl/', 'tech_ai', 'fr'),
  e('tech-build', 'build', '\\bbuild\\b', 'bilde', 'build', '/bɪld/', 'tech_ai', 'fr'),
  e('tech-screenshot', 'screenshot', '\\bscreenshot\\b', 'skrine-chote', 'screenshot', '/ˈskriːn.ʃɒt/', 'tech_ai', 'fr'),
  e('tech-webcam', 'webcam', '\\bwebcam\\b', 'ouèb-kame', 'webcam', '/ˈwɛb.kæm/', 'tech_ai', 'fr'),
  e('tech-smartphone', 'smartphone', '\\bsmartphone\\b', 'smarte-fone', 'smartphone', '/ˈsmɑːrt.foʊn/', 'tech_ai', 'fr'),
  e('tech-hardware', 'hardware', '\\bhardware\\b', 'harde-ouèr', 'hardware', '/ˈhɑːrd.wɛər/', 'tech_ai', 'fr'),
  e('tech-software', 'software', '\\bsoftware\\b', 'softe-ouèr', 'software', '/ˈsɒft.wɛər/', 'tech_ai', 'fr'),
  e('tech-endpoint', 'endpoint', '\\bendpoint\\b', 'ènde-poïnte', 'endpoint', '/ˈɛnd.pɔɪnt/', 'tech_ai', 'fr'),
  e('tech-timeout', 'timeout', '\\btimeout\\b', 'taïme-aoute', 'timeout', '/ˈtaɪm.aʊt/', 'tech_ai', 'fr'),
  e('tech-offline', 'offline', '\\boffline\\b', 'ofe-laïne', 'offline', '/ˌɒfˈlaɪn/', 'tech_ai', 'fr'),
  e('tech-online', 'online', '\\bonline\\b', 'one-laïne', 'online', '/ˌɒnˈlaɪn/', 'tech_ai', 'fr'),
  e('tech-update', 'update', '\\bupdate\\b', 'eup-déte', 'update', '/ʌpˈdeɪt/', 'tech_ai', 'fr'),
  e('tech-download', 'download', '\\bdownload\\b', 'daone-lôde', 'download', '/ˈdaʊn.loʊd/', 'tech_ai', 'fr'),
  e('tech-upload', 'upload', '\\bupload\\b', 'eup-lôde', 'upload', '/ˈʌp.loʊd/', 'tech_ai', 'fr'),
  e('tech-login', 'login', '\\blogin\\b', 'log-ine', 'login', '/ˈlɒɡ.ɪn/', 'tech_ai', 'fr'),
  e('tech-design', 'design', '\\bdesign\\b', 'dizaïne', 'design', '/dɪˈzaɪn/', 'tech_ai', 'fr'),
  e('tech-benchmark', 'benchmark', '\\bbenchmark\\b', 'bèntche-mark', 'benchmark', '/ˈbɛntʃ.mɑːrk/', 'tech_ai', 'fr'),
  e('tech-driver', 'driver', '\\bdrivers?\\b', 'draï-veur', 'driver', '/ˈdraɪ.vər/', 'tech_ai', 'fr'),
  e('tech-proxy', 'proxy', '\\bproxy\\b', 'prok-si', 'proxy', '/ˈprɒk.si/', 'tech_ai', 'fr'),
  e('tech-release', 'release', '\\brelease\\b', 'ri-lize', 'release', '/rɪˈliːs/', 'tech_ai', 'fr'),
  e('tech-installer', 'installer', '\\binstaller\\b', 'ine-stôleur', 'installer', '/ɪnˈstɔː.lər/', 'tech_ai', 'fr'),
  e('tech-weekend', 'week-end', '\\bweek-?ends?\\b', 'ouik-ènde', 'weekend', '/ˈwiːk.ɛnd/', 'tech_ai', 'fr'),
  e('tech-parking', 'parking', '\\bparkings?\\b', 'par-kingue', 'parking', '/ˈpɑːr.kɪŋ/', 'tech_ai', 'fr'),
  e('tech-manager', 'manager', '\\bmanagers?\\b', 'manadjeur', 'manager', '/ˈmæn.ɪ.dʒər/', 'tech_ai', 'fr'),
  e('tech-leader', 'leader', '\\bleaders?\\b', 'lideur', 'leader', '/ˈliː.dər/', 'tech_ai', 'fr'),
  e('tech-meeting', 'meeting', '\\bmeetings?\\b', 'mitingue', 'meeting', '/ˈmiː.tɪŋ/', 'tech_ai', 'fr'),
  e('tech-challenge', 'challenge', '\\bchallenges?\\b', 'tchalendj', 'challenge', '/ˈtʃæl.ɪndʒ/', 'tech_ai', 'fr'),
  e('tech-planning', 'planning', '\\bplannings?\\b', 'planingue', 'planning', '/ˈplæn.ɪŋ/', 'tech_ai', 'fr'),
  e('tech-marketing', 'marketing', '\\bmarketing\\b', 'markétingue', 'marketing', '/ˈmɑːr.kɪ.tɪŋ/', 'tech_ai', 'fr'),
  e('tech-newsletter', 'newsletter', '\\bnewsletters?\\b', 'niouz-léteur', 'newsletter', '/ˈnjuːz.lɛt.ər/', 'tech_ai', 'fr'),
  e('tech-podcast', 'podcast', '\\bpodcasts?\\b', 'pode-kaste', 'podcast', '/ˈpɒd.kɑːst/', 'tech_ai', 'fr'),
  e('tech-business', 'business', '\\bbusiness\\b', 'bizness', 'business', '/ˈbɪz.nəs/', 'tech_ai', 'fr'),
  e('tech-email', 'email', '\\b(?:e-?mail|emails?)\\b', 'i-méle', 'email', '/ˈiː.meɪl/', 'tech_ai', 'fr'),
  e('tech-fuel', 'fuel', '\\bfuel\\b', 'fioul', 'fuel', '/fjuːl/', 'tech_ai', 'fr'),

  // === 3. Acronymes & Extensions de fichiers ===
  e('acro-venv', 'venv', '\\bvenv\\b', 'vé-ènve', 'v-env', '/viː ɛnv/', 'acronyms', 'both'),
  e('acro-npm', 'npm', '\\bnpm\\b', 'ène-pé-ème', 'N-P-M', '/ɛn piː ɛm/', 'acronyms', 'both'),
  e('acro-npx', 'npx', '\\bnpx\\b', 'ène-pé-ixe', 'N-P-X', '/ɛn piː ɛks/', 'acronyms', 'both'),
  e('acro-pip', 'pip', '\\bpip\\b', 'pipe', 'pip', '/pɪp/', 'acronyms', 'both'),
  e('acro-mcp', 'MCP', '\\bmcp\\b', 'M-C-P', 'M-C-P', '/ɛm siː piː/', 'acronyms', 'both'),
  e('acro-api', 'API', '\\bapi\\b', 'A-P-I', 'A-P-I', '/eɪ piː aɪ/', 'acronyms', 'both'),
  e('acro-cli', 'CLI', '\\bcli\\b', 'C-L-I', 'C-L-I', '/siː ɛl aɪ/', 'acronyms', 'both'),
  e('acro-cpu', 'CPU', '\\bcpu\\b', 'C-P-U', 'C-P-U', '/siː piː juː/', 'acronyms', 'both'),
  e('acro-gpu', 'GPU', '\\bgpu\\b', 'G-P-U', 'G-P-U', '/dʒiː piː juː/', 'acronyms', 'both'),
  e('acro-vram', 'VRAM', '\\bvram\\b', 'V-RAM', 'V-RAM', '/viː ræm/', 'acronyms', 'both'),
  e('acro-nvme', 'NVMe', '\\bnvme\\b', 'N-V-M-E', 'N-V-M-E', '/ɛn viː ɛm iː/', 'acronyms', 'both'),
  e('acro-uac', 'UAC', '\\buac\\b', 'U-A-C', 'U-A-C', '/juː eɪ siː/', 'acronyms', 'both'),
  e('acro-llm', 'LLM', '\\bllm\\b', 'L-L-M', 'L-L-M', '/ɛl ɛl ɛm/', 'acronyms', 'both'),
  e('acro-tts', 'TTS', '\\btts\\b', 'T-T-S', 'T-T-S', '/tiː tiː ɛs/', 'acronyms', 'both'),
  e('acro-stt', 'STT', '\\bstt\\b', 'S-T-T', 'S-T-T', '/ɛs tiː tiː/', 'acronyms', 'both'),
  e('acro-vad', 'VAD', '\\bvad\\b', 'V-A-D', 'V-A-D', '/viː eɪ diː/', 'acronyms', 'both'),
  e('acro-hud', 'HUD', '\\bhud\\b', 'H-U-D', 'H-U-D', '/eɪtʃ juː diː/', 'acronyms', 'both'),
  e('acro-sdk', 'SDK', '\\bsdk\\b', 'S-D-K', 'S-D-K', '/ɛs diː keɪ/', 'acronyms', 'both'),
  e('acro-apk', 'APK', '\\bapk\\b', 'A-P-K', 'A-P-K', '/eɪ piː keɪ/', 'acronyms', 'both'),
  e('acro-exe', 'exe', '\\bexe\\b', 'Èg-zé', 'E-X-E', '/iː ɛks iː/', 'acronyms', 'both'),
  e('acro-url', 'URL', '\\burl\\b', 'U-R-L', 'U-R-L', '/juː ɑːr ɛl/', 'acronyms', 'both'),
  e('acro-ssh', 'SSH', '\\bssh\\b', 'S-S-H', 'S-S-H', '/ɛs ɛs eɪtʃ/', 'acronyms', 'both'),
  e('acro-ssl', 'SSL', '\\bssl\\b', 'S-S-L', 'S-S-L', '/ɛs ɛs ɛl/', 'acronyms', 'both'),
  e('acro-https', 'HTTPS', '\\bhttps\\b', 'H-T-T-P-S', 'H-T-T-P-S', '/eɪtʃ tiː tiː piː ɛs/', 'acronyms', 'both'),
  e('acro-http', 'HTTP', '\\bhttp\\b', 'H-T-T-P', 'H-T-T-P', '/eɪtʃ tiː tiː piː/', 'acronyms', 'both'),
  e('acro-sql', 'SQL', '\\bsql\\b', 'S-Q-L', 'S-Q-L', '/ɛs kjuː ɛl/', 'acronyms', 'both'),
  e('acro-html', 'HTML', '\\bhtml\\b', 'H-T-M-L', 'H-T-M-L', '/eɪtʃ tiː ɛm ɛl/', 'acronyms', 'both'),
  e('acro-css', 'CSS', '\\bcss\\b', 'C-S-S', 'C-S-S', '/siː ɛs ɛs/', 'acronyms', 'both'),
  e('acro-json', 'JSON', '\\bjson\\b', 'Ji-zone', 'J-SON', '/ˈdʒeɪ.sən/', 'acronyms', 'both'),
  e('acro-yaml', 'YAML', '\\byaml\\b', 'Ya-meul', 'YAML', '/ˈjæm.əl/', 'acronyms', 'both'),
  e('acro-bios', 'BIOS', '\\bbios\\b', 'Bi-osse', 'BIOS', '/ˈbaɪ.ɒs/', 'acronyms', 'both'),
  e('acro-uefi', 'UEFI', '\\buefi\\b', 'U-E-F-I', 'U-E-F-I', '/juː iː ɛf aɪ/', 'acronyms', 'both'),
  e('acro-ssd', 'SSD', '\\bssd\\b', 'S-S-D', 'S-S-D', '/ɛs ɛs diː/', 'acronyms', 'both'),
  e('acro-usb', 'USB', '\\busb\\b', 'U-S-B', 'U-S-B', '/juː ɛs biː/', 'acronyms', 'both'),
  e('acro-fps', 'FPS', '\\bfps\\b', 'F-P-S', 'F-P-S', '/ɛf piː ɛs/', 'acronyms', 'both'),
  e('acro-wmi', 'WMI', '\\bwmi\\b', 'W-M-I', 'W-M-I', '/ˈdʌb.əl.juː ɛm aɪ/', 'acronyms', 'both'),
  e('acro-sse', 'SSE', '\\bsse\\b', 'S-S-E', 'S-S-E', '/ɛs ɛs iː/', 'acronyms', 'both'),
  e('acro-ia', 'IA', '\\bIA\\b', 'I-A', 'A-I', '/i a/', 'acronyms', 'fr'),

  // Extensions
  e('ext-json', '.json', '\\.json\\b', ' point ji-zone', ' dot J-SON', '/dɒt ˈdʒeɪ.sən/', 'acronyms', 'both'),
  e('ext-yaml', '.yaml', '\\.ya?ml\\b', ' point ya-meul', ' dot YAML', '/dɒt ˈjæm.əl/', 'acronyms', 'both'),
  e('ext-tsx', '.tsx', '\\.tsx\\b', ' point té-èsse-ixe', ' dot T-S-X', '/dɒt tiː ɛs ɛks/', 'acronyms', 'both'),
  e('ext-ts', '.ts', '\\.ts\\b', ' point té-èsse', ' dot T-S', '/dɒt tiː ɛs/', 'acronyms', 'both'),
  e('ext-js', '.js', '\\.js\\b', ' point ji-èsse', ' dot J-S', '/dɒt dʒeɪ ɛs/', 'acronyms', 'both'),
  e('ext-py', '.py', '\\.py\\b', ' point paï', ' dot pie', '/dɒt paɪ/', 'acronyms', 'both'),
  e('ext-ps1', '.ps1', '\\.ps1\\b', ' point pé-èsse-un', ' dot P-S-1', '/dɒt piː ɛs wʌn/', 'acronyms', 'both'),
  e('ext-bat', '.bat', '\\.bat\\b', ' point bate', ' dot bat', '/dɒt bæt/', 'acronyms', 'both'),
  e('ext-exe', '.exe', '\\.exe\\b', ' point èg-zé', ' dot E-X-E', '/dɒt iː ɛks iː/', 'acronyms', 'both'),
  e('ext-apk', '.apk', '\\.apk\\b', ' point a-pé-ka', ' dot A-P-K', '/dɒt eɪ piː keɪ/', 'acronyms', 'both'),
  e('ext-md', '.md', '\\.md\\b', ' point èm-dé', ' dot M-D', '/dɒt ɛm diː/', 'acronyms', 'both'),
  e('ext-env', '.env', '\\.env\\b', ' point ènve', ' dot env', '/dɒt ɛnv/', 'acronyms', 'both'),

  // === 4. Abréviations courantes ===
  e('abbr-etc', 'etc.', '\\betc\\.', 'ète cétéra', 'et cetera', '/ɛt.se.te.ʁa/', 'abbreviations', 'both'),
  e('abbr-cad', 'c-à-d', '\\bc-à-d\\b', "c'est-à-dire", 'that is to say', '/s‿ɛ.t‿a.diʁ/', 'abbreviations', 'fr'),
  e('abbr-pex', 'p.ex.', '\\bp\\.ex\\.', 'par exemple', 'for example', '/paʁ ɛɡ.zɑ̃pl/', 'abbreviations', 'fr'),
  e('abbr-rdv', 'RDV', '\\brdv\\b', 'rendez-vous', 'ron-day-voo', '/ʁɑ̃.de.vu/', 'abbreviations', 'fr'),
  e('abbr-svp', 'SVP', '\\bsvp\\b', "s'il vous plaît", 'seel voo pleh', '/s‿il vu plɛ/', 'abbreviations', 'fr'),
  e('abbr-mme', 'Mme', '\\bMme\\b', 'madame', 'mah-dahm', '/ma.dam/', 'abbreviations', 'fr'),
  e('abbr-dr', 'Dr', '\\bDr\\.?\\b', 'docteur', 'doctor', '/dɔk.tœʁ/', 'abbreviations', 'fr'),

  // === 5. Mots anglais irréguliers ===
  e('en-colonel', 'colonel', '\\bcolonel\\b', 'colonel', 'kernel', '/ˈkɜːr.nəl/', 'english_irregular', 'en'),
  e('en-queue', 'queue', '\\bqueue\\b', 'queue', 'cue', '/kjuː/', 'english_irregular', 'en'),
  e('en-choir', 'choir', '\\bchoir\\b', 'choir', 'quire', '/kwaɪər/', 'english_irregular', 'en'),
  e('en-subtle', 'subtle', '\\bsubtle\\b', 'subtle', 'suttle', '/ˈsʌt.əl/', 'english_irregular', 'en'),
  e('en-debris', 'debris', '\\bdebris\\b', 'débris', 'debree', '/ˈdɛb.riː/', 'english_irregular', 'en'),
  e('en-epitome', 'epitome', '\\bepitome\\b', 'épitome', 'ih-pit-oh-mee', '/ɪˈpɪt.ə.mi/', 'english_irregular', 'en'),
  e('en-hyperbole', 'hyperbole', '\\bhyperbole\\b', 'hyperbole', 'hy-per-boh-lee', '/haɪˈpɜːr.bə.li/', 'english_irregular', 'en'),
  e('en-cache', 'cache', '\\bcache\\b', 'cache', 'cash', '/kæʃ/', 'english_irregular', 'en'),
];

const CRITICAL_NEURAL_IRREGULAR_IDS = new Set([
  'fr-oignon',
  'fr-aout',
  'fr-second',
  'fr-seconde',
  'fr-secondaire',
  'fr-paon',
  'fr-faon',
  'fr-taon',
  'fr-chaos',
  'fr-oeufs',
  'fr-boeufs',
  'fr-asthme',
  'fr-bapteme',
  'fr-automne',
  'fr-sculpteur',
  'fr-tabac',
  'fr-estomac',
  'fr-gars',
  'fr-clef',
]);

function escapeRegexLiteral(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function convertWordToRegexPattern(word: string): string {
  const clean = word.trim();
  if (!clean) return '';
  return `\\b${escapeRegexLiteral(clean)}\\b`;
}

function compileRegex(pattern: string): RegExp | null {
  try {
    // Replace ASCII-only \b with Unicode-aware letter/digit boundaries so accented French letters
    // (é, è, ê, à, ç, œ...) never trigger false word-boundary splits inside words.
    const unicodePattern = pattern
      .replace(/^\\b/, '(?<![\\p{L}\\p{N}_])')
      .replace(/\\b$/, '(?![\\p{L}\\p{N}_])')
      .replace(/\\b/g, '(?:(?<![\\p{L}\\p{N}_])(?=[\\p{L}\\p{N}_])|(?<=[\\p{L}\\p{N}_])(?![\\p{L}\\p{N}_]))');
    return new RegExp(unicodePattern, 'giu');
  } catch {
    try {
      return new RegExp(pattern, 'gi');
    } catch {
      return null;
    }
  }
}

function normalizeStructuralSymbols(text: string, isEnglish: boolean): string {
  const out = text
    // Emails (user@domain.com -> user arobase domain point com)
    .replace(
      /\b([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+)\.([a-zA-Z]{2,})\b/g,
      (_m, u: string, d: string, tld: string) =>
        isEnglish ? `${u} at ${d.replace(/\./g, ' dot ')} dot ${tld}` : `${u} arobase ${d.replace(/\./g, ' point ')} point ${tld}`,
    )
    // Software version numbers like v2.4.1 -> version 2 point 4 point 1
    .replace(/\bv(\d+)\.(\d+)(?:\.(\d+))?\b/gi, (_m, a: string, b: string, c?: string) =>
      isEnglish
        ? `version ${a} point ${b}${c ? ` point ${c}` : ''}`
        : `version ${a} point ${b}${c ? ` point ${c}` : ''}`,
    )
    // Hours 14:30 or 14h30
    .replace(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/g, (_m, h: string, m: string) =>
      isEnglish ? `${h} ${m === '00' ? "o'clock" : m}` : `${h} heures${m === '00' ? '' : ` ${m}`}`,
    )
    // 24/7
    .replace(/\b24\/7\b/g, isEnglish ? 'twenty-four seven' : '24 heures sur 24, 7 jours sur 7')
    // Units & symbols
    .replace(/\bn°\s*(\d+)/gi, isEnglish ? 'number $1' : 'numéro $1')
    .replace(/(\d+(?:[.,]\d+)?)\s*°C\b/g, isEnglish ? '$1 degrees Celsius' : '$1 degrés Celsius')
    .replace(/(\d+(?:[.,]\d+)?)\s*°F\b/g, isEnglish ? '$1 degrees Fahrenheit' : '$1 degrés Fahrenheit')
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, isEnglish ? '$1 percent' : '$1 pour cent')
    .replace(/(\d+(?:[.,]\d+)?)\s*ms\b/gi, isEnglish ? '$1 milliseconds' : '$1 millisecondes')
    .replace(/(\d+(?:[.,]\d+)?)\s*km\/h\b/gi, isEnglish ? '$1 kilometers per hour' : '$1 kilomètres heure')
    .replace(/(\d+(?:[.,]\d+)?)\s*Mbps\b/gi, isEnglish ? '$1 megabits per second' : '$1 mégabits par seconde')
    .replace(/(\d+(?:[.,]\d+)?)\s*GHz\b/gi, isEnglish ? '$1 gigahertz' : '$1 gigahertz')
    .replace(/(\d+(?:[.,]\d+)?)\s*MHz\b/gi, isEnglish ? '$1 megahertz' : '$1 mégahertz')
    .replace(/(\d+(?:[.,]\d+)?)\s*To\b/g, isEnglish ? '$1 terabytes' : '$1 téraoctets')
    .replace(/(\d+(?:[.,]\d+)?)\s*Go\b/g, isEnglish ? '$1 gigabytes' : '$1 gigaoctets')
    .replace(/(\d+(?:[.,]\d+)?)\s*Mo\b/g, isEnglish ? '$1 megabytes' : '$1 mégaoctets')
    .replace(/(\d+(?:[.,]\d+)?)\s*Ko\b/g, isEnglish ? '$1 kilobytes' : '$1 kilooctets')
    .replace(/(\d+(?:[.,]\d+)?)\s*€/g, isEnglish ? '$1 euros' : '$1 euros')
    .replace(/(\d+(?:[.,]\d+)?)\s*\$/g, isEnglish ? '$1 dollars' : '$1 dollars')
    .replace(/±/g, isEnglish ? ' plus or minus ' : ' plus ou moins ');
  return out;
}

/**
 * Normalizes raw text (Markdown, URLs, units, acronyms, French/English irregular words,
 * and user-defined custom phonetic database entries) for crisp TTS pronunciation.
 */
export function prepareSpeechText(
  rawText: string,
  lang = 'fr-FR',
  options?: SpeechPrepOptions,
): string {
  const isEnglishLang = lang.toLowerCase().startsWith('en');
  const isFrenchLang = lang.toLowerCase().startsWith('fr');

  let clean = rawText
    .replace(/```[\s\S]*?```/g, isEnglishLang ? ' code block ' : ' bloc de code ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s]+/gi, isEnglishLang ? 'link' : 'lien')
    .replace(/→/g, isEnglishLang ? ' to ' : ' vers ')
    .replace(/↔/g, isEnglishLang ? ' and ' : ' et ')
    .replace(/[*_~#>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  clean = normalizeStructuralSymbols(clean, isEnglishLang);

  const customEntries = (options?.customEntries || []).filter((entry) => entry.enabled !== false);
  const customIds = new Set(customEntries.map((c) => c.id));
  const defaultEntries = DEFAULT_PHONETIC_DATABASE.filter(
    (d) => !customIds.has(d.id) && d.enabled !== false,
  );

  // Protect custom user overrides with sentinel tokens so built-in rules never rewrite them.
  const protectedCustomReplacements: string[] = [];
  for (const entry of customEntries) {
    const re = compileRegex(entry.pattern);
    if (!re) continue;
    const targetVal =
      isEnglishLang || options?.forEnglishVoiceReadingFrench
        ? entry.phoneticEn || entry.phoneticFr
        : entry.phoneticFr;
    clean = clean.replace(re, () => {
      const idx = protectedCustomReplacements.length;
      protectedCustomReplacements.push(targetVal);
      return `\u0001PHONETIC_${idx}\u0002`;
    });
  }

  const restoreCustomTokens = (text: string) =>
    text.replace(/\u0001PHONETIC_(\d+)\u0002/g, (_m, i: string) => protectedCustomReplacements[Number(i)] || '');

  if (options?.forNeuralEnglishAccent && isFrenchLang) {
    // Keep normal French orthography intact so Gemini Neural TTS renders an authentic British accent,
    // while applying user custom entries, tech terms, acronyms, extensions, abbreviations, and tricky irregulars.
    for (const entry of defaultEntries) {
      const shouldApply =
        entry.category === 'tech_ai' ||
        entry.category === 'acronyms' ||
        entry.category === 'abbreviations' ||
        CRITICAL_NEURAL_IRREGULAR_IDS.has(entry.id);
      if (!shouldApply) continue;
      const re = compileRegex(entry.pattern);
      if (re) clean = clean.replace(re, entry.phoneticFr);
    }
    return restoreCustomTokens(clean).replace(/\s+/g, ' ').trim();
  }

  if (options?.forEnglishVoiceReadingFrench && isFrenchLang) {
    // An English SpeechSynthesis voice (en-GB) is speaking French offline:
    // map tricky French words to English phonetic approximations and keep tech terms natural.
    for (const entry of defaultEntries) {
      if (entry.lang !== 'fr' && entry.lang !== 'both') continue;
      const re = compileRegex(entry.pattern);
      if (re) clean = clean.replace(re, entry.phoneticEn || entry.phoneticFr);
    }
    return restoreCustomTokens(clean).replace(/\s+/g, ' ').trim();
  }

  if (isFrenchLang) {
    for (const entry of defaultEntries) {
      if (entry.lang === 'en') continue;
      const re = compileRegex(entry.pattern);
      if (re) clean = clean.replace(re, entry.phoneticFr);
    }
  } else if (isEnglishLang) {
    for (const entry of defaultEntries) {
      if (entry.lang === 'fr') continue;
      const re = compileRegex(entry.pattern);
      if (re) clean = clean.replace(re, entry.phoneticEn);
    }
  }

  return restoreCustomTokens(clean).replace(/\s+/g, ' ').trim();
}

export function buildNeuralTtsStylePrompt(
  targetLang: string,
  accentMode: AccentMode = 'english',
  customStylePrompt?: string,
): string {
  const isEnglishLang = targetLang.toLowerCase().startsWith('en');

  const pronunciationGuidance = isEnglishLang
    ? 'Pronounce technical acronyms, file extensions, and non-literal words naturally and clearly with crisp diction.'
    : 'Pronounce every French word and technical term with crisp, clear articulation, smooth phrasing, and natural pauses.';

  if (customStylePrompt) {
    const accentClause =
      !isEnglishLang && accentMode === 'english'
        ? ' Speak French with a refined, authentic British English accent.'
        : '';
    return `${customStylePrompt}.${accentClause} ${pronunciationGuidance}`;
  }

  if (isEnglishLang) {
    return `Calm, deep, composed, unhurried British male voice with warm authority and a steady, measured pace. ${pronunciationGuidance}`;
  }

  if (accentMode === 'english') {
    return `Calm, deep, composed, unhurried British English male gentleman voice (refined JARVIS-like tone) speaking French with a clear, charming, authentic English accent, crisp diction, and warm authority. ${pronunciationGuidance}`;
  }

  return `Calm, deep, composed, unhurried male voice speaking natural French with warm authority and steady slow-medium pace. ${pronunciationGuidance}`;
}

export function selectVoiceWithAccent(
  voices: SpeechSynthesisVoice[],
  targetLang: string,
  accentMode: AccentMode = 'english',
): SpeechSynthesisVoice | undefined {
  if (!voices.length) return undefined;

  const maleHints = /(george|daniel|ryan|oliver|arthur|thomas|paul|henri|david|mark|claude|antoine|nicolas|lucas|male|homme)/i;
  const femaleHints = /(hortense|julie|am[eé]lie|denise|audrey|celine|c[eé]line|marie|zira|hazel|susan|samantha|victoria|female|femme)/i;

  if (accentMode === 'english' && targetLang.toLowerCase().startsWith('fr')) {
    const enGbVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en-gb'));
    const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const enPool = enGbVoices.length > 0 ? enGbVoices : enVoices;

    if (enPool.length > 0) {
      return (
        enPool.find((v) => maleHints.test(v.name) && !femaleHints.test(v.name)) ||
        enPool.find((v) => !femaleHints.test(v.name)) ||
        enPool[0]
      );
    }
  }

  const langPrefix = targetLang.split('-')[0].toLowerCase();
  const langMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const pool = langMatches.length > 0 ? langMatches : voices;

  return (
    pool.find((v) => maleHints.test(v.name) && !femaleHints.test(v.name)) ||
    pool.find((v) => !femaleHints.test(v.name)) ||
    pool[0]
  );
}
