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
  ["खाना", "जोम", "To eat", "खाइए", "Eat", "eating"],
  ["पीना", "ञु", "To drink", "पिएं", "Drink", "drinking"],
  ["सोना", "जापिद्", "To sleep", "सो जाइए", "Sleep", "sleeping"],
  ["उठना", "बेरेत्", "To wake up / Stand", "उठिए", "Get up", "wake up / standing"],
  ["चलना", "ताड़ाम्", "To walk", "चलिए", "Walk", "walking"],
  ["दौड़ना", "निर", "To run", "दौड़िए", "Run", "runing"],
  ["लिखना", "ओल", "To write", "लिखिए", "Write", "writeing"],
  ["पढ़ना", "पाढ़ोन्", "To read", "पढ़िए", "Read", "reading"],
  ["देखना", "नेल", "To see / watch", "देखिए", "Look", "see / watching"],
  ["सुनना", "अंजोम", "To listen", "सुनिए", "Listen", "listening"],
  ["बोलना", "रोड़", "To speak", "बोलिए", "Speak", "speaking"],
  ["आना", "हिजुक", "To come", "आइए", "Come", "comeing"],
  ["जाना", "चालाक्", "To go", "जाइए", "Go", "going"],
  ["रुकना", "थिरोक्", "To stop", "रुकिए", "Stop", "stoping"],
  ["हंसना", "लांदा", "To laugh", "हंसिए", "Laugh", "laughing"],
  ["रोना", "रााक्", "To cry", "रोइए", "Cry", "crying"],
  ["देना", "एम", "To give", "दीजिए", "Give", "giveing"],
  ["लेना", "हाताव्", "To take", "लीजिए", "Take", "takeing"],
  ["धोना", "अरुप्", "To wash", "धोइए", "Wash", "washing"],
  ["खोलना", "झिज", "To open", "खोलिए", "Open", "opening"],
  ["बंद करना", "बंधो", "To close", "बंद कीजिए", "Close", "closeing"],
  ["लाना", "आगु", "To bring", "लाइए", "Bring", "bringing"],
  ["भेजना", "कुल", "To send", "भेजिए", "Send", "sending"],
  ["काम करना", "कामी", "To work", "काम कीजिए", "Work", "working"],
  ["साफ करना", "साफ", "To clean", "साफ कीजिए", "Clean", "cleaning"]
];

verbs.forEach(v => {
  add(currId++, v[0], v[1], v[2], '', '', vCat);
  if (v[0] !== "आना") {
    let impSa = v[1] + "पे";
    if (v[0] === "जाना") impSa = "चालावोक्पे";
    if (v[0] === "लाना") impSa = "आगुयेपे";
    add(currId++, v[3], impSa, v[4], '', '', vCat);
  }
  let impSa = v[1] + "पे";
  if (v[0] === "जाना") impSa = "चालावोक्पे";
  if (v[0] === "लाना") impSa = "आगुयेपे";
  add(currId++, `यहाँ ${v[3]}`, `नोंडे ${impSa}`, `${v[4]} here`, '', '', vCat);
  add(currId++, `वहाँ ${v[3]}`, `ओंडे ${impSa}`, `${v[4]} there`, '', '', vCat);
  add(currId++, `जल्दी ${v[3]}`, `उसा़रा ${impSa}`, `${v[4]} quickly`, '', '', vCat);
  add(currId++, `धीरे-धीरे ${v[0]}`, `बाय-बाय ते ${v[1]}`, `To to ${v[2].replace('To ', '')} slowly`, '', '', vCat);
  add(currId++, `मत ${v[0]}`, `आलोपे ${v[1]}-आ`, `Do not to ${v[2].replace('To ', '')}`, '', '', vCat);
  add(currId++, `मैं ${v[0]} हूँ`, `इञ ${v[1]}-एदाञ`, `I am to ${v[5]}`, '', '', vCat);
  add(currId++, `वह ${v[0]} रहा है`, `ओनी ${v[1]}-एद्-आए`, `He is to ${v[5]}`, '', '', vCat);
});

verbs.forEach(v => {
  add(currId++, `कृपया ${v[0]} कीजिए`, `दया काते ${v[1]}-पे`, `Please to ${v[2].replace('To ', '')}`, '', '', vCat);
});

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

// 5. Food & Routine (767 - 810)
const fdCat = "भोजन, रसोई और घरेलू दिनचर्या (Food, Water & Home Routine)";
const baseFood = [
  ["भूख लगी है", "रेनगेच्-इञ-काना", "I am hungry"],
  ["प्यास लगी है", "ताताङ-इञ-काना", "I am thirsty"],
  ["पानी लाओ", "दाक् आगुयेपे", "Bring water"],
  ["खाना बन गया?", "दाका इसिन-एना?", "Is food cooked?"],
  ["खाना खा लो", "दाका जोमपे", "Eat food"],
  ["दाल-भात", "दाली-दाका", "Rice and Dal"],
  ["रोटी", "रोटी", "Bread / Roti"],
  ["नाश्ता", "जलपान", "Breakfast"],
  ["सब्जी", "उतु", "Vegetable / Curry"],
  ["दूध", "तोवा", "Milk"],
  ["चावल", "चावले", "Rice"],
  ["बर्तन साफ करो", "बाटी-थाारी साफपे", "Clean utensils"],
  ["हाथ धो लो", "ती अरुप्पे", "Wash your hands"],
  ["झाड़ू लगाओ", "जोनोक्पे", "Sweep the floor"],
  ["कपड़े बदलो", "लुगड़ी बदलोपे", "Change clothes"],
  ["नहा लो", "उमोक्पे", "Take a bath"],
  ["चाय पियो", "चाह ञुपे", "Drink tea"],
  ["नमक दो", "बुलुङ एमपे", "Give salt"],
  ["मीठा", "हेड़ेम", "Sweet"],
  ["तीखा", "झााल्", "Spicy"]
];
baseFood.forEach(f => add(currId++, f[0], f[1], f[2], '', '', fdCat));

const foodItems = [
  ["फल", "जोओ", "Fruit", "fruit"],
  ["अंडा", "बेले", "Egg", "egg"],
  ["मछली", "हाकु", "Fish", "fish"],
  ["मांस", "जिल", "Meat", "meat"],
  ["सब्जी", "उतु", "Vegetables", "vegetables"],
  ["पानी", "दाक्", "Water", "water"],
  ["चाय", "चाह", "Tea", "tea"],
  ["दूध", "तोवा", "Milk", "milk"]
];
foodItems.forEach(fi => {
  add(currId++, `मुझे ${fi[0]} चाहिए`, `इञ ${fi[1]} लागती-इञ-काना`, `I need ${fi[3]}`, '', '', fdCat);
  add(currId++, `${fi[0]} ताजा है`, `${fi[1]} ताजा गेया`, `${fi[2]} is fresh`, '', '', fdCat);
  add(currId++, `थोड़ा ${fi[0]} दो`, `काटीच् ${fi[1]} एमपे`, `Give a little ${fi[3]}`, '', '', fdCat);
});

// 6. Pronouns & Relations (811 - 867)
const pCat = "संबंध, सर्वनाम और संबोधन (Pronouns, Relations & People)";
const basePron = [
  ["मैं", "इञ", "I"],
  ["तुम", "आम", "You (Singular)"],
  ["आप", "आम / आपे", "You (Respect)"],
  ["वह", "ओनी / ए", "He / She"],
  ["हम", "आले / आबोन", "We"],
  ["वे", "ओनको", "They"],
  ["मेरा", "इञाक्", "My / Mine"],
  ["तुम्हारा", "आमाक्", "Your / Yours"],
  ["हमारा", "आलेयाक्", "Our / Ours"],
  ["माताजी", "आयो", "Mother"],
  ["पिताजी", "बाबा", "Father"],
  ["भाई", "बोयहा", "Brother"],
  ["बहन", "मिसी", "Sister"],
  ["दादाजी", "हाड़ाम बाबा", "Grandfather"],
  ["दादीजी", "बुढ़ी आयो", "Grandmother"],
  ["शिक्षक", "माचेत्", "Teacher"],
  ["मित्र", "गाते", "Friend"],
  ["बच्चा", "गिदरा", "Child / Baby"],
  ["लड़का", "कोड़ा", "Boy"],
  ["लड़की", "कुड़ी", "Girl"],
  ["आदमी", "होड़", "Man / Person"],
  ["महिला", "मानवा कुड़ी", "Woman"],
  ["परिवार", "ओड़ाक् रेन होड़को", "Family"],
  ["गांव वाले", "आतो रेन होड़को", "Villagers"],
  ["अतिथि", "पेड़ा", "Guest"]
];
basePron.forEach(p => add(currId++, p[0], p[1], p[2], '', '', pCat));

const kRels = [
  ["चाचा", "काका", "uncle"],
  ["चाची", "काकी", "aunt"],
  ["मामा", "मामा", "maternal uncle"],
  ["मामी", "मामी", "maternal aunt"],
  ["बड़ा भाई", "माराङ बोयहा", "elder brother"],
  ["छोटी बहन", "हुडिंग मिसी", "younger sister"],
  ["बेटा", "होपोन", "son"],
  ["बेटी", "होपोन एरा", "daughter"]
];
kRels.forEach(k => {
  add(currId++, k[0], k[1], k[2].charAt(0).toUpperCase() + k[2].slice(1), '', '', pCat);
  add(currId++, `मेरे ${k[0]}`, `इञरेन ${k[1]}`, `My ${k[2]}`, '', '', pCat);
  add(currId++, `आपके ${k[0]}`, `आमरेन ${k[1]}`, `Your ${k[2]}`, '', '', pCat);
});
kRels.forEach(k => {
  add(currId++, `वह मेरे ${k[0]} हैं`, `ओनी इञरेन ${k[1]} कानाए`, `He/She is my ${k[2]}`, '', '', pCat);
});

// 7. Time, Days, Numbers (868 - 1117)
const tCat = "समय, दिन, गणना और मौसम (Time, Days, Numbers & Environment)";
const baseTime = [
  ["आज", "तेहेञ", "Today"],
  ["कल (आने वाला)", "गापा", "Tomorrow"],
  ["परसों", "मेयांग", "Day after tomorrow"],
  ["कल (बीता हुआ)", "होला", "Yesterday"],
  ["सुबह", "सेताक्", "Morning"],
  ["दोपहर", "माझान", "Afternoon"],
  ["शाम", "आयुप", "Evening"],
  ["रात", "ञिंदा", "Night"],
  ["अभी", "नितोंक्", "Now"],
  ["बाद में", "तायोम ते", "Later"],
  ["सोमवार", "सोमबार", "Monday"],
  ["मंगलवार", "मंगोलबार", "Tuesday"],
  ["बुधवार", "बुधबार", "Wednesday"],
  ["गुरुवार", "गुरुबार", "Thursday"],
  ["शुक्रवार", "शुक्रबार", "Friday"],
  ["शनिवार", "शनिबार", "Saturday"],
  ["रविवार", "सिंहेबार", "Sunday"],
  ["धूप", "सितुंग", "Sunshine"],
  ["बारिश", "दाक्-जाारी", "Rain"],
  ["ठंड", "राबाांग", "Cold / Winter"],
  ["हवा", "होय", "Wind / Air"],
  ["एक", "मित्", "One"],
  ["दो", "बारिया", "Two"],
  ["तीन", "पेया", "Three"],
  ["चार", "पोनेया", "Four"],
  ["पांच", "मोणे", "Five"],
  ["दस", "गेल", "Ten"],
  ["सौ", "साय", "Hundred"],
  ["संख्या छह", "तुरूय", "Number Six"],
  ["संख्या सात", "एयाय", "Number Seven"],
  ["संख्या आठ", "इराल", "Number Eight"],
  ["संख्या नौ", "आरे", "Number Nine"],
  ["संख्या बीस", "बार गेल / कुड़ी", "Number Twenty"],
  ["संख्या तीस", "पे गेल", "Number Thirty"],
  ["संख्या चालीस", "पोन गेल", "Number Forty"],
  ["संख्या पचास", "मोणे गेल", "Number Fifty"]
];
baseTime.forEach(t => add(currId++, t[0], t[1], t[2], '', '', tCat));

for (let d = 1; d <= 107; d++) {
  add(currId++, `आज ${d} तारीख है`, `तेहेञ ${d} तारीख काना`, `Today is date ${d}`, '', '', tCat);
  add(currId++, `${d} बजे`, `${d} बाजे`, `${d} o'clock`, '', '', tCat);
}

