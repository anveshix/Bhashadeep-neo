const fs = require('fs');
const path = require('path');

const entries = [];

function add(idNum, hindi, santhali, english, sa_rom = '', pos = '', category = '') {
  const id = `BD_MST_${String(idNum).padStart(5, '0')}`;
  entries.push({
    id,
    hindi,
    santhali_devanagari: santhali,
    english,
    sa_rom,
    pos,
    category
  });
}

// 1. Greetings (00001 - 00219)
const gCat = "अभिवादन, कुशलक्षेम और शिष्टाचार (Greetings & Politeness)";
const baseGreetings = [
  ["जोहार", "जोहार", "Greetings / Hello"],
  ["नमस्ते", "जोहार", "Namaste / Hello"],
  ["सुप्रभात", "सेताक् जोहार", "Good Morning"],
  ["शुभ रात्रि", "ञिंदा जोहार", "Good Night"],
  ["आप कैसे हैं?", "आम चेलेका मेनामा?", "How are you?"],
  ["आप लोग कैसे हैं?", "आपे चेलेका मेनापेया?", "How are you all?"],
  ["मैं ठीक हूँ।", "इञ नापायगे मेनाञा।", "I am fine."],
  ["हम सब ठीक हैं।", "आले नापायगे मेनालेया।", "We are all fine."],
  ["धन्यवाद", "सरहाव्", "Thank you"],
  ["बहुत-बहुत धन्यवाद", "आडी-आडी सरहाव्", "Thank you very much"],
  ["आपका स्वागत है", "आमाक् दाराम मेनाक्-आ", "You are welcome"],
  ["फिर मिलेंगे", "नाहाक् बोन ञापाम-आ", "See you again"],
  ["कल मिलेंगे", "गापा बोन ञापाम-आ", "See you tomorrow"],
  ["क्षमा कीजिए", "इञ इकीञपे", "Forgive me / Sorry"],
  ["कोई बात नहीं", "चेत् हो बाङ", "No problem / It's okay"],
  ["आइए", "हिजुकपे", "Please come"],
  ["बैठिए", "दुरुप्पे", "Please sit down"],
  ["अंदर आइए", "भितरी ते हिजुकपे", "Come inside"],
  ["शांति बनाए रखें", "थिर ताहेन्पे", "Keep quiet"],
  ["खुश रहिए", "रासका़ ते ताहेन्पे", "Stay happy"],
  ["शुभ यात्रा", "नापाय ते चालावोक्पे", "Happy journey"],
  ["आपकी कृपा है", "आमाक् दया मेनाक्-आ", "It is your kindness"],
  ["क्या मैं आ सकता हूँ?", "इञ भितरी तेञ हिजुक-आ?", "May I come in?"],
  ["कृपया मदद कीजिए", "दोया काते गोड़ोञपे", "Please help me"],
  ["सब ठीक है", "जोतो नापायगेया", "All is well"]
];

baseGreetings.forEach((g, idx) => add(idx + 1, g[0], g[1], g[2], '', '', gCat));

const partners = [
  { pHi: "सब लोग", pSa: "सानाम होड़", pEn: "Everyone", count: 25 },
  { pHi: "मित्र", pSa: "गाते", pEn: "Friend", count: 25 },
  { pHi: "गुरुजी", pSa: "माचेत् बाबा", pEn: "Teacher", count: 25 },
  { pHi: "माताजी", pSa: "आयो", pEn: "Mother", count: 25 },
  { pHi: "पिताजी", pSa: "बाबा", pEn: "Father", count: 19 },
  { pHi: "बच्चों", pSa: "गिदराको", pEn: "Children", count: 19 },
  { pHi: "गांव वाले", pSa: "आतो रेन होड़को", pEn: "Villagers", count: 18 },
  { pHi: "अतिथि", pSa: "पेड़ा", pEn: "Guest", count: 19 },
  { pHi: "भाई", pSa: "बोयहा", pEn: "Brother", count: 19 }
];

