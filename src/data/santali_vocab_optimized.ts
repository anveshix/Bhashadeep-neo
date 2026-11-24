/**
 * Bhasha Deep AI - High-Density Vocabulary, Administrative Phrases & Conjugation Dataset
 * File: /src/data/santali_vocab_optimized.ts
 */

import { VocabDataset } from "../lib/indexeddb_loader";

export const optimizedVocabData: VocabDataset = {
  dictionary: [
    { id: "dict_1", en: "Headman / Chief", hi: "मुखिया / ग्राम प्रधान", sa_dev: "मांझी", sa_rom: "Manjhi", pos: "noun", category: "admin" },
    { id: "dict_2", en: "Government Official", hi: "अधिकारी / कर्मचारी", sa_dev: "आमुला", sa_rom: "Amla", pos: "noun", category: "admin" },
    { id: "dict_3", en: "Doctor", hi: "डॉक्टर / चिकित्सक", sa_dev: "दाक्तार", sa_rom: "Daktar", pos: "noun", category: "health" },
    { id: "dict_4", en: "Farmer", hi: "किसान", sa_dev: "चासी", sa_rom: "Chasi", pos: "noun", category: "daily" },
    { id: "dict_5", en: "Thief", hi: "चोर", sa_dev: "कोम्ब्रो", sa_rom: "Kombro", pos: "noun", category: "legal" },
    { id: "dict_6", en: "Witness", hi: "गवाह / साक्षी", sa_dev: "साक्ही", sa_rom: "Sakhi", pos: "noun", category: "legal" },
    { id: "dict_7", en: "Father", hi: "पिता", sa_dev: "बाबा", sa_rom: "Baba", pos: "noun", category: "family" },
    { id: "dict_8", en: "Son", hi: "पुत्र / बेटा", sa_dev: "होपोन", sa_rom: "Hopon", pos: "noun", category: "family" },
    { id: "dict_9", en: "Boy", hi: "लड़का", sa_dev: "कोड़ा", sa_rom: "Kora", pos: "noun", category: "family" },
    { id: "dict_10", en: "Girl", hi: "लड़की", sa_dev: "कुड़ी", sa_rom: "Kuri", pos: "noun", category: "family" },
    { id: "dict_11", en: "Widow", hi: "विधवा", sa_dev: "राँडी", sa_rom: "Randi", pos: "noun", category: "social" },
    { id: "dict_12", en: "Hunter", hi: "शिकारी", sa_dev: "सिकािरया", sa_rom: "Sikariya", pos: "noun", category: "daily" },
    { id: "dict_13", en: "To Strike / Beat", hi: "मारना / पीटना", sa_dev: "दाल", sa_rom: "Dal", pos: "verb", category: "action" },
    { id: "dict_14", en: "To See / Watch", hi: "देखना", sa_dev: "नेल", sa_rom: "Nel", pos: "verb", category: "action" },
    { id: "dict_15", en: "To Sweep", hi: "बहारना / झाडू लगाना", sa_dev: "जोक्", sa_rom: "Jok'", pos: "verb", category: "action" },
    { id: "dict_16", en: "Broom", hi: "झाडू", sa_dev: "जोनोक्", sa_rom: "Jonok'", pos: "noun", category: "household" },
    { id: "dict_17", en: "To Come", hi: "आना", sa_dev: "हिजुक", sa_rom: "Hijuk'", pos: "verb", category: "action" },
    { id: "dict_18", en: "To Go", hi: "जाना", sa_dev: "चालाक", sa_rom: "Chalak'", pos: "verb", category: "action" },
    { id: "dict_19", en: "To Work", hi: "काम करना", sa_dev: "कामी", sa_rom: "Kami", pos: "verb", category: "action" },
    { id: "dict_20", en: "To Speak", hi: "बोलना", sa_dev: "रोड़", sa_rom: "Ror'", pos: "verb", category: "action" },
    { id: "dict_21", en: "To Cook", hi: "पकाना", sa_dev: "इसिन", sa_rom: "Isin", pos: "verb", category: "action" },
    { id: "dict_22", en: "To Give Medicine", hi: "दवा देना", sa_dev: "रान एमा", sa_rom: "Ran ema", pos: "verb", category: "health" },
    { id: "dict_23", en: "To Count", hi: "गिनना", sa_dev: "लेखा", sa_rom: "Lekha", pos: "verb", category: "action" }
  ],
  admin_phrases: [
    {
      id: "phr_1",
      category: "Complex Administrative",
      hi: "ग्राम सभा की बैठक कल सुबह मुखिया के घर पर होगी।",
      en: "The Gram Sabha meeting will be held at the village headman's house tomorrow morning.",
      sa_dev: "गापा सेताक् मांझी ओड़ाक् रे आतो दुड़ुप् होयोक्आ।",
      logic: "gapa setak' (tomorrow morning) + Manjhi orak'-re (at headman's house) + ato durup' (village council/assembly) + hoyok'-a (will be)"
    },
    {
      id: "phr_2",
      category: "Complex Administrative",
      hi: "सभी लोग गाँव के विकास कार्यों की योजना बनाने के लिए उपस्थित रहें।",
      en: "Everyone should be present to plan the development work of the village.",
      sa_dev: "सानाम होड़ आतो रेआक् लाहा लागीत् दुड़ुप् रेको सेलेदोक्-मा।",
      logic: "sanam hor' (all people) + ato reak' laha lagit' (for progress of village) + durup' re-ko (in meeting they) + seledok'-ma (may they be present)"
    },
    {
      id: "phr_3",
      category: "Complex Administrative",
      hi: "सरकार गाँव की सड़कों और नालियों की मरम्मत के लिए धन दे रही है।",
      en: "The government is providing funds for repairing village roads and drains.",
      sa_dev: "सोरकार आतो दहार आर नाला को साजाव लागीत् आचेल ए एमाबोनकाना।",
      logic: "Sorkar + ato dahar ar nala ko (roads and drains) + sajav lagit' (for repairing) + achel (wealth/money) + e em-abon-kana (giving us all)"
    },
    {
      id: "phr_4",
      category: "Complex Administrative",
      hi: "कल तुमने जो ज़मीन का मामला दर्ज किया था, उसे सुलझाने के लिए तहसीलदार आ रहे हैं।",
      en: "The Tehsildar is coming to settle the land dispute you registered yesterday.",
      sa_dev: "होला जेम हासा माम्ला ओलाकादा, ओना सोरोजाउ लागीत् आमुलाए हिजुककाना।",
      logic: "hola (yesterday) + jem (relative you) + hasa mamla (land case) + ol-akada (written) + ona sarjau lagit' (for settling that) + amla-e (official + he) + hejuk-kana (coming)"
    },
    {
      id: "phr_5",
      category: "Complex Administrative",
      hi: "इस ज़मीन का सीमांकन दोनों भाइयों की मौजूदगी में होना चाहिए।",
      en: "The demarcation of this land should happen in the presence of both brothers.",
      sa_dev: "नोआ हासा रेआक् सीमारेका बारिया बोएहा को ताहेन् रे होयोक्आ।",
      logic: "noa hasa reak' (this land's) + seema-reka (demarcation) + barea boeha ko (two brothers) + tahen-re (presence in) + hoyok'-a (shall happen)"
    },
    {
      id: "phr_6",
      category: "Complex Administrative",
      hi: "क्या आपके पास ज़मीन का पट्टा और लगान की रसीद है?",
      en: "Do you have the land lease document and tax receipt?",
      sa_dev: "चेत् आम ठेन हासा रेआक् पाट्टा आर मालगुजारी रसीद मेनाक्आ?",
      logic: "chet' (what) + am then (with you) + hasa reak' (of land) + patta ar malgujari rasid + menak'-a (exists)"
    },
    {
      id: "phr_7",
      category: "Complex Administrative",
      hi: "ज़मीन की गलत मापी के खिलाफ अंचल अधिकारी के पास आवेदन दें।",
      en: "Submit an application to the Circle Officer against wrong land measurement.",
      sa_dev: "हासा बाड़िच् लेखा लागीत् सोरकार रेन आमुला ठेन लई-मे।",
      logic: "hasa bar'ic' lekha lagit' (for wrong land measurement) + Sorkar ren amla then (to gov official) + lai-me (submit application/report)"
    },
    {
      id: "phr_8",
      category: "Complex Administrative",
      hi: "उसने मेरी संपत्ति चुराई और गाँव से भाग गया।",
      en: "He stole my property and fled from the village.",
      sa_dev: "इञाक् आचेल ए कोम्ब्रो केत्-आ आर आतो खोन ए भागावएना।",
      logic: "iñak' (my) + achel (property) + e (he) + kombro-ket'-a (stole) + ar (and) + ato khon (from village) + e bhagav-ena (ran away)"
    },
    {
      id: "phr_9",
      category: "Complex Administrative",
      hi: "मैंने उसे चोरी का माल जंगल में छुपाते हुए रंगे हाथों पकड़ा।",
      en: "I caught him red-handed hiding the stolen goods in the forest.",
      sa_dev: "कोम्ब्रो साहाने बीर रे उकूँ जोख्इञ साप् केदेया।",
      logic: "kombro sahan (stolen wood/goods) + bir re (in forest) + ukuñ jokh-iñ (while hiding + I) + sap'-kede-a (caught him animate)"
    },
    {
      id: "phr_10",
      category: "Complex Administrative",
      hi: "अदालत ने आरोपी को चेतावनी देकर गवाहों के सामने छोड़ दिया।",
      en: "The court released the accused in front of witnesses after giving a warning.",
      sa_dev: "अदालत दो कोम्ब्रो होड़ सिखाउना एमादेकाते साक्ही को सामाङरेए आढ़ाक् केदेया।",
      logic: "Adalat + kombro hor' (accused) + sikhauna em-ade-kate (after warning him) + sakhi ko samang-re-e (witnesses presence in + he) + arak'-kede-a (released him)"
    },
    {
      id: "phr_11",
      category: "Complex Administrative",
      hi: "अपनी सुरक्षा के लिए पुलिस थाने में लिखित शिकायत दर्ज कराएं।",
      en: "Lodge a written complaint at the police station for your safety.",
      sa_dev: "आमारेक् बांचाओ लागीत् थाना रे लई ओल् मे।",
      logic: "amarek' banchao lagit' (for your saving/protection) + thana re (in police station) + lai ol me (report write)"
    },
    {
      id: "phr_12",
      category: "Complex Administrative",
      hi: "गाँव के स्वास्थ्य केंद्र में हर बुधवार को बच्चों को टीका लगाया जाता है।",
      en: "Children are vaccinated every Wednesday at the village health center.",
      sa_dev: "आतो रान ओड़ाक् रे सानाम बुधवार गिदरा को सुई एमाकोया को।",
      logic: "ato ran-orak' re (in village hospital) + sanam budhbar (every Wednesday) + gidra ko (children) + sui em-ako-ya-ko (give them vaccination)"
    },
    {
      id: "phr_13",
      category: "Complex Administrative",
      hi: "अगर कोई व्यक्ति गंभीर रूप से बीमार है, तो उसे तुरंत बड़े अस्पताल ले जाएं।",
      en: "If a person is seriously ill, take them to a major hospital immediately.",
      sa_dev: "जोदि ओकोए होड़ जोर ए रुआक्-कानखान, ओनी लोगोन मारांग अस्पताल ते इदीयेमे।",
      logic: "jodi (if) + okoe hor' (any person) + jor-e (heavily + he) + ruak'-kan-khan (if sick), oni (him) + logon (quickly) + marang hospital te (to big hospital) + idi-ye-me (take him)"
    },
    {
      id: "phr_14",
      category: "Complex Administrative",
      hi: "डॉक्टर ने मरीज को दिन में तीन बार गर्म पानी के साथ दवा खाने को कहा है।",
      en: "The doctor asked the patient to take medicine with warm water three times a day.",
      sa_dev: "दाक्तार दो रुआक् होड़ गेल पेया बेला लोलो दाक् सालाक् रान जोम ए मेनादेया।",
      logic: "Daktar + ruak' hor' (sick person) + pe bela (three times) + lolo dak' salak' (warm water with) + ran jom (eat medicine) + e men-ade-a (he told him)"
    },
    {
      id: "phr_15",
      category: "Complex Administrative",
      hi: "विधवा और वृद्ध महिलाओं को हर महीने पेंशन की राशि दी जाएगी।",
      en: "Widowed and elderly women will receive pension money every month.",
      sa_dev: "राँडी आर हाड़ाम अइमाई को सानाम चांदो सोरकार पेंशन को नाम-आ।",
      logic: "randi ar haram aimai ko (widowed and old women) + sanam chando (every month) + Sorkar pension ko nam-a (will receive gov pension)"
    },
    {
      id: "phr_16",
      category: "Complex Administrative",
      hi: "जिसके पास राशन कार्ड है, उसे गाँव की दुकान से सस्ता अनाज मिलेगा।",
      en: "Whoever has a ration card will get cheap food grain from the village shop.",
      sa_dev: "जाहाँय ठेन रसीद मेनाक्आ, ओनी आतो दोकान खोन अल्गा दाम् ते दाका होड़ोए नाम-आ।",
      logic: "jahãy then (whoever has) + rasid (ration card/slip) + menak'-a (exists), oni (he) + ato dokan khon (from village shop) + alga dam te (at cheap rate) + daka horo-e (rice/paddy + he) + nam-a (will get)"
    },
    {
      id: "phr_17",
      category: "Complex Administrative",
      hi: "सभी किसानों को धान बोने के लिए कृषि विभाग से मुफ्त बीज मिलेंगे।",
      en: "All farmers will receive free seeds from the agriculture department to sow paddy.",
      sa_dev: "सानाम चासी को हुड़ु एरोक् लागीत् सोरकार ठेन खोन बानूक् दाम् ते इटा को नाम-आ।",
      logic: "sanam chasi ko (all farmers) + huru erok' lagit' (for sowing paddy) + Sorkar ren then khon (from gov) + banuk' dam te (at zero price/free) + ita ko (seeds) + nam-a (will get)"
    },
    {
      id: "phr_18",
      category: "Complex Administrative",
      hi: "यदि आप ग्राम सभा की बैठक में उपस्थित नहीं होंगे, तो आपकी अनुपस्थिति में लिए गए निर्णय आपको मानने होंगे।",
      en: "If you are not present in the Gram Sabha meeting, you will have to accept the decisions taken in your absence.",
      sa_dev: "जोदि आतो दुड़ुप् रे बाम ताहेन् खान, आमाक् बानूक् रेआक् गालमाराव आम गे मानाओ होयोक्तामा।",
      logic: "jodi (if) + ato durup' re (in village assembly) + bam tahen khan (if you are not present), amak' banuk' reak' (of your absence) + galmarao (talks/decisions) + am ge (you only) + manao hoyok'-tama (will have to accept)"
    },
    {
      id: "phr_19",
      category: "Complex Administrative",
      hi: "अंचल अधिकारी ने चेतावनी दी है कि सरकारी भूमि पर अतिक्रमण करने वालों पर कानूनी कार्रवाई की जाएगी।",
      en: "The Circle Officer warned that legal action will be taken against government land encroachers.",
      sa_dev: "सोरकार आमुलाए सिखाउना एमाकादा जे सोरकार हासा रे एसेत् होड़ को अदालत ते को इदीकोवा।",
      logic: "Sorkar amla-e (official + he) + sikhauna em-akada (warning given) + Sorkar hasa re (on gov land) + eset' hor' ko (encroaching people) + adalat te (to court) + ko idi-ko-ya (they will take them)"
    },
    {
      id: "phr_20",
      category: "Complex Administrative",
      hi: "गर्भवती महिलाओं को पोषण आहार की सहायता के लिए महिला एवं बाल विकास विभाग से वित्तीय सहायता दी जाएगी।",
      en: "Pregnant women will receive financial assistance from the department for nutrition.",
      sa_dev: "दुमुर अइमाई को बुगी जोमाक् लागीत् सोरकार ठेन खोन आचेल को नाम-आ।",
      logic: "dumur aimai ko (pregnant/expecting women) + bugi jomak' lagit' (for good food/nutrition) + Sorkar then khon (from gov) + achel (wealth/assistance) + ko nam-a (they will get)"
    },
    // Permutations
    { id: "phr_p1", category: "Slot-Filling Permutation", hi: "मुखिया आ रहा है।", en: "The headman is coming.", sa_dev: "मांझी दो हिजुककानाए।", logic: "[Subject Noun: मांझी] + [Particle: do] + [Verb: हिजुककानाए]" },
    { id: "phr_p2", category: "Conditional Permutation", hi: "अगर मुखिया आ रहा है, तो मैं जाऊंगा।", en: "If the headman is coming, then I will go.", sa_dev: "जोदि मांझी ए हिजुककानाएखान, इञ चालाकाञ।", logic: "jodi + मांझी + e + हिजुककानाए + khan + In + chalak'-a-ñ" },
    { id: "phr_p3", category: "Interrogative Permutation", hi: "मुखिया कहाँ आ रहा है?", en: "Where is the headman coming?", sa_dev: "मांझी दो ओकारे ए हिजुककानाए?", logic: "मांझी + do + okare (where) + e + हिजुककानाए" },
    { id: "phr_p4", category: "Slot-Filling Permutation", hi: "अधिकारी काम कर रहा है।", en: "The official is working.", sa_dev: "आमुला दो कामीकानाए।", logic: "[Subject Noun: आमुला] + [Particle: do] + [Verb: कामीकानाए]" },
    { id: "phr_p5", category: "Conditional Permutation", hi: "अगर डॉक्टर देख रहा है, तो मैं जाऊंगा।", en: "If the doctor is seeing, then I will go.", sa_dev: "जोदि दाक्तार ए नेलेतकानाएखान, इञ चालाकाञ।", logic: "jodi + दाक्तार + e + नेलेतकानाए + khan + In + chalak'-a-ñ" },
    { id: "phr_p6", category: "Interrogative Permutation", hi: "किसान कहाँ काम कर रहा है?", en: "Where is the farmer working?", sa_dev: "चासी दो ओकारे ए कामीकानाए?", logic: "चासी + do + okare + e + कामीकानाए" }
  ],
  conjugation_templates: [
    { id: "conj_1", root_sa: "दाल", tense: "present_continuous", conjugated: "दालेदेकानाञ", meaning_hi: "मैं उसे मार रहा हूँ (I am striking him)" },
    { id: "conj_2", root_sa: "नेल", tense: "present_continuous", conjugated: "नेलेत्कानाए", meaning_hi: "वह देख रहा है (He/She is looking)" },
    { id: "conj_3", root_sa: "जोक्", tense: "reciprocal_derived", conjugated: "जोनोक्", meaning_hi: "झाडू (Broom - Instrument noun derived from verb 'sweeping')" },
    { id: "conj_4", root_sa: "दाल", tense: "reciprocal", conjugated: "दापाल", meaning_hi: "एक-दूसरे से मारना/झगड़ना (To strike each other)" }
  ]
};

export default optimizedVocabData;