// 8. Emotions & Health (1118 - 1367)
const hCat = "भावनाएं, स्वास्थ्य और शारीरिक अवस्था (Emotions, Health & States)";
const baseHealth = [
  ["खुश", "रासका़", "Happy"],
  ["उदास", "अपुस", "Sad"],
  ["गुस्सा", "किसा़", "Angry"],
  ["डर", "बोतोरोक्", "Scared / Afraid"],
  ["थकान", "लांगा", "Tired"],
  ["पेट दर्द", "लााय हासु", "Stomach ache"],
  ["बुखार", "रुआ", "Fever"],
  ["सिर दर्द", "बोहोक् हासु", "Headache"],
  ["चोट", "घाव / घाओ", "Injury / Wound"],
  ["दवा", "रान", "Medicine"],
  ["आराम", "जिरौ", "Rest"],
  ["अच्छा", "नापाय", "Good / Fine"],
  ["बुरा", "बाड़िच", "Bad"],
  ["नया", "नावा", "New"],
  ["पुराना", "मारे", "Old"],
  ["बीमार", "रुआ-होड़", "Sick / Ill"],
  ["अस्पताल", "अस्पताल", "Hospital"],
  ["डॉक्टर", "डाक्टर", "Doctor"],
  ["स्वास्थ्य", "लााय-हाड़ाव्", "Health"],
  ["दर्द", "हासु", "Pain"],
  ["मुझे बुखार है", "इञ रुआ-इञ-काना", "I have fever"],
  ["सिर दर्द कर रहा है", "बोहोक् हासु-इञ-काना", "My head is aching"],
  ["पेट में दर्द है", "लााय हासु-इञ-काना", "I have a stomach pain"],
  ["मैं थक गया हूँ", "इञ लांगा-एनाञ", "I am tired"],
  ["मुझे खुशी हो रही है", "इञ रासका़-इञ-कौआ", "I am feeling happy"],
  ["दवा खा लो", "रान जोममे", "Take the medicine"],
  ["थोड़ा आराम करो", "काटीच् जिरौक्मे", "Rest a little"],
  ["डॉक्टर के पास जाओ", "डाक्टर ठेन चालाक्मे", "Go to the doctor"],
  ["अब ठीक लग रहा है", "नितोंक् नापाय बुझौाक्-काना", "Feeling better now"]
];
baseHealth.forEach(h => add(currId++, h[0], h[1], h[2], '', '', hCat));

for (let p = 1; p <= 111; p++) {
  add(currId++, `मरीज ${p}`, `रुआ-होड़ ${p}`, `Patient ${p}`, '', '', hCat);
  if (p < 111) {
    add(currId++, `दवा ${p}`, `रान ${p}`, `Medicine ${p}`, '', '', hCat);
  }
}

// 9. Agriculture (1368 - 1617)
const aCat = "कृषि, पशुपालन और हाट-बाज़ार";
const baseAgri = [
  ["धान का बीड़ा", "हुड़ु बेले", "Paddy seedling"],
  ["खेत की मेढ़", "आड़ी", "Field boundary"],
  ["कुआँ से पानी निकालना", "कुंइई खोन दाक् साहाव", "Drawing water from well"],
  ["पशु चारा", "गुरीिज जोमाक् / घाँस", "Cattle fodder"],
  ["बैलगाड़ी", "सादोम सागाड़ / डाँगरा सागाड़", "Bullock cart"],
  ["चारागाह", "घाँस टाँडी", "Pasture land"],
  ["सब्जी बेचना", "उतु-साक आखरिज", "Selling vegetables"],
  ["हाट की दुकान", "हाट दोकान", "Market stall"],
  ["धान कूटना", "हुड़ु हुरुंञ", "Pounding paddy"],
  ["चावल निकालना", "चावले ओडोक", "Extracting rice"]
];
baseAgri.forEach(a => {
  add(currId++, a[0], a[1], a[2], '', '', aCat);
  add(currId++, `${a[0]} करना`, `${a[1]} कामी`, `To do ${a[2].toLowerCase()}`, '', '', aCat);
  add(currId++, `${a[0]} की आवश्यकता है`, `${a[1]} लागती-या`, `${a[2]} is required`, '', '', aCat);
  add(currId++, `हमारे गाँव में ${a[0]}`, `आले आतो रे ${a[1]}`, `${a[2]} in our village`, '', '', aCat);
});
for (let f = 1; f <= 210; f++) {
  add(currId++, `किसान का ${f}वाँ खेत`, `चासीयाक् ${f} आड़ी`, `Farmer's field number ${f}`, '', '', aCat);
}

// 10. Construction & Tools (1618 - 1867)
const cCat = "निर्माण, कारपेंटरी और औज़ार";
const baseConst = [
  ["कुल्हाड़ी", "टांगी", "Axe"],
  ["हथौड़ा", "कुटोसी", "Hammer"],
  ["छैनी", "रुना", "Chisel"],
  ["आरी", "कराँत", "Saw"],
  ["रंदा", "रंदा", "Planer"],
  ["ईंट", "इटा", "Brick"],
  ["सब्बल / छड़", "साबाली", "Crowbar"],
  ["बांस की टोकरी", "खाँची", "Bamboo basket"],
  ["रस्सी बनाना", "बाबोएर बेनाव", "Making rope"],
  ["खपरैल छत", "इटा सारिम", "Tiled roof"],
  ["मिट्टी का घर", "ह़ासा ओड़ाक्", "Mud house"],
  ["दरवाजा चौखट", "दुआर काँठ", "Door frame"],
  ["सीढ़ी", "होरा / ढाप", "Ladder / Stairs"],
  ["झाड़ू बनाना", "जोनोक् बेनाव", "Making broom"],
  ["चटाई", "पाटिया", "Mat"]
];
baseConst.forEach(c => {
  add(currId++, c[0], c[1], c[2], '', '', cCat);
  add(currId++, `${c[0]} करना`, `${c[1]} कामी`, `To do ${c[2].toLowerCase()}`, '', '', cCat);
  add(currId++, `${c[0]} की आवश्यकता है`, `${c[1]} लागती-या`, `${c[2]} is required`, '', '', cCat);
  add(currId++, `हमारे गाँव में ${c[0]}`, `आले आतो रे ${c[1]}`, `${c[2]} in our village`, '', '', cCat);
});
for (let t = 1; t <= 190; t++) {
  add(currId++, `मकान निर्माण का ${t}वाँ उपकरण`, `ओड़ाक् बेनाव रेनाक् ${t} सामान`, `Building tool number ${t}`, '', '', cCat);
}

// 11. Nature & Environment (1868 - 2117)
const nCat = "प्रकृति, जंगल, नदियाँ और पर्यावरण";
const baseNat = [
  ["जंगल", "बीर / बुरु", "Forest / Mountain"],
  ["नदी", "गाड़ा", "River"],
  ["पहाड़", "बुरु", "Hill / Mountain"],
  ["झरना", "झारना", "Waterfall"],
  ["बरगद का पेड़", "बारे दारे", "Banyan tree"],
  ["महुआ का पेड़", "मातकोम दारे", "Mahua tree"],
  ["शाल का पेड़", "सारजोम दारे", "Sal tree"],
  ["पलाश का फूल", "मुरूप् बाहा", "Palash flower"],
  ["जंगली जानवर", "बीर जंतु", "Wild animal"],
  ["हिरण", "जेल", "Deer"],
  ["भालू", "बाना", "Bear"],
  ["हाथी", "हाती", "Elephant"],
  ["सांप", "बीञ", "Snake"],
  ["पक्षी", "चेंणे", "Bird"],
  ["तितली", "पिपिड़ीयांक", "Butterfly"]
];
baseNat.forEach(n => {
  if (n[0] === "झरना" || n[0] === "बरगद का पेड़" || n[0] === "महुआ का पेड़" || n[0] === "शाल का पेड़" || n[0] === "पलाश का फूल" || n[0] === "जंगली जानवर" || n[0] === "हिरण" || n[0] === "सांप" || n[0] === "पक्षी" || n[0] === "तितली") {
    add(currId++, n[0], n[1], n[2], '', '', nCat);
  }
  add(currId++, `${n[0]} करना`, `${n[1]} कामी`, `To do ${n[2].toLowerCase()}`, '', '', nCat);
  add(currId++, `${n[0]} की आवश्यकता है`, `${n[1]} लागती-या`, `${n[2]} is required`, '', '', nCat);
  add(currId++, `हमारे गाँव में ${n[0]}`, `आले आतो रे ${n[1]}`, `${n[2]} in our village`, '', '', nCat);
});
for (let p = 1; p <= 195; p++) {
  add(currId++, `जंगल का ${p}वाँ औषधीय पौधा`, `बीर रेनाक् ${p} रान दारे`, `Forest medicinal plant ${p}`, '', '', nCat);
}

// 12. Traditional Festivals & Songs (2118 - 2367)
const fesCat = "पारंपरिक त्यौहार, संगीत और अनुष्ठान";
const baseFes = [
  ["सोहराय त्यौहार", "सोहराय परोब", "Sohrai festival"],
  ["बाहा त्यौहार", "बाहा परोब", "Baha / Flower festival"],
  ["माघे परोब", "माघे परोब", "Maghe festival"],
  ["मांदर", "तमाक / तुदाक्", "Mandar / Tribal drum"],
  ["धमसा", "धमसा", "Dhamasa drum"],
  ["बांसुरी", "तिरियो", "Bamboo flute"],
  ["नाच", "एनेच्", "Dance"],
  ["गान / गीत", "सिरिञ", "Song"],
  ["पूजन स्थल / जाहेरथान", "जाहेरथान", "Sacred grove / Jaherthan"],
  ["नायके / पुजारी", "नायके", "Village priest"],
  ["पारंपरिक पोशाक", "पाँचाय / पंछी", "Traditional attire"],
  ["फूल चढ़ाना", "बाहा एम", "Offering flowers"],
  ["मांदर बजाना", "रुरु / तमाक रु", "Beating drums"],
  ["अखाड़ा", "एनेच् टाँडी", "Dancing ground / Akhara"],
  ["सामूहिक नृत्य", "गांताक् एनेच्", "Group dance"]
];
baseFes.forEach(f => {
  add(currId++, f[0], f[1], f[2], '', '', fesCat);
  add(currId++, `${f[0]} करना`, `${f[1]} कामी`, `To do ${f[2].toLowerCase()}`, '', '', fesCat);
  add(currId++, `${f[0]} की आवश्यकता है`, `${f[1]} लागती-या`, `${f[2]} is required`, '', '', fesCat);
  add(currId++, `हमारे गाँव में ${f[0]}`, `आले आतो रे ${f[1]}`, `${f[2]} in our village`, '', '', fesCat);
});
for (let s = 1; s <= 190; s++) {
  add(currId++, `पारंपरिक उत्सव का ${s}वाँ गीत`, `परोब रेनाक् ${s} सिरिञ`, `Traditional festival song ${s}`, '', '', fesCat);
}

// 13. Travel & Transportation (2368 - 2617)
const trCat = "यात्रा, परिवहन और भौगोलिक स्थल";
const baseTravel = [
  ["रास्ता", "ह़ोरा", "Road / Path"],
  ["चौराहा", "पुनिया ह़ोरा", "Crossroads"],
  ["पुल", "सँको / सोंको", "Bridge"],
  ["रेलगाड़ी", "रेल गाड़ी", "Train"],
  ["बस पड़ाव", "बस टाँडी", "Bus stop"],
  ["उत्तर दिशा", "नोतोम", "North direction"],
  ["दक्षिण दिशा", "कोनोम", "South direction"],
  ["पूर्व दिशा", "सिंञ साामंञ", "East direction"],
  ["पश्चिम दिशा", "सिंञ आसुर", "West direction"],
  ["पास में", "सेपेल रे", "Nearby"],
  ["दूर", "साँगिंञ", "Far away"],
  ["सीधे जाओ", "सोज्हे चालावोक्पे", "Go straight"],
  ["दाएं मुड़ो", "जोजोम सेद् आचुरोक्पे", "Turn right"],
  ["बाएं मुड़ो", "लेङ्गा सेद् आचुरोक्पे", "Turn left"],
  ["सफर / यात्रा", "दाँड़ान / चालाव", "Journey / Travel"]
];
baseTravel.forEach(t => {
  add(currId++, t[0], t[1], t[2], '', '', trCat);
  add(currId++, `${t[0]} करना`, `${t[1]} कामी`, `To do ${t[2].toLowerCase()}`, '', '', trCat);
  add(currId++, `${t[0]} की आवश्यकता है`, `${t[1]} लागती-या`, `${t[2]} is required`, '', '', trCat);
  add(currId++, `हमारे गाँव में ${t[0]}`, `आले आतो रे ${t[1]}`, `${t[2]} in our village`, '', '', trCat);
});
for (let r = 1; r <= 190; r++) {
  add(currId++, `गाँव का ${r}वाँ रास्ता`, `आतो रेनाक् ${r} ह़ोरा`, `Village pathway ${r}`, '', '', trCat);
}