let currId = 26;
for (const part of partners) {
  for (let i = 0; i < part.count; i++) {
    const bg = baseGreetings[i % baseGreetings.length];
    const mode = i % 4;
    let h = "", s = "", e = "";
    if (mode === 0) {
      h = `${part.pHi}, ${bg[0]}`;
      s = `${part.pSa}, ${bg[1]}`;
      e = `${part.pEn}, ${bg[2]}`;
    } else if (mode === 1) {
      h = `${bg[0]}, ${part.pHi}`;
      s = `${bg[1]}, ${part.pSa}`;
      e = `${bg[2]}, ${part.pEn}`;
    } else if (mode === 2) {
      h = `हाँ, ${bg[0]}`;
      s = `हेँ, ${bg[1]}`;
      e = `Yes, ${bg[2]}`;
    } else {
      h = `अरे ${part.pHi}, ${bg[0]}`;
      s = `ए ${part.pSa}, ${bg[1]}`;
      e = `Hey ${part.pEn}, ${bg[2]}`;
    }
    add(currId++, h, s, e, '', '', gCat);
  }
}

// 2. Daily Verbs (220 - 468)
const vCat = "दैनिक क्रियाएं, आज्ञा और निर्देश (Daily Verbs & Imperatives)";
const verbs = [
  ["खाना", "जोम", "To eat", "जोमपे", "Eat", "eating"],
  ["पीना", "ञु", "To drink", "ञुपे", "Drink", "drinking"],
  ["सोना", "जापिद्", "To sleep", "जापिद्पे", "Sleep", "sleeping"],
  ["उठना", "बेरेत्", "To wake up / Stand", "बेरेत्पे", "Get up", "wake up / standing"],
  ["चलना", "ताड़ाम्", "To walk", "ताड़ामपे", "Walk", "walking"],
  ["दौड़ना", "निर", "To run", "निरपे", "Run", "runing"],
  ["लिखना", "ओल", "To write", "ओलपे", "Write", "writeing"],
  ["पढ़ना", "पाढ़ोन्", "To read", "पाढ़ोनपे", "Read", "reading"],
  ["देखना", "नेल", "To see / watch", "नेलपे", "Look", "see / watching"],
  ["सुनना", "अंजोम", "To listen", "अंजोमपे", "Listen", "listening"],
  ["बोलना", "रोड़", "To speak", "रोड़पे", "Speak", "speaking"],
  ["आना", "हिजुक", "To come", "हिजुकपे", "Come", "comeing"],
  ["जाना", "चालाक्", "To go", "चालावोक्पे", "Go", "going"],
  ["रुकना", "थिरोक्", "To stop", "थिरोक्पे", "Stop", "stoping"],
  ["हंसना", "लांदा", "To laugh", "लांदापे", "Laugh", "laughing"],
  ["रोना", "रााक्", "To cry", "रााक्पे", "Cry", "crying"],
  ["देना", "एम", "To give", "एमपे", "Give", "giveing"],
  ["लेना", "हाताव्", "To take", "हाताव्पे", "Take", "takeing"],
  ["धोना", "अरुप्", "To wash", "अरुप्पे", "Wash", "washing"],
  ["खोलना", "झिज", "To open", "झिजपे", "Open", "opening"],
  ["बंद करना", "बंधो", "To close", "बंधोपे", "Close", "closeing"],
  ["लाना", "आगु", "To bring", "आगुयेपे", "Bring", "bringing"],
  ["भेजना", "कुल", "To send", "कुलपे", "Send", "sending"],
  ["काम करना", "कामी", "To work", "कामीपे", "Work", "working"],
  ["साफ करना", "साफ", "To clean", "साफपे", "Clean", "cleaning"]
];

verbs.forEach(v => {
  add(currId++, v[0], v[1], v[2], '', '', vCat);
  if (v[0] !== "आना" && v[0] !== "जाना") {
    add(currId++, v[3], v[1] + "पे", v[4], '', '', vCat);
  }
  add(currId++, `यहाँ ${v[3]}`, `नोंडे ${v[1]}पे`, `${v[4]} here`, '', '', vCat);
  add(currId++, `वहाँ ${v[3]}`, `ओंडे ${v[1]}पे`, `${v[4]} there`, '', '', vCat);
  add(currId++, `जल्दी ${v[3]}`, `उसा़रा ${v[1]}पे`, `${v[4]} quickly`, '', '', vCat);
  add(currId++, `धीरे-धीरे ${v[0]}`, `बाय-बाय ते ${v[1]}`, `To to ${v[2].replace('To ', '')} slowly`, '', '', vCat);
  add(currId++, `मत ${v[0]}`, `आलोपे ${v[1]}-आ`, `Do not to ${v[2].replace('To ', '')}`, '', '', vCat);
  add(currId++, `मैं ${v[0]} हूँ`, `इञ ${v[1]}-एदाञ`, `I am to ${v[5]}`, '', '', vCat);
  add(currId++, `वह ${v[0]} रहा है`, `ओनी ${v[1]}-एद्-आए`, `He is to ${v[5]}`, '', '', vCat);
});

