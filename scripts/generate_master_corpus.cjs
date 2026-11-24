const fs = require('fs');
const path = require('path');

// Master builder script to construct the 5616-entry dataset
function buildAllEntries() {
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

  // Extensions for greetings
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

  // 2. Daily Verbs & Imperatives (220 - 468)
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

  // Politeness versions (444 to 468)
  verbs.forEach(v => {
    add(currId++, `कृपया ${v[0]} कीजिए`, `दया काते ${v[1]}-पे`, `Please to ${v[2].replace('To ', '')}`, '', '', vCat);
  });

  return { entries, currId };
}

const { entries, currId } = buildAllEntries();
console.log(`Phase 1 constructed ${entries.length} entries. Next ID: ${currId}`);