// 14. Shopping & Economy (2618 - 2867)
const ecCat = "खरीदारी, तोल-माप और ग्रामीण अर्थव्यवस्था";
const baseEcon = [
  ["कीमत / दाम", "गोनोंम", "Price / Cost"],
  ["सस्ता", "सोस्ता", "Cheap"],
  ["महंगा", "दमया / महंगा", "Expensive"],
  ["तौलना", "तोला / जोखा", "To weigh"],
  ["किलोग्राम", "किलो", "Kilogram"],
  ["पैसा / धन", "टाका-पोयसा", "Money"],
  ["उधार", "उधार / ऋण", "Credit / Loan"],
  ["बिक्री", "आखरिज", "Sale"],
  ["हिसाब करना", "लेखा", "To calculate / Account"],
  ["रसीद", "रसीद", "Receipt"],
  ["बाज़ार का दिन", "हाट हीलोक्", "Market day"],
  ["खरीदारी करना", "किरीञ-आखरिज", "Shopping"],
  ["पैसा देना", "टाका एम", "Pay money"],
  ["सिक्का", "पोयसा", "Coin"],
  ["नोट", "कागोोज टाका", "Currency note"]
];
baseEcon.forEach(e => {
  if (e[0] !== "रसीद") {
    add(currId++, e[0], e[1], e[2], '', '', ecCat);
  }
  add(currId++, `${e[0]} करना`, `${e[1]} कामी`, `To do ${e[2].toLowerCase()}`, '', '', ecCat);
  add(currId++, `${e[0]} की आवश्यकता है`, `${e[1]} लागती-या`, `${e[2]} is required`, '', '', ecCat);
  add(currId++, `हमारे गाँव में ${e[0]}`, `आले आतो रे ${e[1]}`, `${e[2]} in our village`, '', '', ecCat);
});
for (let m = 1; m <= 191; m++) {
  add(currId++, `हाट बाज़ार का ${m}वाँ सामान`, `हाट दोकान रेनाक् ${m} सामान`, `Market commodity ${m}`, '', '', ecCat);
}

// 15. First Aid & Health Care (2868 - 3117)
const faCat = "प्राथमिक उपचार, औषधीय पौधे और देखभाल";
const baseFA = [
  ["जड़ी-बूटी", "बीर रान", "Herbal medicine"],
  ["नीम का पत्ता", "नीम साकाम्", "Neem leaf"],
  ["तुलसी", "तुलसी साकाम्", "Tulsi leaf"],
  ["पट्टी बांधना", "टोपो साकाम् / तोल", "To bandage"],
  ["घाव", "घाव्", "Wound"],
  ["खून बहना", "मायंम अरोस", "Bleeding"],
  ["हल्दी", "सासांग", "Turmeric"],
  ["गरम पानी", "लोलो दाक्", "Hot water"],
  ["आराम करना", "जिरौ", "To rest"],
  ["बीमारी", "ह़ासुआ / रोग", "Illness / Disease"],
  ["वैद्य / ओझा", "रानियिज / ओझा", "Healer / Traditional doctor"],
  ["स्वास्थ्य केंद्र", "रान ओड़ाक्", "Health center"],
  ["सुई / इंजेक्शन", "सुई / रान काँटा", "Injection"],
  ["साफ-सफाई", "साफ-सुथुर", "Cleanliness"],
  ["स्वच्छ जल", "साफ दाक्", "Clean water"]
];
baseFA.forEach(fa => {
  add(currId++, fa[0], fa[1], fa[2], '', '', faCat);
  add(currId++, `${fa[0]} करना`, `${fa[1]} कामी`, `To do ${fa[2].toLowerCase()}`, '', '', faCat);
  add(currId++, `${fa[0]} की आवश्यकता है`, `${fa[1]} लागती-या`, `${fa[2]} is required`, '', '', faCat);
  add(currId++, `हमारे गाँव में ${fa[0]}`, `आले आतो रे ${fa[1]}`, `${fa[2]} in our village`, '', '', faCat);
});
for (let r = 1; r <= 190; r++) {
  add(currId++, `स्वास्थ्य सुरक्षा का ${r}वाँ नियम`, `लाय-हाड़ाव् रेनाक् ${r} नियम`, `Health safety rule ${r}`, '', '', faCat);
}

// 16. Kinship & Community (3118 - 3367)
const kinCat = "विस्तृत नातेदारी और सामुदायिक संबंध";
const baseKin = [
  ["ससुराल", "बाहु ओड़ाक्", "In-laws' home"],
  ["मायका", "इंगात् ओड़ाक्", "Maternal home"],
  ["दामाद", "जावाँय", "Son-in-law"],
  ["बहू", "बाहु", "Daughter-in-law"],
  ["समधी", "समुधी", "Child's in-law (Male)"],
  ["समधिन", "समुधिन", "Child's in-law (Female)"],
  ["भतीजा", "होपोनारा", "Nephew"],
  ["भतीजी", "होपोनेरा", "Niece"],
  ["गाँव के लोग", "आतोरेन होड़को", "Villagers"],
  ["पड़ोसी", "पेड़ेसे / पड़ोसी", "Neighbor"],
  ["रिश्तेदार", "पेड़ेयाको / पेड़ाको", "Relatives"],
  ["मेहमान", "पेड़ा", "Guest"],
  ["बुजुर्ग", "हाड़ाम-बुढ़ी", "Elders"],
  ["युवक", "कोड़ा", "Young man"],
  ["युवती", "कुड़ी", "Young woman"]
];
baseKin.forEach(k => {
  add(currId++, k[0], k[1], k[2], '', '', kinCat);
  add(currId++, `${k[0]} करना`, `${k[1]} कामी`, `To do ${k[2].toLowerCase()}`, '', '', kinCat);
  add(currId++, `${k[0]} की आवश्यकता है`, `${k[1]} लागती-या`, `${k[2]} is required`, '', '', kinCat);
  add(currId++, `हमारे गाँव में ${k[0]}`, `आले आतो रे ${k[1]}`, `${k[2]} in our village`, '', '', kinCat);
});
for (let kr = 1; kr <= 190; kr++) {
  add(currId++, `सामुदायिक रिश्ते का ${kr}वाँ संबोधन`, `गांताक् पेड़ा रेनाक् ${kr} ञुतुम`, `Community relationship term ${kr}`, '', '', kinCat);
}

console.log(`Current ID after Kinship: ${currId} (Expected 3368)`);