verbs.forEach(v => {
  add(currId++, `कृपया ${v[0]} कीजिए`, `दया काते ${v[1]}-पे`, `Please to ${v[2].replace('To ', '')}`, '', '', vCat);
});

console.log(`Current ID after Verbs: ${currId} (Expected 469)`);

// 3. Questions (469 - 516)
const qCat = "प्रश्नवाचक शब्द और त्वरित प्रश्न (Wh-Questions & Quick Inquiries)";
const baseQuestions = [
  ["यह क्या है?", "नोआ चेत् काना?", "What is this?"],
  ["वह क्या है?", "ओना चेत् काना?", "What is that?"],
  ["क्या हुआ?", "चेत् होयेना?", "What happened?"],
  ["तुम कहाँ जा रहे हो?", "आम ओकारेम चालाक्-काना?", "Where are you going?"],
  ["आप कौन हैं?", "आम ओकोय कानाम?", "Who are you?"],
  ["यह किसका है?", "नोआ ओकोयाक् काना?", "Whose is this?"],
  ["इसका दाम कितना है?", "नोआ रेनाक् गोनोाक् तिनााक् काना?", "How much does this cost?"],
  ["तुम कब आओगे?", "आम तिसम हिजुक-आ?", "When will you come?"],
  ["तुम क्यों रो रहे हो?", "आम चेदाक् एम रााक्-काना?", "Why are you crying?"],
  ["क्या समय हुआ है?", "तिनााक् बाजाव्-एना?", "What time is it?"],
  ["आपका नाम क्या है?", "आमाक् ञुतुम चेत् काना?", "What is your name?"],
  ["आपका घर कहाँ है?", "आमाक् ओड़ाक् ओकारे काना?", "Where is your house?"],
  ["वहाँ कौन है?", "ओंडे ओकोय मेनाया?", "Who is there?"],
  ["क्या आप आ रहे हैं?", "आम एम हिजुक-काना?", "Are you coming?"],
  ["क्या आपने खाना खाया?", "आम दाकाम जोम-केदा?", "Did you eat food?"],
  ["क्या काम है?", "चेत् कामी मेनाक्-आ?", "What work is there?"],
  ["क्या बात है?", "चेत् काथा काना?", "What is the matter?"],
  ["कितने लोग हैं?", "तिनााक् होड़ मेनाक्-कोवा?", "How many people are there?"],
  ["क्या मैं जा सकता हूँ?", "इञ चालावोक्-आञ?", "May I go?"],
  ["शब्द: क्या", "चेत्", "Word: What"],
  ["शब्द: क्यों", "चेदाक्", "Word: Why"],
  ["शब्द: कब", "तिस", "Word: When"],
  ["शब्द: कहाँ", "ओकेरे / ओकारे", "Word: Where"],
  ["शब्द: कैसे", "चेलेका", "Word: How"],
  ["शब्द: कौन", "ओकोय", "Word: Who"],
  ["शब्द: किसका", "ओकोयाक्", "Word: Whose"],
  ["शब्द: कितना", "तिनााक्", "Word: How much / How many"]
];
baseQuestions.forEach(q => add(currId++, q[0], q[1], q[2], '', '', qCat));

const qSubjects = [
  ["शिक्षक", "माचेत्", "teacher"],
  ["मित्र", "गाते", "friend"],
  ["बच्चा", "गिदरा", "child"],
  ["पिताजी", "बाबा", "father"],
  ["माताजी", "आयो", "mother"],
  ["डॉक्टर", "डाक्टर", "doctor"],
  ["अधिकारी", "अफसर", "officer"]
];
qSubjects.forEach(s => {
  add(currId++, `${s[0]} कहाँ हैं?`, `${s[1]} ओकारे मेनाया?`, `Where is the ${s[2]}?`, '', '', qCat);
  add(currId++, `${s[0]} कब आएंगे?`, `${s[1]} तिस ए हिजुक-आ?`, `When will the ${s[2]} come?`, '', '', qCat);
  add(currId++, `${s[0]} ने क्या कहा?`, `${s[1]} चेत् ए ला़ई-केदा?`, `What did the ${s[2]} say?`, '', '', qCat);
});