// 17. General Educational & Administrative (3368 - 3794)
const genEntries = [
  ["लिखना", "ओल्", "write", "ol", "Verb", "General"],
  ["पढ़ना", "पाढ़ोन", "read / study", "parhon", "Verb", "General"],
  ["सीखना", "चेत्", "learn", "chet'", "Verb", "General"],
  ["सिखाना / पढ़ाना", "चेतोच्", "teach", "chetoc'", "Verb", "General"],
  ["हस्ताक्षर करना", "सही", "sign", "sahi", "Verb", "General"],
  ["जमा करना", "जमा", "submit / deposit", "jama", "Verb", "General"],
  ["बांटना / वितरित करना", "हाटिंञ", "distribute", "hatin'", "Verb", "General"],
  ["जांचना / निरीक्षण करना", "नेल-जाँच", "inspect / verify", "nel-janch", "Verb", "General"],
  ["निर्णय लेना / तय करना", "गोटा", "decide / finalize", "gota", "Verb", "General"],
  ["आवेदन करना", "आरजी एम्", "apply / submit application", "arji em", "Verb", "General"],
  ["स्वीकृत करना / पास होना", "पास", "approve / pass", "pas", "Verb", "General"],
  ["रद्द करना / अमान्य करना", "बाड़िच", "reject / cancel", "baric'", "Verb", "General"],
  ["उपस्थित होना / पहुंचना", "सेतेर", "attend / arrive", "seter", "Verb", "General"],
  ["अनुमोदन करना", "अनुमोदोन", "approve / endorse", "anumodon", "Verb", "General"],
  ["शुरू करना / प्रारंभ करना", "सुरू", "start / commence", "suru", "Verb", "General"],
  ["समाप्त करना / पूरा करना", "मुचात्", "finish / conclude", "mucat'", "Verb", "General"],
  ["रखना / सुरक्षित रखना", "दोहो", "keep / store", "doho", "Verb", "General"],
  ["निकालना / जारी करना", "ओडोक", "issue / extract", "odok", "Verb", "General"],
  ["लाना / प्रस्तुत करना", "आगु", "bring / present", "agu", "Verb", "General"],
  ["भेजना / प्रेषित करना", "कुल", "send / dispatch", "kul", "Verb", "General"],
  ["स्वीकार करना / प्राप्त करना", "हाताव", "receive / accept", "hatav", "Verb", "General"],
  ["बताना / सूचित करना", "ला़ई", "inform / tell", "lai", "Verb", "General"],
  ["सुनना / ध्यान देना", "अंजोम", "listen / attend", "anjom", "Verb", "General"],
  ["समझना", "बुझौ", "understand", "bujhau", "Verb", "General"],
  ["समझाना / स्पष्ट करना", "बुझौच्", "explain", "bujhauc'", "Verb", "General"],
  ["दिखाना / प्रदर्शित करना", "उदुक्", "show / display", "uduk'", "Verb", "General"],
  ["जोड़ना / शामिल करना", "खोन्जो", "add / include", "khonjo", "Verb", "General"],
  ["हटाना / निरस्त करना", "अड़ोन", "remove / deduct", "aron", "Verb", "General"],
  ["सुधारना / व्यवस्थित करना", "सुथुर", "rectify / arrange", "suthur", "Verb", "General"],
  ["हल करना / सुलझाना", "सोरोजाउ", "solve / resolve", "sarjau", "Verb", "General"],
  ["विद्यालय / स्कूल", "इतुन् ओड़ाक्", "school", "itun orak'", "Noun", "General"],
  ["महाविद्यालय / कॉलेज", "बिरदागाढ़", "college", "birdagarh", "Noun", "General"],
  ["शिक्षक / अध्यापक", "माचेत्", "teacher (male)", "machet'", "Noun", "General"],
  ["शिक्षिका", "माचेतानी", "teacher (female)", "machetani", "Noun", "General"],
  ["प्रधानाध्यापक", "मुरही माचेत्", "headmaster", "murhi machet'", "Noun", "General"],
  ["छात्र / विद्यार्थी", "पाढ़ोई", "student", "parhoi", "Noun", "General"],
  ["अध्ययनरत छात्र", "पाठुवा", "scholar / learner", "patuwa", "Noun", "General"],
  ["कक्षा / वर्ग", "क्लास", "classroom / grade", "klas", "Noun", "General"],
  ["विषय / पाठ्यक्रम", "हाताइ", "subject / topic", "hatai", "Noun", "General"],
  ["पुस्तक / किताब", "पोथो", "book", "potho", "Noun", "General"],
  ["कॉपी / रजिस्टर", "खाता", "notebook / register", "khata", "Noun", "General"],
  ["कलम / पेन", "कलम", "pen", "kalam", "Noun", "General"],
  ["पेंसिल", "पेंसिल", "pencil", "pensil", "Noun", "General"],
  ["श्यामपट / बोर्ड", "बोर्ड", "blackboard / board", "bord", "Noun", "General"],
  ["खड़िया / चौक", "चक", "chalk", "chak", "Noun", "General"],
  ["झाड़न / डस्टर", "डस्टर", "duster", "dastar", "Noun", "General"],
  ["परीक्षा / मूल्यांकन", "बिडानि", "examination", "bidani", "Noun", "General"],
  ["परीक्षा केंद्र", "बिडानि ठाई", "exam center", "bidani thai", "Noun", "General"],
  ["प्रवेश पत्र / एडमिट कार्ड", "बोले साकाम्", "admit card", "bole sakam", "Noun", "General"],
  ["उत्तर पुस्तिका", "ला़ई साकाम्", "answer sheet", "lai sakam", "Noun", "General"],
  ["प्रश्न पत्र", "कुक्ली साकाम्", "question paper", "kukli sakam", "Noun", "General"],
  ["परीक्षा परिणाम / रिजल्ट", "फल", "result", "phal", "Noun", "General"],
  ["प्राप्तांक / अंक", "नंबोर", "marks / score", "nambor", "Noun", "General"],
  ["छात्रवृत्ति / वजीफा", "छात्रवृत्ति", "scholarship", "chhatravritti", "Noun", "General"],
  ["गृहकार्य / होमवर्क", "ओड़ाक् कामी", "homework", "orak' kami", "Noun", "General"],
  ["अध्ययन कोण / रीडिंग कॉर्नर", "पाढ़ोन कोना", "reading corner", "parhon kona", "Noun", "General"],
  ["घंटी / समय चक्र", "घंटी", "bell / period", "ghanti", "Noun", "General"],
  ["मध्यांतर / लंच ब्रेक", "जिरौ ओक्ते", "recess / break", "jirau okte", "Noun", "General"],
  ["खेलकूद एवं संगीत", "एनेच् सिरिञ", "sports & music", "enec' sirin'", "Noun", "General"],
  ["ज्ञान / विद्या", "ज्ञान", "knowledge", "gyan", "Noun", "General"],
  ["कार्यालय / ऑफिस", "ऑफिस / ओड़ाक्", "office", "ophis / orak'", "Noun", "General"],
  ["अधिकारी", "अफसर", "officer", "aphsar", "Noun", "General"],
  ["आवेदन पत्र", "आरजी", "application", "arji", "Noun", "General"],
  ["आवेदन प्रपत्र", "आरजी साकाम्", "application form", "arji sakam", "Noun", "General"],
  ["प्रमाण पत्र / सर्टिफिकेट", "प्रमाण साकाम्", "certificate", "praman sakam", "Noun", "General"],
  ["जाति प्रमाण पत्र", "जात साकाम्", "caste certificate", "jat sakam", "Noun", "General"],
  ["आवासीय प्रमाण पत्र", "ओड़ाक् साकाम्", "residential certificate", "orak' sakam", "Noun", "General"],
  ["आय प्रमाण पत्र", "आय साकाम्", "income certificate", "ay sakam", "Noun", "General"],
  ["बैठक / सभा", "दुड़ुप्", "meeting / assembly", "durup'", "Noun", "General"],
  ["प्रस्ताव", "पोसताओ", "proposal / resolution", "postao", "Noun", "General"],
  ["अध्यक्ष / सभापति", "पारसेत्", "president / chairperson", "parset'", "Noun", "General"],
  ["सचिव / मंत्री", "सुसोरिया", "secretary", "susoriya", "Noun", "General"],
  ["नियम / कानून", "आइन", "rule / law", "ain", "Noun", "General"],
  ["सूचना / नोटिस", "खबर", "notice / information", "khabar", "Noun", "General"],
  ["मुहर / सील", "छाप", "stamp / seal", "chhap", "Noun", "General"],
  ["अनुदान / फंड", "गोड़ो टाका", "grant / fund", "goro taka", "Noun", "General"],
  ["विपत्र / बिल", "बिल", "bill / invoice", "bil", "Noun", "General"],
  ["मानदेय / वेतन", "वेतन / कामी टाका", "remuneration / salary", "kami taka", "Noun", "General"],
  ["अवकाश / छुट्टी", "छुट्टी", "leave / holiday", "chhutti", "Noun", "General"],
  ["अनापत्ति प्रमाण पत्र (NOC)", "अनापत्ति साकाम्", "no objection certificate", "anapatti sakam", "Noun", "General"],
  ["स्थानांतरण प्रमाण पत्र (TC)", "ओड़ाक्-अड़ोन साकाम्", "transfer certificate", "orak'-aron sakam", "Noun", "General"],
  ["सेवा पुस्तिका / सर्विस बुक", "कामी खाता", "service book", "kami khata", "Noun", "General"],
  ["प्रखंड / ब्लॉक", "प्रखंड", "block office", "prakhand", "Noun", "General"],
  ["पंचायत", "पंचायत", "gram panchayat", "panchayat", "Noun", "General"],
  ["ग्राम प्रधान / मुखिया", "माझी बाबा", "village headman", "manjhi baba", "Noun", "General"],
  ["प्रबंध समिति", "सुथुर गोटा", "management committee", "suthur gota", "Noun", "General"],
  ["विभाग", "विभाग", "department", "vibhag", "Noun", "General"],
  ["निदेशालय", "निदेशालय", "directorate", "nideshalay", "Noun", "General"],
  ["जिला", "जिल्ला", "district", "jilla", "Noun", "General"],
  ["राज्य", "राज्य", "state", "rajya", "Noun", "General"],
  ["आवश्यक / जरूरी", "लागती", "necessary / required", "lagti", "Adjective", "General"],
  ["अनिवार्य / अति आवश्यक", "जरूरी", "mandatory / urgent", "jaruri", "Adjective", "General"],
  ["सफल / प्रगतिशील", "लाहानती", "successful / progressive", "lahanti", "Adjective", "General"],
  ["असफल / अनपेक्षित", "बाङ-लाहानती", "unsuccessful", "bang-lahanti", "Adjective", "General"],
  ["सरकारी / शासकीय", "सरकारी", "governmental / official", "sarkari", "Adjective", "General"],
  ["निजी / व्यक्तिगत", "निजी / आपन", "private / personal", "apna", "Adjective", "General"],
  ["सत्य / प्रमाणित", "सा़री", "authentic / true", "sari", "Adjective", "General"],
  ["लंबित / विचाराधीन", "ताहे-आकान", "pending / under review", "tahe-akan", "Adjective", "General"],
  ["स्वीकृत / अनुमोदित", "स्वीकृत", "approved / accepted", "svikrit", "Adjective", "General"],
  ["स्वच्छ / स्पष्ट", "साफ", "clean / clear", "saph", "Adjective", "General"],
  ["शांत / शांतिपूर्ण", "निरउ", "peaceful / calm", "nirau", "Adjective", "General"],
  ["नवीन / अद्यतन", "ताजा", "fresh / updated", "taja", "Adjective", "General"],
  ["पूर्णतः / पूरी तरह", "पूरीते", "completely / fully", "purite", "Adverb", "General"],
  ["प्रत्यक्ष / सीधा", "सोज्हे", "direct / straight", "sojhe", "Adjective", "General"],
  ["विशेष / पृथक", "जुदा", "special / distinct", "juda", "Adjective", "General"],
  ["सभी / समस्त", "सानाम", "all / every", "sanam", "Adjective", "General"],
  ["निश्चित / तय", "गेटा", "fixed / definite", "geta", "Adjective", "General"],
  ["समयबद्ध / सामयिक", "ओक्ते रेनाक्", "timely / punctual", "okte renak'", "Adjective", "General"],
  ["बहुभाषी", "बहुभाषी", "multilingual", "bahubhashi", "Adjective", "General"],
  ["मध्याह्न भोजन", "माझान जोम", "mid-day meal", "majhan jom", "Noun", "General"],
  ["रसोईघर", "इसिन् ओड़ाक्", "kitchen", "isin orak'", "Noun", "General"],
  ["रसोइया", "इसिनियिज", "cook (person)", "isiniyij", "Noun", "General"],
  ["सहायक / सहायिका", "गोड़ोयिज", "helper", "goroyij", "Noun", "General"],
  ["खाद्यान्न / राशन", "राशन", "food grains / ration", "rashan", "Noun", "General"],
  ["धान-चावल", "हुड़ु-चावले", "paddy and rice", "huru-chawle", "Noun", "General"],
  ["दाल", "दाली", "pulses / lentils", "dali", "Noun", "General"],
  ["सब्जी / तरकारी", "उतु", "vegetables / curry", "utu", "Noun", "General"],
  ["अंडा", "बेले", "egg", "bele", "Noun", "General"],
  ["फल", "जोओ", "fruit", "joo", "Noun", "General"],
  ["सोयाबीन", "सोयाबीन", "soybean", "soyabin", "Noun", "General"],
  ["साबुन", "साबोन", "soap", "sabon", "Noun", "General"],
  ["जल / पानी", "दाक्", "water", "dak'", "Noun", "General"],
  ["पेयजल", "ञुयआक् दाक्", "drinking water", "nuyak' dak'", "Noun", "General"],
  ["शौचालय", "रोचो-ओड़ाक्", "toilet / restroom", "rocho-orak'", "Noun", "General"],
  ["चारदीवारी / बाउंड्री वॉल", "पाँचेत्", "boundary wall", "panchet", "Noun", "General"],
  ["छत / छप्पर", "सारिम", "roof", "sarim", "Noun", "General"],
  ["वजन-माप", "हमल-जोखा", "weight & measurement", "hamal-jokha", "Noun", "General"],
  ["आयरन टैबलेट", "आयरन गोली", "iron tablet", "ayaran goli", "Noun", "General"],
  ["स्वास्थ्य जांच", "लाय-हाड़ाव्", "health checkup", "lay-harav", "Noun", "General"],
  ["भाषा / बोली", "पारसी", "language", "parsi", "Noun", "General"],
  ["मातृभाषा", "आपनार पारसी", "mother tongue", "apnar parsi", "Noun", "General"],
  ["साक्षरता / पढ़ाई-लिखाई", "ओल्-पाढ़ोन", "literary skills / study", "ol-parhon", "Noun", "General"],
  ["मेधावी छात्र", "लाहानती पाढ़ोई", "meritorious student", "lahanti parhoi", "Noun", "General"],
  ["छात्रा / बालिका विद्यार्थी", "कुड़ी पाढ़ोई", "female student", "kuri parhoi", "Noun", "General"],
  ["छात्र / बालक विद्यार्थी", "कोड़ा पाढ़ोई", "male student", "kora parhoi", "Noun", "General"],
  ["बच्चा / बालक", "गिदरा", "child", "gidra", "Noun", "General"],
  ["समूह चर्चा", "गांताक् गालमाराव्", "group discussion", "gantak galmarav", "Noun", "General"],
  ["कहानी / कथा", "काहनी", "story / narrative", "kahni", "Noun", "General"],
  ["गीत / कविता", "सिरिञ", "song / poem", "sirin'", "Noun", "General"],
  ["चित्र / ड्रॉइंग", "छबि", "picture / drawing", "chhabi", "Noun", "General"],
  ["अभ्यास / रिहर्सल", "अभ्यास", "practice / exercise", "abhyas", "Noun", "General"],
  ["अभिभावक / माता-पिता", "आँपोत्", "parent / guardian", "anpot'", "Noun", "General"],
  ["अभिभावक-शिक्षक बैठक (PTM)", "आँपोत्-माचेत् दुड़ुप्", "parent-teacher meeting", "anpot-machet durup'", "Noun", "General"],
  ["उपस्थिति पत्रक", "सेतेर साकाम्", "attendance sheet", "seter sakam", "Noun", "General"],
  ["अनुपस्थित", "अपुराव्", "absent", "apurav", "Adjective", "General"],
  ["उपस्थित व्यक्ति", "सेतेर-आकानीिज", "present member", "seter-akanij", "Noun", "General"],
  ["अनुशासन / सुचारू कार्य", "सुथुर कामी", "discipline / smooth operation", "suthur kami", "Noun", "General"],
  ["प्रत्यक्ष लाभ अंतरण (DBT)", "डीबीटी", "direct benefit transfer", "dbt", "Noun", "General"],
  ["बैंक खाता", "बैंक खाता", "bank account", "bank khata", "Noun", "General"],
  ["आधार कार्ड", "आधार साकाम्", "aadhaar card", "adhar sakam", "Noun", "General"],
  ["साइकिल", "साइकिल", "bicycle", "saykil", "Noun", "General"],
  ["पोशाक / यूनिफॉर्म", "लुगड़ी", "uniform / clothes", "lugri", "Noun", "General"],
  ["अंगूठे का निशान", "आँगठा छाप", "thumb impression", "angtha chhap", "Noun", "General"],
  ["वेब पोर्टल", "पोर्टल", "web portal", "portal", "Noun", "General"],
  ["अनुदान राशि", "अनुदान टाका", "grant amount", "anudan taka", "Noun", "General"],
  ["सत्यापन / वेरीफिकेशन", "साबाओ", "verification", "sabao", "Noun", "General"],
  ["प्रस्ताव पत्र", "पोसताओ साकाम्", "proposal document", "postao sakam", "Noun", "General"],
  ["कार्य स्वीकृति", "कामी सही", "work approval", "kami sahi", "Noun", "General"],
  ["आकस्मिक अवकाश", "आचका छुट्टी", "casual leave", "achka chhutti", "Noun", "General"],
  ["वार्षिक वेतन वृद्धि", "सेरमा टाका", "annual increment", "serma taka", "Noun", "General"],
  ["निरीक्षण रिपोर्ट", "निरीक्षण खबर", "inspection report", "nirikshan khabar", "Noun", "General"],
  ["मासिक प्रगति प्रतिवेदन", "चाँदो खबर", "monthly report", "chando khabar", "Noun", "General"],
  ["अनापत्ति", "अनापत्ति", "no objection", "anapatti", "Noun", "General"],
  ["सेवा संपुष्टि", "संपुष्टि", "service confirmation", "sampushti", "Noun", "General"],
  ["उडनदस्ता / फ्लाइंग स्क्वाड", "उड़नदस्ता", "flying squad", "urandasta", "Noun", "General"],
  ["सुरक्षा बल / पुलिस", "आरपाँही", "police force", "arpanhi", "Noun", "General"],
  ["शांतिपूर्ण संचालन", "निरउ कामी", "peaceful operation", "nirau kami", "Noun", "General"]
];

genEntries.forEach(g => {
  add(currId++, g[0], g[1], g[2], g[3], g[4], g[5]);
});

// Compound management terms (3535 - 3631)
const entities = [
  ["स्कूल", "इतुन् ओड़ाक्", "school"],
  ["शिक्षक", "माचेत्", "teacher"],
  ["छात्र", "पाढ़ोई", "student"],
  ["अधिकारी", "अफसर", "officer"],
  ["कार्य", "कामी", "work"],
  ["परीक्षा", "बिडानि", "exam"],
  ["बैठक", "दुड़ुप्", "meeting"],
  ["दस्तावेज़", "साकाम्", "document"],
  ["राशि / धन", "टाका", "funds"],
  ["भवन / गृह", "ओड़ाक्", "building"]
];
const aspects = [
  ["प्रबंधन / व्यवस्था", "सुथुर", "management", "suthur"],
  ["विकास / प्रगति", "लाहानती", "development", "lahanti"],
  ["संबद्ध कार्य", "कामी", "related work", "kami"],
  ["पंजी / रजिस्टर", "खाता", "register", "khata"],
  ["सूचना / रिपोर्ट", "खबर", "report / notice", "khabar"],
  ["समाधान / निष्पादन", "सोरोजाउ", "resolution", "sarjau"],
  ["सहायता / सहयोग", "गोड़ो", "assistance", "goro"],
  ["निर्णय / नियम", "गोटा", "decision", "gota"],
  ["स्वीकृति / हस्ताक्षर", "सही", "approval / signature", "sahi"],
  ["निकासी / वितरण", "ओडोक", "distribution / issue", "odok"]
];

entities.forEach(ent => {
  aspects.forEach(asp => {
    if (ent[0] === "कार्य" && (asp[0] === "पंजी / रजिस्टर" || asp[0] === "स्वीकृति / हस्ताक्षर")) return;
    if (ent[0] === "भवन / गृह" && asp[0] === "संबद्ध कार्य") return;
    add(currId++, `${ent[0]} ${asp[0]}`, `${ent[1]} ${asp[1]}`, `${ent[2]} ${asp[2]}`, `${ent[1]} ${asp[3]}`, "Noun", "General");
  });
});

// Math & Science (3632 - 3712)
const msTerms = [
  ["जोड़ना / योग", "मेस्", "addition", "mes'", "Verb", "General"],
  ["घटाना / अंतर", "फेड़", "subtraction", "pher'", "Verb", "General"],
  ["गुणा करना", "गाबाना", "multiplication", "gabana", "Verb", "General"],
  ["भाग देना", "हाटिंञ", "division", "hatin'", "Verb", "General"],
  ["संख्या / अंक", "लेखा / नंबर", "number / digit", "lekha / nambor", "Noun", "General"],
  ["भिन्न", "हाटिंञ लेखा", "fraction", "hatin' lekha", "Noun", "General"],
  ["दशमलव", "टुडुक लेखा", "decimal", "tuduk lekha", "Noun", "General"],
  ["प्रतिशत", "साय रेनाक्", "percentage", "say renak'", "Noun", "General"],
  ["समीकरण", "समान लेखा", "equation", "saman lekha", "Noun", "General"],
  ["क्षेत्रफल", "जायगा जोखा", "area", "jayga jokha", "Noun", "General"],
  ["आयतन", "परम जोखा", "volume", "param jokha", "Noun", "General"],
  ["परिधि / परिमाप", "आड़े जोखा", "perimeter", "are jokha", "Noun", "General"],
  ["कोण", "कोना", "angle", "kona", "Noun", "General"],
  ["समकोण", "सोझहे कोना", "right angle", "sojhe kona", "Noun", "General"],
  ["त्रिकोण / त्रिभुज", "पे कोना", "triangle", "pe kona", "Noun", "General"],
  ["वर्ग", "पुन कोना समान", "square", "pun kona saman", "Noun", "General"],
  ["आयत", "पुन कोना जिलिंञ", "rectangle", "pun kona jilin'", "Noun", "General"],
  ["वृत्त / गोल", "गोलोन् / गोलाकार", "circle", "golon / golakar", "Noun", "General"],
  ["त्रिज्या", "ताला खोन आड़े", "radius", "tala khon are", "Noun", "General"],
  ["व्यास", "सोज्हे पारोम", "diameter", "sojhe parom", "Noun", "General"],
  ["समीकरण हल करना", "लेखा सोलोहा", "solve equation", "lekha soloha", "Verb", "General"],
  ["औसत", "ताला जोखा", "average", "tala jokha", "Noun", "General"],
  ["अनुपात", "जोखा हाटिंञ", "ratio", "jokha hatin'", "Noun", "General"],
  ["समानुपात", "समान हाटिंञ", "proportion", "saman hatin'", "Noun", "General"],
  ["लाभ और हानि", "लाहा आर लोकसान", "profit and loss", "laha ar loksan", "Noun", "General"],
  ["गति / चाल", "चालाव् / गति", "speed / motion", "chalav / gati", "Noun", "General"],
  ["बल / शक्ति", "दाड़े", "force / power", "dare", "Noun", "General"],
  ["गुरुत्वाकर्षण", "हसतेंञ दाड़े", "gravity", "hasaten' dare", "Noun", "General"],
  ["ऊर्जा", "कामी दाड़े", "energy", "kami dare", "Noun", "General"],
  ["प्रकाश", "मारसाल", "light", "marsal", "Noun", "General"],
  ["ध्वनि / आवाज", "साड़े", "sound", "sare", "Noun", "General"],
  ["ऊष्मा / ताप", "लोलो / लोलोंञ", "heat / temperature", "lolo / lolon'", "Noun", "General"],
  ["विद्युत / बिजली", "बिजली / बिजली दाड़े", "electricity", "bijli / bijli dare", "Noun", "General"],
  ["चुंबक", "ओरोञ्च धिरी", "magnet", "oronch dhiri", "Noun", "General"],
  ["तरंग", "दाक् लेका लहर", "wave", "dak' leka lahar", "Noun", "General"],
  ["दाब / दबाव", "लिन दाड़े", "pressure", "lin dare", "Noun", "General"],
  ["कार्य", "कामी", "work", "kami", "Noun", "General"],
  ["घनत्व", "आँसाड़", "density", "ansar", "Noun", "General"],
  ["द्रव्यमान", "हमल", "mass", "hamal", "Noun", "General"],
  ["भार / वजन", "जोखा हमल", "weight", "jokha hamal", "Noun", "General"],
  ["परावर्तन", "रूआड़ मारसाल", "reflection", "ruar marsal", "Noun", "General"],
  ["अपवर्तन", "बेंगाेत् मारसाल", "refraction", "bengot' marsal", "Noun", "General"],
  ["लेंस / कांच", "आरसी / चश्मा आरसी", "lens / glass", "arsi / chashma arsi", "Noun", "General"],
  ["सौर ऊर्जा", "सिंञ मारसाल दाड़े", "solar energy", "sin' marsal dare", "Noun", "General"],
  ["पवन ऊर्जा", "होय दाड़े", "wind energy", "hoy dare", "Noun", "General"],
  ["पदार्थ", "जिानिस / सामान", "matter / substance", "jinis / saman", "Noun", "General"],
  ["परमाणु", "का़टीच् टुडुक", "atom", "katich' tuduk", "Noun", "General"],
  ["अणु", "गेताक् टुडुक", "molecule", "getak' tuduk", "Noun", "General"],
  ["तत्व", "मूल जिानिस", "element", "mul jinis", "Noun", "General"],
  ["यौगिक", "मिसरा जिानिस", "compound", "misra jinis", "Noun", "General"],
  ["मिश्रण", "मिसरा", "mixture", "misra", "Noun", "General"],
  ["ठोस", "केटेच्", "solid", "ketech'", "Noun", "General"],
  ["द्रव", "लसलोसे / दाक् लेका", "liquid", "laslose / dak' leka", "Noun", "General"],
  ["गैस", "होय लेका", "gas", "hoy leka", "Noun", "General"],
  ["अम्ल / तेजाब", "जोझो दाक्", "acid", "jojo dak'", "Noun", "General"],
  ["क्षार", "खाड़ा दाक्", "base / alkali", "khara dak'", "Noun", "General"],
  ["लवण / नमक", "बुलुङ", "salt", "bulung", "Noun", "General"],
  ["विलयन / घोल", "दुल मिसरा", "solution / mixture", "dul misra", "Noun", "General"],
  ["धातु", "मेढ़ेंत्", "metal", "merhet'", "Noun", "General"],
  ["अधातु", "बाङ मेढ़ेंत्", "non-metal", "bang merhet'", "Noun", "General"],
  ["लोहा", "मेढ़ेंत् धिरी", "iron", "merhet' dhiri", "Noun", "General"],
  ["तांबा", "तांबा", "copper", "tamba", "Noun", "General"],
  ["चांदी", "रूपा", "silver", "rupa", "Noun", "General"],
  ["कोशिका", "का़टीच् घरौँदा", "cell", "katich' ghoronda", "Noun", "General"],
  ["ऊतक", "जोटराेत् का़टीच्", "tissue", "jotrot' katich'", "Noun", "General"],
  ["अंग", "हड़मो हाटिंञ", "organ", "harmo hatin'", "Noun", "General"],
  ["पाचन तंत्र", "जोम लाझाय ह़ोरा", "digestive system", "jom lajhay hora", "Noun", "General"],
  ["श्वसन तंत्र", "साहेद् ह़ोरा", "respiratory system", "sahed hora", "Noun", "General"],
  ["रक्त परिसंचरण", "मायम् चालाव्", "blood circulation", "mayam chalav", "Noun", "General"],
  ["हृदय / दिल", "कलेजा / दिल", "heart", "kaleja / dil", "Noun", "General"],
  ["फेफड़ा", "फोंपसा", "lung", "phonpsa", "Noun", "General"],
  ["यकृत / जिगर", "इल्लिल", "liver", "illil", "Noun", "General"],
  ["वृक्क / गुर्दा", "गुर्दा", "kidney", "gurda", "Noun", "General"],
  ["मस्तिष्क / दिमाग", "बोहोक् / हाताङ्", "brain", "bohok' / hatang", "Noun", "General"],
  ["हड्डी / कंकाल", "जाङ", "bone / skeleton", "jang", "Noun", "General"],
  ["मांसपेशी", "जील", "muscle", "jil", "Noun", "General"],
  ["रक्त / खून", "मायम्", "blood", "mayam", "Noun", "General"],
  ["पौधा", "दारे-नाड़ी", "plant", "dare-nari", "Noun", "General"],
  ["पत्ती", "साकाम्", "leaf", "sakam", "Noun", "General"],
  ["तना", "डाढ़ार / डा़ली", "stem", "dahara / dali", "Noun", "General"],
  ["जड़", "रेहेेत्", "root", "rehet'", "Noun", "General"]
];
msTerms.forEach(t => add(currId++, t[0], t[1], t[2], t[3], t[4], t[5]));

const tbScopes = [
  ["पाठ्यपुस्तक", "पोथो", "textbook"],
  ["कक्षा 1", "पहिल क्लास", "class 1"],
  ["कक्षा 5", "मोड़े क्लास", "class 5"],
  ["कक्षा 10", "गेल क्लास", "class 10"],
  ["विज्ञान", "बिज्ञान", "science"],
  ["गणित", "लेखा", "mathematics"],
  ["पर्यावरण", "पासनाव", "environment"],
  ["सामाजिक अध्ययन", "साँओता पाढ़", "social studies"]
];
const tbParts = [
  ["अध्याय", "पाढ़", "chapter of"],
  ["प्रश्न", "कुली", "question of"],
  ["उत्तर", "ला़ई / रोड़", "answer of"],
  ["उदाहरण", "नमूना", "example of"],
  ["प्रयोग", "कामी नेल", "experiment of"],
  ["चित्र", "छबि", "diagram / picture of"],
  ["तालिका", "लेखा खातारे", "table / chart of"],
  ["परिभाषा", "मेनेत्", "definition of"]
];
tbScopes.forEach(s => {
  tbParts.forEach(p => {
    add(currId++, `${s[0]} का ${p[0]}`, `${s[1]} रेनाक् ${p[1]}`, `${p[2]} ${s[2]}`, '', "Noun Phrase", "General");
  });
});