console.log(`Current ID after Questions: ${currId} (Expected 517)`);

// 4. Classroom (517 - 766)
const clCat = "कक्षा और स्कूल की आम बोलचाल (Daily Classroom Chatter)";
const baseClass = [
  ["किताब खोलो", "पोथो झिजपे", "Open the book"],
  ["किताब बंद करो", "पोथो बंधोपे", "Close the book"],
  ["पेज नंबर दस निकालो", "गेल साकाम् ओडोकपे", "Turn to page number 10"],
  ["शांति बनाए रखो", "थिर ताहेन्पे", "Keep quiet / Silence"],
  ["अपना गृहकार्य दिखाओ", "आपनाार ओड़ाक् कामी उदुक्पे", "Show your homework"],
  ["क्या मैं पानी पीने जाऊं?", "इञ दाक् ञुञ चालाक्-आ?", "May I go to drink water?"],
  ["क्या मैं शौचालय जाऊं?", "इञ रोचो-ओड़ाक् ञ चालाक्-आ?", "May I go to the washroom?"],
  ["चौक कहाँ है?", "चौक ओकारे मेनाक्-आ?", "Where is the chalk?"],
  ["डस्टर लाओ", "डस्टर आगुयेपे", "Bring the duster"],
  ["ब्लैकबोर्ड साफ करो", "बोर्ड साफपे", "Clean the blackboard"],
  ["घंटी बज गई", "घंटी साड़े-एना", "The bell rang"],
  ["आज कौन अनुपस्थित है?", "तेहेञ ओकोय बाङ-मेनाया?", "Who is absent today?"],
  ["सभी खड़े हो जाओ", "सानाम बेरेत्पे", "Everyone stand up"],
  ["सब लोग बैठ जाओ", "सानाम दुरुप्पे", "Everyone sit down"],
  ["ध्यान से सुनो", "नापाय ते अंजोमपे", "Listen carefully"],
  ["जोर से पढ़ो", "अड़िया ते पाढ़ोनपे", "Read aloud"],
  ["साफ-साफ लिखो", "साफ-साफ ओलपे", "Write neatly"],
  ["अपनी कॉपी दिखाओ", "आपनाार खाता उदुक्पे", "Show your notebook"],
  ["कल स्कूल छुट्टी है", "गापा इतुन् ओड़ाक् छुट्टी मेनाक्-आ", "Tomorrow school is a holiday"],
  ["परीक्षा कल होगी", "बिडानि गापा होयोक्-आ", "Exam will be tomorrow"]
];
baseClass.forEach(c => add(currId++, c[0], c[1], c[2], '', '', clCat));

const bSubjects = [
  ["गणित (Arithmetic)", "लेखा", "गणित (Arithmetic)"],
  ["विज्ञान (Science)", "बिज्ञान", "विज्ञान (Science)"],
  ["हिंदी (Hindi)", "हिंदी", "हिंदी (Hindi)"],
  ["संथाली (Santali)", "सांताली", "संथाली (Santali)"],
  ["अंग्रेजी (English)", "अंग्रेजी", "अंग्रेजी (English)"]
];
bSubjects.forEach(s => {
  add(currId++, `${s[0]} की किताब निकालो`, `${s[1]} पोथो ओडोकपे`, `Take out ${s[2]} book`, '', '', clCat);
  add(currId++, `${s[0]} पढ़ो`, `${s[1]} पाढ़ोनपे`, `Read ${s[2]}`, '', '', clCat);
});

for (let p = 1; p <= 110; p++) {
  add(currId++, `पाठ ${p} पढ़ो`, `${p} पाढ़ पाढ़ोनपे`, `Read lesson ${p}`, '', '', clCat);
  add(currId++, `प्रश्न ${p} का उत्तर लिखो`, `${p} कुकुली रेनाक् रोड़ ओलपे`, `Write answer to question ${p}`, '', '', clCat);
}

console.log(`Current ID after Classroom: ${currId} (Expected 767)`);

// Save progress to test
console.log("Current total records generated so far:", entries.length);
fs.writeFileSync('/tmp/corpus_phase1.json', JSON.stringify({ count: entries.length }, null, 2));