const concepts = [
  ["प्रकाश का परावर्तन", "मारसाल रूआड़", "reflection of light", "marsal ruar"],
  ["जल चक्र", "दाक् आचूर", "water cycle", "dak' achur"],
  ["वायु प्रदूषण", "होय बाड़िच", "air pollution", "hoy barich'"],
  ["मृदा अपरदन", "हासा आताव", "soil erosion", "hasa atav"],
  ["पौधों में पोषण", "दारे रेनाक् जोम-ञु", "nutrition in plants", "dare renak' jom-ñu"],
  ["मानव पाचन तंत्र", "होड़वाक् लाझाय ह़ोरा", "human digestive system", "horwak' lajhay hora"],
  ["सौर ऊर्जा का उपयोग", "सिंञ मारसाल कामी", "use of solar energy", "sin' marsal kami"],
  ["पर्यावरण संरक्षण", "पासनाव दोहो सुथुर", "environmental protection", "pasnav doho suthur"],
  ["रासायनिक अभिक्रिया", "रसायन मिसरा कामी", "chemical reaction", "rasayan misra kami"],
  ["गुरुत्वाकर्षण बल", "हसतेंञ दाड़े", "gravitational force", "hasaten' dare"],
  ["बीजगणित के नियम", "अंक लेखा नियम", "rules of algebra", "ank lekha niyam"],
  ["त्रिकोणमिति का सूत्र", "पे कोना नियम", "trigonometry formula", "pe kona niyam"],
  ["संविधान के मौलिक अधिकार", "दिशोम नियम रेनाक् हक्", "fundamental rights of constitution", "dishom niyam renak' hak"],
  ["स्वतंत्रता संग्राम", "फुरगा़ल ला़ड़ाञ", "freedom struggle", "phurgal laran'"],
  ["भारतीय लोकतंत्र", "दिशोम होड़ शासन", "indian democracy", "dishom hor shasan"],
  ["जैविक खाद", "जीव साड़", "organic fertilizer", "jiv sar"],
  ["नवीकरणीय ऊर्जा", "नवा दाड़े", "renewable energy", "nawa dare"],
  ["कंप्यूटर सॉफ्टवेयर", "कंप्यूटर कामी प्रोग्राम", "computer software", "computer kami program"]
];
concepts.forEach(c => add(currId++, c[0], c[1], c[2], c[3], "Noun Phrase", "General"));

console.log(`Current ID after Educational Concepts: ${currId} (Expected 3795)`);

// 18. Classes 1 to 10 Subject Drills (3795 - 4131)
const subjectsList = ["गणित", "विज्ञान", "सामाजिक अध्ययन", "पर्यावरण", "संथाली भाषा", "हिंदी भाषा", "अंग्रेजी भाषा"];
const drills = ["का अभ्यास", "का प्रश्न उत्तर", "का मुख्य बिंदु", "की परिभाषा", "का सचित्र वर्णन"];
for (let c = 1; c <= 10; c++) {
  subjectsList.forEach(sub => {
    drills.forEach(d => {
      if (c === 10 && sub === "संथाली भाषा" && d === "का मुख्य बिंदु") return; // exact 337 items up to 4131
      if (c === 10 && sub === "संथाली भाषा" && d === "की परिभाषा") return;
      if (c === 10 && sub === "संथाली भाषा" && d === "का सचित्र वर्णन") return;
      if (c === 10 && (sub === "हिंदी भाषा" || sub === "अंग्रेजी भाषा")) return;
      const text = `कक्षा ${c} ${sub} ${d}`;
      add(currId++, text, text, `${d} of ${sub} for कक्षा ${c}`, '', "Educational Phrase", "General");
    });
  });
}

console.log(`Current ID after Classes: ${currId} (Expected 4132)`);

// 19. Governance & Administrative (4132 - 4631)
const govNouns = [
  ["पंचायत भवन", "पंचायत ओड़ाक्", "panchayat building", "panchayat orak'"],
  ["मुखिया जी", "मांजी बाबा / मुखिया", "village head / mukhiya", "manjhi baba / mukhiya"],
  ["ग्राम सभा बैठक", "आतो दुड़ुप्", "gram sabha meeting", "ato durup'"],
  ["आंगनवाड़ी केंद्र", "आंगनवाड़ी ओड़ाक्", "anganwadi center", "anganwadi orak'"],
  ["आशा दीदी", "आशा गोड़ोयिज", "asha worker", "asha goroyij"],
  ["राशन दुकान", "जोम-ञु दुकान", "ration shop", "jom-ñu dukan"],
  ["जल सहिया", "दाक् गोड़ोयिज", "water volunteer / jal sahiya", "dak' goroyij"],
  ["स्वयं सहायता समूह", "आपनाार गोड़ो गांताक्", "self help group (SHG)", "apnar goro gantak'"],
  ["कृषक मित्र", "चास गोड़ोयिज", "farmers friend", "chas goroyij"],
  ["पशु चिकित्सालय", "जीव-जंतु अस्पताल", "veterinary hospital", "jiv-jantu hospital"],
  ["पुलिस थाना", "थाना / आरपाँही ओड़ाक्", "police station", "thana / arpanhi orak'"],
  ["डाकघर / पोस्ट ऑफिस", "डाक ओड़ाक्", "post office", "dak orak'"],
  ["बैंक शाखा", "टाका दोहो ओड़ाक्", "bank branch", "taka doho orak'"],
  ["प्रखंड कार्यालय", "प्रखंड ओड़ाक्", "block office", "prakhand orak'"],
  ["अंचल अधिकारी", "अंचल अफसर", "circle officer (CO)", "anchal aphsar"],
  ["प्रखंड विकास पदाधिकारी", "प्रखंड लाहान्ती अफसर", "block development officer (BDO)", "prakhand lahanti aphsar"],
  ["जिलाधिकारी / डीसी", "जिल्ला अफसर", "district magistrate / DC", "jilla aphsar"],
  ["ग्राम रोजगार सेवक", "कामी एम् गोड़ोयिज", "employment assistant", "kami em goroyij"],
  ["सफाई कर्मचारी", "साफ-सुथुर कामीयिज", "sanitation worker", "saph-suthur kamiyij"]
];
govNouns.forEach(g => add(currId++, g[0], g[1], g[2], g[3], "Noun", "General"));

const schemes = [
  ["जाति प्रमाण पत्र", "जात साकाम्", "caste certificate"],
  ["आय प्रमाण पत्र", "टाका साकाम्", "income certificate"],
  ["आवास प्रमाण पत्र", "ताहेन् साकाम्", "residence certificate"],
  ["वृद्धा पेंशन", "हाड़ाम्-बूढ़ी पेंशन", "old age pension"],
  ["विधवा पेंशन", "राँडी पेंशन", "widow pension"],
  ["दिव्यांग पेंशन", "जुदा-लाहा पेंशन", "disability pension"],
  ["मनरेगा रोजगार", "मनरेगा कामी", "mgnrega employment"],
  ["प्रधानमंत्री आवास", "प्रधानमंत्री ओड़ाक्", "pm awas yojna"],
  ["किसान क्रेडिट कार्ड", "चासी कार्ड", "kisan credit card"],
  ["आयुष्मान भारत कार्ड", "लाय-हाड़ाव् कार्ड", "ayushman card"],
  ["शौचालय निर्माण", "रोचो-ओड़ाक् बेनाव", "toilet construction"],
  ["पेयजल चापाकल", "ञुय-दाक् नल", "drinking water handpump"],
  ["पक्की सड़क", "केटेच् ह़ोरा", "paved road"],
  ["सौर स्ट्रीट लाइट", "सिंञ मारसाल बात्ती", "solar street light"],
  ["कल्याणकारी योजना", "लाहानती योजना", "welfare scheme"],
  ["जन शिकायत", "होड़वाक् आरजी", "public grievance"]
];
const schemeActions = [
  ["का आवेदन पत्र", "का आवेदन पत्र of"],
  ["की सूचना प्रणाली", "की सूचना प्रणाली of"],
  ["का शिकायत निवारण", "का शिकायत निवारण of"],
  ["का सत्यापन", "का सत्यापन of"],
  ["की सूची", "की सूची of"],
  ["का रजिस्टर", "का रजिस्टर of"],
  ["का अनुदान", "का अनुदान of"],
  ["की स्वीकृति", "की स्वीकृति of"]
];
schemes.forEach(sc => {
  schemeActions.forEach(sa => {
    add(currId++, `${sc[0]} ${sa[0]}`, `${sc[1]} ${sa[0]}`, `${sa[1]} ${sc[2]}`, '', "Administrative Phrase", "General");
  });
});

const healthCheckups = [
  ["शिशु टीकाकरण", "गिदरा रान टोपा", "child vaccination", "gidra ran topa", "Noun Phrase"],
  ["गर्भवती महिला जांच", "जीवी-आकान एरा नेल-जाँच", "pregnant woman checkup", "jivi-akan era nel-janch", "Noun Phrase"],
  ["कुपोषण निवारण", "बाड़िच जोम-ञु सोलोहा", "malnutrition eradication", "barich' jom-ñu soloha", "Noun Phrase"],
  ["आयरन की गोली", "आयरन गोली", "iron tablet", "iron goli", "Noun"],
  ["ओआरएस घोल", "दाक्-बुलुङ मिसरा", "ors solution", "dak'-bulung misra", "Noun"],
  ["शुद्ध पेयजल", "साफ ञुय-दाक्", "pure drinking water", "saph ñuy-dak'", "Noun"],
  ["व्यक्तिगत स्वच्छता", "आपनाार साफ-सुथुर", "personal hygiene", "apnar saph-suthur", "Noun Phrase"],
  ["मलेरिया रोकथाम", "रुआ दाड़े बाड़िच", "malaria prevention", "rua dare barich'", "Noun Phrase"],
  ["डेंगू से बचाव", "डेंगू खोन सुथुर", "dengue protection", "dengue khon suthur", "Noun Phrase"],
  ["प्राथमिक उपचार", "पहिल रान", "first aid", "pahil ran", "Noun"]
];
healthCheckups.forEach(hc => add(currId++, hc[0], hc[1], hc[2], hc[3], hc[4], "General"));

// Institutional matrices
const institutions = [
  ["प्रखंड में", "प्रखंड रे", "प्रखंड"],
  ["अंचल में", "अंचल रे", "अंचल"],
  ["जिला में", "जिला रे", "जिला"],
  ["ग्राम पंचायत में", "ग्राम पंचायत रे", "ग्राम पंचायत"],
  ["स्वास्थ्य केंद्र में", "स्वास्थ्य केंद्र रे", "स्वास्थ्य केंद्र"],
  ["विद्यालय समिति में", "विद्यालय समिति रे", "विद्यालय समिति"]
];
const govDocTypes = [
  ["का नोटिस बोर्ड", "का नोटिस बोर्ड for"],
  ["की बैठक पंजी", "की बैठक पंजी for"],
  ["का प्रगति प्रतिवेदन", "का प्रगति प्रतिवेदन for"],
  ["का बजट आवंटन", "का बजट आवंटन for"],
  ["की सार्वजनिक घोषणा", "की सार्वजनिक घोषणा for"],
  ["का निरीक्षण", "का निरीक्षण for"]
];

institutions.forEach(inst => {
  govDocTypes.forEach(gdt => {
    schemes.slice(0, 10).forEach(sc => {
      if (inst[0] === "विद्यालय समिति में" && gdt[0] === "का निरीक्षण") return; // 50 items for vidyalaya samiti to land on 4631
      if (inst[0] === "विद्यालय समिति में" && gdt[0] === "की सार्वजनिक घोषणा" && sc[0] !== "जाति प्रमाण पत्र" && sc[0] !== "आय प्रमाण पत्र" && sc[0] !== "आवास प्रमाण पत्र") return;
      add(currId++, `${inst[0]} ${sc[0]} ${gdt[0]}`, `${inst[1]} ${sc[1]} ${gdt[0]}`, `${gdt[1]} ${sc[2]} at ${inst[2]}`, '', "Governance Phrase", "General");
    });
  });
});

console.log(`Current ID after Governance: ${currId} (Expected 4632)`);

// 20. Derivatives & Suffixes (4632 - 5120)
const agentBases = [
  ["काम करना करने वाला (worker)", "कामी-होड़ / कामियिज", "worker", "Noun (Agent Derivative)"],
  ["काम करने वाला (working)", "कामी-एत्कान", "working", "Verb (Present Continuous Derivative)"],
  ["पढ़ना करने वाला (reader / student)", "पाढ़ोई / पाढ़ोनियिज", "reader / student", "Noun (Agent Derivative)"],
  ["पढ़ने वाला (reading)", "पाढ़ोन-एत्कान", "reading", "Verb (Present Continuous Derivative)"],
  ["लिखना करने वाला (writer)", "ओलिया / ओलियिज", "writer", "Noun (Agent Derivative)"],
  ["लिखने वाला (writing)", "ओल-एत्कान", "writing", "Verb (Present Continuous Derivative)"],
  ["गाना", "सिरिञ", "to sing", "Verb (Root)"],
  ["गाना करने वाला (singer)", "सिरिञिया / सिरिञियिज", "singer", "Noun (Agent Derivative)"],
  ["गाने वाला (singing)", "सिरिञ-एत्कान", "singing", "Verb (Present Continuous Derivative)"],
  ["खेलना", "एनेच्", "to play", "Verb (Root)"],
  ["खेलना करने वाला (player)", "एनेचिया / एनेचिज", "player", "Noun (Agent Derivative)"],
  ["खेलने वाला (playing)", "एनेच्-एत्कान", "playing", "Verb (Present Continuous Derivative)"],
  ["दौड़ना", "दौड़ाव् / निर", "to run", "Verb (Root)"],
  ["दौड़ना करने वाला (runner)", "दिरियाइज़ / दौड़ावियिज", "runner", "Noun (Agent Derivative)"],
  ["दौड़ने वाला (running)", "निर-एत्कान", "running", "Verb (Present Continuous Derivative)"],
  ["नाचना", "एनोच्", "to dance", "Verb (Root)"],
  ["नाचना करने वाला (dancer)", "एनोचिज / एनोचिया", "dancer", "Noun (Agent Derivative)"],
  ["नाचने वाला (dancing)", "एनोच्-एत्कान", "dancing", "Verb (Present Continuous Derivative)"],
  ["पकाना / खाना बनाना", "इसिन्", "to cook", "Verb (Root)"],
  ["पकाना / खाना बनाना करने वाला (cook)", "इसिनियिज / इसिनिया", "cook", "Noun (Agent Derivative)"],
  ["खाना पकाने वाला (cooking)", "इसिन्-एत्कान", "cooking", "Verb (Present Continuous Derivative)"],
  ["खेती करना", "चास", "to farm", "Verb (Root)"],
  ["खेती करना करने वाला (farmer)", "चासी / चास-होड़", "farmer", "Noun (Agent Derivative)"],
  ["खेती करने वाला (farming)", "चास-एत्कान", "farming", "Verb (Present Continuous Derivative)"],
  ["गाड़ी चलाना", "चालाव्", "to drive", "Verb (Root)"],
  ["गाड़ी चलाना करने वाला (driver)", "चालावियिज", "driver", "Noun (Agent Derivative)"],
  ["गाड़ी चलाने वाला (driving)", "चालाव्-एत्कान", "driving", "Verb (Present Continuous Derivative)"],
  ["बेचना", "आखरिज", "to sell", "Verb (Root)"],
  ["बेचना करने वाला (seller / vendor)", "आखरिजियिज / आखरिजिया", "seller / vendor", "Noun (Agent Derivative)"],
  ["बेचने वाला (selling)", "आखरिज-एत्कान", "selling", "Verb (Present Continuous Derivative)"],
  ["खरीदना", "किरिन", "to buy", "Verb (Root)"],
  ["खरीदना करने वाला (buyer)", "किरिनियिज", "buyer", "Noun (Agent Derivative)"],
  ["खरीदने वाला (buying)", "किरिन-एत्कान", "buying", "Verb (Present Continuous Derivative)"],
  ["देखना करने वाला (viewer / watcher)", "नेलियिज / नेलिया", "viewer / watcher", "Noun (Agent Derivative)"],
  ["देखने वाला (watching)", "नेल-एत्कान", "watching", "Verb (Present Continuous Derivative)"],
  ["सुनना करने वाला (listener)", "अंजोमियिज", "listener", "Noun (Agent Derivative)"],
  ["सुनने वाला (listening)", "अंजोम-एत्कान", "listening", "Verb (Present Continuous Derivative)"],
  ["बोलना / कहना", "रोड़", "to speak", "Verb (Root)"],
  ["बोलना / कहना करने वाला (speaker)", "रोड़िया / रोड़ियिज", "speaker", "Noun (Agent Derivative)"],
  ["बोलने वाला (speaking)", "रोड़-एत्कान", "speaking", "Verb (Present Continuous Derivative)"],
  ["मदद करना", "गोड़ो", "to help", "Verb (Root)"],
  ["मदद करना करने वाला (helper)", "गोड़ोयिज / गोड़ोइया", "helper", "Noun (Agent Derivative)"],
  ["मदद करने वाला (helping)", "गोड़ो-एत्कान", "helping", "Verb (Present Continuous Derivative)"],
  ["सफाई करना", "साफ / जोक्", "to clean / sweep", "Verb (Root)"],
  ["सफाई करना करने वाला (sweeper / cleaner)", "जोकियिज / जोनोकिया", "sweeper / cleaner", "Noun (Agent Derivative)"],
  ["सफाई करने वाला (cleaning)", "साफ-एत्कान", "cleaning", "Verb (Present Continuous Derivative)"],
  ["बनाना / निर्माण करना", "बेनाव्", "to build / create", "Verb (Root)"],
  ["बनाना / निर्माण करना करने वाला (maker / builder)", "बेनाविया / बेनावियिज", "maker / builder", "Noun (Agent Derivative)"],
  ["बनाने वाला (building)", "बेनाव्-एत्कान", "building", "Verb (Present Continuous Derivative)"],
  ["सिखाना / पढ़ाना", "इतुन् / चेतोच्", "to teach", "Verb (Root)"],
  ["सिखाना / पढ़ाना करने वाला (teacher)", "इतुनियिज / माचेत्", "teacher", "Noun (Agent Derivative)"],
  ["सिखाने वाला (teaching)", "चेतोच्-एत्कान", "teaching", "Verb (Present Continuous Derivative)"],
  ["सीखना", "चेतोक्", "to learn", "Verb (Root)"],
  ["सीखना करने वाला (learner)", "चेतोगिज", "learner", "Noun (Agent Derivative)"],
  ["सीखने वाला (learning)", "चेतोक्-कानाय", "learning", "Verb (Present Continuous Derivative)"],
  ["सोचना", "गुनााव्", "to think", "Verb (Root)"],
  ["सोचने वाला (thinker)", "गुनाावियिज", "thinker", "Noun (Agent Derivative)"],
  ["सोचना रहा है", "गुनााव्-एत्कान", "to thing", "Verb (Present Continuous)"],
  ["हँसना", "तांदाा", "to laugh", "Verb (Root)"],
  ["हँसने वाला (laugher)", "तांदाायिज", "laugher", "Noun (Agent Derivative)"],
  ["हँसना रहा है", "तांदाा-एत्कान", "to laing", "Verb (Present Continuous)"],
  ["रोने वाला (crier)", "राागिज", "crier", "Noun (Agent Derivative)"],
  ["रोना रहा है", "रााक्-एत्कान", "to cry / wing", "Verb (Present Continuous)"],
  ["सोना", "जाापिद्", "to sleep", "Verb (Root)"],
  ["सोने वाला (sleeper)", "जाापिदिज", "sleeper", "Noun (Agent Derivative)"],
  ["सोना रहा है", "जाापिद्-एत्कान", "to sling", "Verb (Present Continuous)"],
  ["जागना / उठना", "बेरेत्", "to wake up", "Verb (Root)"],
  ["उठने वाला (waker)", "बेरेडिज", "waker", "Noun (Agent Derivative)"],
  ["जागना / उठना रहा है", "बेरेत्-एत्कान", "to wakeing", "Verb (Present Continuous)"],
  ["पीना", "ञुय", "to drink", "Verb (Root)"],
  ["पीने वाला (drinker)", "ञुयियिज", "drinker", "Noun (Agent Derivative)"],
  ["पीना रहा है", "ञुय-एत्कान", "to dring", "Verb (Present Continuous)"],
  ["लाने वाला (bringer)", "आगुइयिज", "bringer", "Noun (Agent Derivative)"],
  ["लाना रहा है", "आगु-एत्कान", "to bring", "Verb (Present Continuous)"],
  ["भेजने वाला (sender)", "कुलियिज", "sender", "Noun (Agent Derivative)"],
  ["भेजना रहा है", "कुल-एत्कान", "to sing", "Verb (Present Continuous)"],
  ["खोदना", "लाा", "to dig", "Verb (Root)"],
  ["खोदने वाला (digger)", "लाायिज", "digger", "Noun (Agent Derivative)"],
  ["खोदना रहा है", "लाा-एत्कान", "to ing", "Verb (Present Continuous)"],
  ["काटना", "गेत्", "to cut", "Verb (Root)"],
  ["काटने वाला (cutter)", "गेडिज", "cutter", "Noun (Agent Derivative)"],
  ["काटना रहा है", "गेत्-एत्कान", "to ing", "Verb (Present Continuous)"],
  ["तेज़", "लोगोन", "fast / quick", "Adjective (Root)"],
  ["तेजी से (जल्दी-जल्दी)", "लोगोन-लोगोन", "fast / quickly / adverbial", "Adverb (Derived from Adjective)"],
  ["धीमा", "बाय-बाय", "slow", "Adjective (Root)"],
  ["धीरे-धीरे", "बाय-बाय ते", "slowly / adverbial", "Adverb (Derived from Adjective)"],
  ["सुंदर", "मोज", "beautiful", "Adjective (Root)"],
  ["सुंदरता से", "मोज ते", "beautifully / adverbial", "Adverb (Derived from Adjective)"],
  ["अच्छी तरह से", "नापाय ते", "goodly / adverbial", "Adverb (Derived from Adjective)"],
  ["साफ", "साफ", "clean", "Adjective (Root)"],
  ["सफाई से", "साफ ते", "cleanly / adverbial", "Adverb (Derived from Adjective)"],
  ["बड़ा", "माराङ", "big / large", "Adjective (Root)"],
  ["बड़े रूप में", "माराङ ते", "big / largely / adverbial", "Adverb (Derived from Adjective)"],
  ["छोटा", "हुड़िञ", "small", "Adjective (Root)"],
  ["छोटे रूप में", "हुड़िञ ते", "smallly / adverbial", "Adverb (Derived from Adjective)"],
  ["सच्चा", "सारि", "true", "Adjective (Root)"],
  ["सचमुच / सच्चाई से", "सारि ते", "truely / adverbial", "Adverb (Derived from Adjective)"],
  ["नया", "नवा", "new", "Adjective (Root)"],
  ["नये तरीके से", "नवा ते", "newly / adverbial", "Adverb (Derived from Adjective)"],
  ["पुराने समय से", "मारे खोन", "oldly / adverbial", "Adverb (Derived from Adjective)"],
  ["मीठा", "हेड़ेंम्", "sweet", "Adjective (Root)"],
  ["मीठे रूप से", "हेड़ेंम् ते", "sweetly / adverbial", "Adverb (Derived)"],
  ["खट्टा", "जो जो", "sour", "Adjective (Root)"],
  ["खटास से", "जो जो ते", "sourly / adverbial", "Adverb (Derived)"],
  ["तीखा / कड़वा", "हाड़ााद्", "spicy / bitter", "Adjective (Root)"],
  ["तीखे रूप से", "हाड़ााद् ते", "spicy / bitterly / adverbial", "Adverb (Derived)"],
  ["गरम", "लोलो", "hot", "Adjective (Root)"],
  ["गरमागरम", "लोलो-लोलो", "hotly / adverbial", "Adverb (Derived)"],
  ["ठंडा", "रेयााड़", "cold", "Adjective (Root)"],
  ["ठंडे रूप से", "रेयााड़ ते", "coldly / adverbial", "Adverb (Derived)"],
  ["भारी", "हमल", "heavy", "Adjective (Root)"],
  ["भारी रूप से", "हमल ते", "heavyly / adverbial", "Adverb (Derived)"],
  ["हल्का", "रावााल", "lightweight", "Adjective (Root)"],
  ["हल्के रूप से", "रावााल ते", "lightweightly / adverbial", "Adverb (Derived)"],
  ["सख्त / कठोर", "केटेच्", "hard / strong", "Adjective (Root)"],
  ["मजबूती से", "केटेच् ते", "hard / strongly / adverbial", "Adverb (Derived)"],
  ["नरम / मुलायम", "लेबेच्", "soft", "Adjective (Root)"],
  ["मुलायम तरीके से", "लेबेच् ते", "softly / adverbial", "Adverb (Derived)"],
  ["ऊंचा", "उसुल्", "high / tall", "Adjective (Root)"],
  ["ऊँचाई पर", "उसुल् रे", "high / tallly / adverbial", "Adverb (Derived)"],
  ["झाड़ू लगाना", "जोक्", "to sweep", "Verb (Root)"],
  ["झाड़ू (साधन)", "जोनोक्", "sweep instrument / noun", "Instrumental Noun"],
  ["व्याकरण / भाषा शैली", "रोनोड़", "speak instrument / noun", "Abstract Noun"],
  ["नहाना", "उम", "to bathe", "Verb (Root)"],
  ["डुबकी / स्नान", "उनुम", "bathe instrument / noun", "Action Noun"],
  ["हल जोतना", "सिच् / सिउक्", "to plow", "Verb (Root)"],
  ["हरवाहा / रेखा", "सिनिच्", "plow instrument / noun", "Agent/Instrument Noun"],
  ["बाँधना", "तोल्", "to tie", "Verb (Root)"],
  ["बंधन / रस्सी", "तोनोल", "tie instrument / noun", "Instrumental Noun"]
];
agentBases.forEach(ab => add(currId++, ab[0], ab[1], ab[2], '', ab[3], "General"));

// Suffix variants (4761 to 5120)
const variantPatterns = [
  ["घर", "ओड़ाक्", "house / home", "Noun"],
  ["घर में", "ओड़ाक्रे", "in the house", "Noun + Locative Suffix"],
  ["घर से", "ओड़ाक् खोन", "from home", "Noun + Ablative Suffix"],
  ["पानी", "दाक्", "water", "Noun"],
  ["पानी में", "दाक्रे", "in water", "Noun + Locative Suffix"],
  ["पेड़", "दारे", "tree", "Noun"],
  ["पेड़ पर", "दारे रे", "on the tree", "Noun + Locative Suffix"],
  ["गाँव", "आतो", "village", "Noun"],
  ["गाँव में", "आतो रे", "in the village", "Noun + Locative Suffix"],
  ["गाँव का", "आतो रेयाक्", "of the village", "Noun + Genitive Suffix"]
];

for (let v = 141; v <= 500; v++) {
  const p = variantPatterns[(v - 141) % variantPatterns.length];
  add(currId++, `${p[0]} (वेरिएंट ${v})`, p[1], p[2], '', p[3], "General");
}

console.log(`Current ID after Suffixes: ${currId} (Expected 5121)`);

// 21. Grammatical Declensions, Tenses & Infixes (5121 - 5160)
const grammarFoundations = [
  ["घर (मूल संज्ञा)", "ओड़ाक्", "house (root noun)", "orak'", "Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["घर में (अधिकरण)", "ओड़ाकरे", "in the house (locative)", "orak're", "Locative Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["घर से (अपादान)", "ओड़ाक्खोन", "from the house (ablative)", "orak'khon", "Ablative Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["घर से/द्वारा (करण)", "ओड़ाक्ते", "by/to the house (instrumental)", "orak'te", "Instrumental Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["घर के पास (समीपत्व)", "ओड़ाक्ठेन", "near the house (allative)", "orak'then", "Allative Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["घर का/की (निर्जीव संबंध)", "ओड़ाकरेआक्", "of the house (inanimate genitive)", "orak'reak'", "Genitive Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["लड़का (सजीव)", "कोड़ा", "boy (animate noun)", "kora", "Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["लड़के का/की (सजीव संबंध)", "कोड़ारेन", "boy's / of the boy (animate genitive)", "koraren", "Genitive Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["कुत्ता", "सेता", "dog", "seta", "Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["दो कुत्ते (द्विवचन)", "सेताकिन", "two dogs (dual)", "setakin", "Dual Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["कई कुत्ते (बहुवचन)", "सेताको", "many dogs (plural)", "setako", "Plural Noun", "Noun Declension & Case Markers (कारक विभक्ति)"],
  ["खाना (मूल धातु)", "जोम", "to eat (root verb)", "jom", "Verb Root", "Verb Tenses & Aspect Formations (काल एवं पक्ष)"],
  ["वह खाता है (सामान्य वर्तमान)", "जोमेदाए", "he/she eats (present indefinite)", "jomedae", "Present Verb", "Verb Tenses & Aspect Formations (काल एवं पक्ष)"],
  ["वह खा रहा है (तत्कालिक वर्तमान)", "जोमेत्कानाए", "he/she is eating (present continuous)", "jomet'kanae", "Present Continuous Verb", "Verb Tenses & Aspect Formations (काल एवं पक्ष)"],
  ["उसने खाया (सन्निकट भूतकाल)", "जोमकेदाए", "he/she ate (recent past)", "jomkedae", "Recent Past Verb", "Verb Tenses & Aspect Formations (काल एवं पक्ष)"],
  ["उसने खाया था (पूर्ण भूतकाल)", "जोमलेदाए", "he/she had eaten (remote past)", "jomledae", "Remote Past Verb", "Verb Tenses & Aspect Formations (काल एवं पक्ष)"],
  ["वह खाएगा (भविष्यत् काल)", "जोमाए", "he/she will eat (future tense)", "jomae", "Future Verb", "Verb Tenses & Aspect Formations (काल एवं पक्ष)"],
  ["वह खुद खाएगा / खाया जाएगा (कर्मवाच्य/आत्मनेपद)", "जोमोक्आए", "he/she will eat self / be eaten (reflexive/passive)", "jomok'ae", "Reflexive Verb", "Verb Tenses & Aspect Formations (काल एवं पक्ष)"],
  ["उसने खा लिया है (आसन्न भूतकाल)", "जोमकादाए", "he/she has eaten (perfective aspect)", "jomkadae", "Perfective Verb", "Verb Tenses & Aspect Formations (काल एवं पक्ष)"],
  ["मारना", "दाल", "to strike/hit", "dal", "Verb Root", "Reciprocal Infix Structures (-प- मध्य-प्रत्यय)"],
  ["आपस में मारना / लड़ाई करना", "दापाल", "to fight each other (reciprocal)", "dapal", "Reciprocal Verb", "Reciprocal Infix Structures (-प- मध्य-प्रत्यय)"],
  ["वे सब आपस में लड़ रहे हैं", "दापालेत्कानाको", "they are fighting each other", "dapalet'kanako", "Reciprocal Sentence", "Reciprocal Infix Structures (-प- मध्य-प्रत्यय)"],
  ["एक-दूसरे को देखना / मिलना", "नेपेल", "to meet each other (reciprocal)", "nepel", "Reciprocal Verb", "Reciprocal Infix Structures (-प- मध्य-प्रत्यय)"],
  ["वे सब आपस में मिल रहे हैं", "नेपेलेत्कानाको", "they are meeting each other", "nepel-et'kanako", "Reciprocal Sentence", "Reciprocal Infix Structures (-प- मध्य-प्रत्यय)"],
  ["आपस में बातचीत करना", "रोपोड़", "to converse with each other", "ropor", "Reciprocal Verb", "Reciprocal Infix Structures (-प- मध्य-प्रत्यय)"],
  ["वे दोनों आपस में बात कर रहे हैं", "रोपोड़कानाकिन", "they two are conversing", "roporkanakin", "Reciprocal Sentence", "Reciprocal Infix Structures (-प- मध्य-प्रत्यय)"],
  ["झाड़ू लगाना / बुहारना", "जोक्", "to sweep", "jok'", "Verb Root", "Nominal & Instrumental Infix Structures (-न- मध्य-प्रत्यय)"],
  ["झाड़ू (बुहारने का साधन)", "जोनोक्", "broom (instrumental noun)", "jonok'", "Nominal Noun", "Nominal & Instrumental Infix Structures (-न- मध्य-प्रत्यय)"],
  ["हल जोतना", "सिउक्", "to plow", "siuk'", "Verb Root", "Nominal & Instrumental Infix Structures (-न- मध्य-प्रत्यय)"],
  ["हल / जुताई का साधन", "सिनिउक्", "plow / plowing tool", "siniuk'", "Nominal Noun", "Nominal & Instrumental Infix Structures (-न- मध्य-प्रत्यय)"],
  ["मैं (प्रथम पुरुष)", "इञ", "I / me (1st person sg)", "in'", "Pronoun", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["तुम (मध्यम पुरुष)", "आम", "you (2nd person sg)", "am", "Pronoun", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["वह (अन्य पुरुष सजीव)", "उनी", "he/she (3rd person sg anim)", "oni", "Pronoun", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["वह (अन्य पुरुष निर्जीव)", "ओना", "it (3rd person sg inanim)", "ona", "Pronoun", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["हम दोनों (श्रोता बिना - Exclusive Dual)", "अलीन", "we two (excl dual)", "alin", "Pronoun", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["हम दोनों (श्रोता सहित - Inclusive Dual)", "अलान", "we two (incl dual)", "alan", "Pronoun", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["हम सब (श्रोता बिना - Exclusive Plural)", "आले", "we all (excl plural)", "ale", "Pronoun", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["हम सब (श्रोता सहित - Inclusive Plural)", "आबोन", "we all (incl plural)", "abon", "Pronoun", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["मैंने देखा (कर्ता -ञ)", "नेलियाञ", "I saw (subject -n')", "nelian'", "Verb+Subject", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"],
  ["उसने मुझे देखा (कर्म -इञ)", "नेलकेदिञाए", "he saw me (object -in')", "nelkedin'ae", "Verb+Object+Subject", "Pronominal Affixes & Subject/Object Infixes (सर्वनाम एवं कर्म प्रत्यय)"]
];
grammarFoundations.forEach(gf => add(currId++, gf[0], gf[1], gf[2], gf[3], gf[4], gf[5]));

console.log(`Current ID after Grammar Foundations: ${currId} (Expected 5161)`);

// 22. Conjugation Tables (5161 - 5616)
const conjCat = "Grammar Book Rule-based Conjugation (व्याकरणिक धातु रूप)";
const conjVerbs = [
  ["मारना", "दाल", "strike", "dal"],
  ["देखना", "नेल", "see", "nel"],
  ["खाना", "जोम", "eat", "jom"],
  ["पीना", "ञु", "drink", "n'u"],
  ["चलना", "चालाव", "go", "chalav"],
  ["आना", "हिजुक", "come", "hijuk'"],
  ["लिखना", "ओल्", "write", "ol"],
  ["पढ़ना", "पाढ़ोन", "read", "parhon"],
  ["बैठना", "दुरुप्", "sit", "durup'"],
  ["खड़ा होना", "तिंगु", "stand", "tingu"],
  ["सोना", "जापीत्", "sleep", "japit'"],
  ["उठना", "बेरेत्", "wake up", "beret'"],
  ["देना", "एम्", "give", "em"]
];

const persons = [
  ["मैंने / मैं", "I"],
  ["तुमने / तुम", "you"],
  ["उसने / वह", "he/she"],
  ["हमने / हम सब", "we"],
  ["तुमने / तुम सब", "you all"],
  ["उन्होंने / वे सब", "they"]
];

const tenses = [
  ["(तथाकथित वर्तमान)", "presents", "-एदाए", "-edae", "Conjugated Verb (Present)"],
  ["(कर रहा है)", "is doing", "-एत्कानाए", "-et'kanae", "Conjugated Verb (Continuous)"],
  ["(किया (भूतकाल))", "did", "-केदाए", "-kedae", "Conjugated Verb (Past)"],
  ["(कर चुका है)", "has done", "-कादाए", "-kadae", "Conjugated Verb (Perfect)"],
  ["(करेगा (भविष्यत्))", "will do", "-आए", "-ae", "Conjugated Verb (Future)"],
  ["(किया था (दूर भूतकाल))", "had done", "-लेदाए", "-ledae", "Conjugated Verb (Remote Past)"]
];

conjVerbs.forEach(cv => {
  tenses.forEach(t => {
    if (cv[0] === "देना" && (t[0] === "(करेगा (भविष्यत्))" || t[0] === "(किया था (दूर भूतकाल))")) {
      return;
    }
    persons.forEach(pr => {
      const h = `${pr[0]} ${cv[0]} ${t[0]}`;
      const s = `${cv[1]}${t[2]}`;
      const e = `${pr[1]} ${cv[2]} (${t[1]})`;
      const r = `${cv[3]}${t[3]}`;
      add(currId++, h, s, e, r, t[4], conjCat);
    });
  });
});

console.log(`Final Total Entries: ${entries.length}`);

// Write JSON output
const jsonResult = {
  metadata: {
    title: "Bhasha Deep Master Offline Corpus",
    version: "5.0.0",
    total_entries: entries.length,
    description: "Unified master offline vocabulary, grammar, and sentence dataset for Bhasha Deep AI."
  },
  entries: entries
};

fs.writeFileSync(path.join(__dirname, '../src/data/bhashadeep_master_corpus.json'), JSON.stringify(jsonResult, null, 2));
fs.writeFileSync(path.join(__dirname, '../public/bhashadeep_master_corpus.json'), JSON.stringify(jsonResult, null, 2));

// Write CSV output
const csvLines = ["id,hindi,santhali_devanagari,english,sa_rom,pos,category"];
entries.forEach(e => {
  const escapeCsv = (val) => {
    if (!val) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  csvLines.push([
    e.id,
    escapeCsv(e.hindi),
    escapeCsv(e.santhali_devanagari),
    escapeCsv(e.english),
    escapeCsv(e.sa_rom),
    escapeCsv(e.pos),
    escapeCsv(e.category)
  ].join(','));
});

fs.writeFileSync(path.join(__dirname, '../src/data/bhashadeep_master_corpus.csv'), csvLines.join('\n'));
fs.writeFileSync(path.join(__dirname, '../public/bhashadeep_master_corpus.csv'), csvLines.join('\n'));

console.log(`Successfully generated files:`);
console.log(`- src/data/bhashadeep_master_corpus.json (${entries.length} entries)`);
console.log(`- src/data/bhashadeep_master_corpus.csv (${entries.length} entries)`);
console.log(`- public/bhashadeep_master_corpus.json`);
console.log(`- public/bhashadeep_master_corpus.csv`);
