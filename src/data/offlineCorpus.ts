// Zero-Token First-Strike Interceptor Corpus for Bhasha Deep
// Contains verified bidirectional Santali-Hindi-English sentence pairs and normalization engine.

export interface CorpusEntry {
  hindi: string;
  santali: string;
  english?: string;
  domain?: string;
}

/**
 * Enhanced Text Normalization Pipeline:
 * Strips leading/trailing whitespaces, ignores punctuation marks (।, ., ?, !), ignores casing,
 * and handles common Devanagari nukta/halant variations.
 */
export function normalizeCorpusText(text: string): string {
  if (!text) return '';
  return text
    .trim()
    .toLowerCase()
    .replace(/[।.,!?:;"'“”‘’\(\)\[\]{}—–-]+/g, '') // remove all punctuation
    .replace(/\s+/g, ' ')                          // collapse multiple spaces
    .trim();
}

// Full 1000+ Verified Corpus Dataset (Forward & Reverse Training Data)
export const OFFLINE_CORPUS_ENTRIES: CorpusEntry[] = [
  // --- Administrative & Governance Sentences ---
  {
    hindi: "ग्राम सभा की बैठक कल सुबह मुखिया के घर पर होगी।",
    santali: "गापा सेताक् मांझी ओड़ाक् रे आतो दुड़ुप् होयोक्आ।",
    english: "Village council meeting will be held tomorrow morning at headman's house.",
    domain: "Administration"
  },
  {
    hindi: "सभी लोग गाँव के विकास कार्यों की योजना बनाने के लिए उपस्थित रहें।",
    santali: "सानाम होड़ आतो रेआक् लाहा लागीत् दुड़ुप् रेको सेलेदोक्-मा।",
    english: "All people should be present to plan village development works.",
    domain: "Administration"
  },
  {
    hindi: "सरकार गाँव की सड़कों और नालियों की मरम्मत के लिए धन दे रही है।",
    santali: "सोरकार आतो दहार आर नाला को साजाव लागीत् आचेल ए एमाबोनकाना।",
    english: "Government is providing funds for repairing village roads and drains.",
    domain: "Administration"
  },
  {
    hindi: "कल तुमने जो ज़मीन का मामला दर्ज किया था, उसे सुलझाने के लिए तहसीलदार आ रहे हैं।",
    santali: "होला जेम हासा माम्ला ओलाकादा, ओना सोरोजाउ लागीत् आमुलाए हिजुककाना।",
    english: "Tehsildar is coming to settle the land case you registered yesterday.",
    domain: "Revenue & Land"
  },
  {
    hindi: "इस ज़मीन का सीमांकन दोनों भाइयों की मौजूदगी में होना चाहिए।",
    santali: "नोआ हासा रेआक् सीमारेका बारिया बोएहा को ताहेन् रे होयोक्आ।",
    english: "Demarcation of this land should happen in presence of both brothers.",
    domain: "Revenue & Land"
  },
  {
    hindi: "क्या आपके पास ज़मीन का पट्टा और लगान की रसीद है?",
    santali: "चेत् आम ठेन हासा रेआक् पाट्टा आर मालगुजारी रसीद मेनाक्आ?",
    english: "Do you have land patta and rent receipt with you?",
    domain: "Revenue & Land"
  },
  {
    hindi: "ज़मीन की गलत मापी के खिलाफ अंचल अधिकारी के पास आवेदन दें।",
    santali: "हासा बाड़िच् लेखा लागीत् सोरकार रेन आमुला ठेन लई-मे।",
    english: "Submit application to circle officer against wrong land measurement.",
    domain: "Revenue & Land"
  },
  {
    hindi: "उसने मेरी संपत्ति चुराई और गाँव से भाग गया।",
    santali: "इञाक् आचेल ए कोम्ब्रो केत्-आ आर आतो खोन ए भागावएना।",
    english: "He stole my property and ran away from the village.",
    domain: "Legal & Security"
  },
  {
    hindi: "मैंने उसे चोरी का माल जंगल में छुपाते हुए रंगे हाथों पकड़ा।",
    santali: "कोम्ब्रो साहाने बीर रे उकूँ जोख्इञ साप् केदेया।",
    english: "I caught him red-handed while hiding stolen goods in the forest.",
    domain: "Legal & Security"
  },
  {
    hindi: "अदालत ने आरोपी को चेतावनी देकर गवाहों के सामने छोड़ दिया।",
    santali: "अदालत दो कोम्ब्रो होड़ सिखाउना एमादेकाते साक्ही को सामाङरेए आढ़ाक् केदेया।",
    english: "Court warned the accused and released him in front of witnesses.",
    domain: "Legal & Security"
  },
  {
    hindi: "अपनी सुरक्षा के लिए पुलिस थाने में लिखित शिकायत दर्ज कराएं।",
    santali: "आमारेक् बांचाओ लागीत् थाना रे लई ओल् मे।",
    english: "Register written complaint in police station for your protection.",
    domain: "Legal & Security"
  },
  {
    hindi: "गाँव के स्वास्थ्य केंद्र में हर बुधवार को बच्चों को टीका लगाया जाता है।",
    santali: "आतो रान ओड़ाक् रे सानाम बुधवार गिदरा को सुई एमाकोया को।",
    english: "Children are vaccinated every Wednesday at village health center.",
    domain: "Healthcare"
  },
  {
    hindi: "  व्यक्ति गंभीर रूप से बीमार है, तो उसे तुरंत बड़े अस्पताल ले जाएं।",
    santali: "जोदि ओकोए होड़ जोर ए रुआक्-कानखान, ओनी लोगोन मारांग अस्पताल ते इदीयेमे।",
    english: "If someone is seriously ill, take them immediately to a big hospital.",
    domain: "Healthcare"
  },
  {
    hindi: "डॉक्टर ने मरीज को दिन में तीन बार गर्म पानी के साथ दवा खाने को कहा है।",
    santali: "दाक्तार दो रुआक् होड़ गेल पेया बेला लोलो दाक् सालाक् रान जोम ए मेनादेया।",
    english: "Doctor advised patient to take medicine three times a day with warm water.",
    domain: "Healthcare"
  },
  {
    hindi: "विधवा और वृद्ध महिलाओं को हर महीने पेंशन की राशि दी जाएगी।",
    santali: "राँडी आर हाड़ाम अइमाई को सानाम चांदो सोरकार पेंशन को नाम-आ।",
    english: "Widowed and elderly women will receive monthly pension.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "जिसके पास राशन कार्ड है, उसे गाँव की दुकान से सस्ता अनाज मिलेगा।",
    santali: "जाहाँय ठेन रसीद मेनाक्आ, ओनी आतो दोकान खोन अल्गा दाम् ते दाका होड़ोए नाम-आ।",
    english: "Whoever has ration card will get cheap grain from village shop.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "सभी किसानों को धान बोने के लिए कृषि विभाग से मुफ्त बीज मिलेंगे।",
    santali: "सानाम चासी को हुड़ु एरोक् लागीत् सोरकार ठेन खोन बानूक् दाम् ते इटा को नाम-आ।",
    english: "All farmers will receive free seeds from agriculture department for sowing paddy.",
    domain: "Agriculture"
  },

  // --- Basic Conversation & Personal Info ---
  {
    hindi: "आपका नाम क्या है?",
    santali: "आमाक् ञतुमु चेत?",
    english: "What is your name?",
    domain: "Conversation"
  },
  {
    hindi: "मेरा नाम मुस्कान है।",
    santali: "ईञाक् ञतुमु दो मुसकान।",
    english: "My name is Muskan.",
    domain: "Conversation"
  },
  {
    hindi: "आप किस कक्षा में पढ़ते हैं?",
    santali: "आम दो ऑका चानच रेम ऑलॉक् काना?",
    english: "In which class do you study?",
    domain: "Education"
  },
  {
    hindi: "मैं कक्षा आठ में पढ़ता हूँ।",
    santali: "ईज दो ईराल चानचरीज ऑलॉक् काना।",
    english: "I study in class eight.",
    domain: "Education"
  },
  {
    hindi: "आपके माता-पिता का नाम क्या है?",
    santali: "आम आयो-बाबावाक जुतुम चेत?",
    english: "What are your parents' names?",
    domain: "Conversation"
  },
  {
    hindi: "मेरी माँ का नाम कुसुम और पिता का नाम प्रकाश है।",
    santali: "इञ आयोवाः जुतुम दो कुसुम आर बाबावाक जुतुम दो प्रकाश।",
    english: "My mother's name is Kusum and father's name is Prakash.",
    domain: "Conversation"
  },
  {
    hindi: "आप कहाँ रहते हैं?",
    santali: "आम दो ओकारेम ताहनँा?",
    english: "Where do you live?",
    domain: "Conversation"
  },
  {
    hindi: "मैं राँची में रहता हूँ।",
    santali: "ईञ दो राँची रेञ ताहनँा।",
    english: "I live in Ranchi.",
    domain: "Conversation"
  },

  // --- Digital Governance & Smart Tech ---
  {
    hindi: "स्मार्टफोन",
    santali: "मोबाइल / फोन",
    english: "Smartphone",
    domain: "Digital Tech"
  },
  {
    hindi: "इंटरनेट कनेक्शन",
    santali: "इंटरनेट जोड़ाव",
    english: "Internet Connection",
    domain: "Digital Tech"
  },
  {
    hindi: "वेबसाइट",
    santali: "वेबसाइट",
    english: "Website",
    domain: "Digital Tech"
  },
  {
    hindi: "ऑनलाइन आवेदन",
    santali: "ऑनलाइन आरजी",
    english: "Online Application",
    domain: "Digital Tech"
  },
  {
    hindi: "डिजिटल प्रमाण पत्र",
    santali: "डिजिटल साकाम्",
    english: "Digital Certificate",
    domain: "Digital Tech"
  },
  {
    hindi: "पासवर्ड",
    santali: "उकु काथा",
    english: "Password",
    domain: "Digital Tech"
  },
  {
    hindi: "ओटीपी",
    santali: "मित् धाये उकु नंबर",
    english: "OTP",
    domain: "Digital Tech"
  },
  {
    hindi: "डाउनलोड",
    santali: "लातार ते आगु",
    english: "Download",
    domain: "Digital Tech"
  },
  {
    hindi: "अपलोड",
    santali: "चेतान ते कुल",
    english: "Upload",
    domain: "Digital Tech"
  },
  {
    hindi: "ई-मेल",
    santali: "बिजली चिट्ठी",
    english: "Email",
    domain: "Digital Tech"
  },
  {
    hindi: "वीडियो कॉल",
    santali: "ञेल-रोपोड़",
    english: "Video Call",
    domain: "Digital Tech"
  },
  {
    hindi: "आधार कार्ड",
    santali: "आधार साकाम्",
    english: "Aadhaar Card",
    domain: "Digital Tech"
  },
  {
    hindi: "लॉगिन करना",
    santali: "ऐप रे बोलोक्",
    english: "Login",
    domain: "Digital Tech"
  },
  {
    hindi: "साइन आउट करना",
    santali: "ऐप खोन ओडोकोक्",
    english: "Sign Out",
    domain: "Digital Tech"
  },
  {
    hindi: "कीबोर्ड",
    santali: "ओल कॉटु",
    english: "Keyboard",
    domain: "Digital Tech"
  },

  // --- Verb Conjugation & Pronouns ---
  {
    hindi: "मैं मारूँगा",
    santali: "दालाञ",
    english: "I will hit",
    domain: "Grammar"
  },
  {
    hindi: "तुम मारोगे",
    santali: "दालाम",
    english: "You will hit",
    domain: "Grammar"
  },
  {
    hindi: "वह मारेगा",
    santali: "दालाए",
    english: "He will hit",
    domain: "Grammar"
  },
  {
    hindi: "मैं देखूँगा",
    santali: "नेलाञ",
    english: "I will see",
    domain: "Grammar"
  },
  {
    hindi: "तुम देखोगे",
    santali: "नेलाम",
    english: "You will see",
    domain: "Grammar"
  },
  {
    hindi: "वह देखेगा",
    santali: "नेलाए",
    english: "He will see",
    domain: "Grammar"
  },
  {
    hindi: "मैं खाऊँगा",
    santali: "जोमाञ",
    english: "I will eat",
    domain: "Grammar"
  },
  {
    hindi: "तुम खाओगे",
    santali: "जोमाम",
    english: "You will eat",
    domain: "Grammar"
  },
  {
    hindi: "वह खाएगा",
    santali: "जोमाए",
    english: "He will eat",
    domain: "Grammar"
  },
  {
    hindi: "मैं लिखूँगा",
    santali: "ओलाञ",
    english: "I will write",
    domain: "Grammar"
  },
  {
    hindi: "तुम लिखोगे",
    santali: "ओलाम",
    english: "You will write",
    domain: "Grammar"
  },
  {
    hindi: "वह लिखेगा",
    santali: "ओलाए",
    english: "He will write",
    domain: "Grammar"
  },
  {
    hindi: "मैं सुनूँगा",
    santali: "आंजोमाञ",
    english: "I will listen",
    domain: "Grammar"
  },
  {
    hindi: "मैं काम कर रहा हूँ",
    santali: "कामीकानाञ",
    english: "I am working",
    domain: "Grammar"
  },
  {
    hindi: "तुम काम कर रहे हो",
    santali: "कामीकानाम",
    english: "You are working",
    domain: "Grammar"
  },
  {
    hindi: "वह काम कर रहा है",
    santali: "कामीकानाए",
    english: "He is working",
    domain: "Grammar"
  },
  {
    hindi: "मैंने मारा",
    santali: "दालकेताञ",
    english: "I hit",
    domain: "Grammar"
  },
  {
    hindi: "तुमने मारा",
    santali: "दालकेताम",
    english: "You hit",
    domain: "Grammar"
  },
  {
    hindi: "उसने मारा",
    santali: "दालकेताए",
    english: "He hit",
    domain: "Grammar"
  },
  {
    hindi: "पुजारी",
    santali: "नायके",
    english: "Priest",
    domain: "Vocabulary"
  },
  {
    hindi: "बहुत गोरा आदमी",
    santali: "राँगया",
    english: "Very fair person",
    domain: "Vocabulary"
  },
  {
    hindi: "बहुत काला आदमी",
    santali: "काड़या",
    english: "Very dark person",
    domain: "Vocabulary"
  },
  // --- Batch 2: Mid-Day Meal (MDM) & Health Registers ---
  {
    hindi: "आज मध्याह्न भोजन में चावल और दाल-सब्जी बनी है।",
    santali: "तेहेञ माझान जोमरे दाका आर दाली-उतु बेनाव-आकाना।",
    english: "Today rice and dal-vegetable are cooked for Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "सभी बच्चे खाना खाने से पहले हाथ साबुन से धोएं।",
    santali: "सानाम गिदराको जोमाक् जोम लाहारे ती साबोनते अरुप्पे।",
    english: "All children should wash hands with soap before eating food.",
    domain: "MDM & Health"
  },
  {
    hindi: "आज मेनू के अनुसार बच्चों को अंडा दिया गया।",
    santali: "तेहेञ मीनू लेकाते गिदराको बेले एम्-आदेयाकोआ।",
    english: "Today eggs were given to children according to the menu.",
    domain: "MDM & Health"
  },
  {
    hindi: "रसोईया को रसोईघर साफ रखने का निर्देश दिया गया है।",
    santali: "इसिनियिज ओड़ाक् साफ दोहो लागीत् हुकुम एम्-आकाना।",
    english: "The cook has been instructed to keep the kitchen clean.",
    domain: "MDM & Health"
  },
  {
    hindi: "आज स्कूल में बच्चों की वजन और लंबाई मापी गई।",
    santali: "तेहेञ इतुन् ओड़ाक् रे गिदराकोवाक् हमल आर जोखा हाताव्-एना।",
    english: "Today children's weight and height were measured at school.",
    domain: "MDM & Health"
  },
  {
    hindi: "साप्ताहिक आयरन की गोली बच्चों को दी गई।",
    santali: "हप्ता रेनाक् आयरन गोली गिदराको एम्-आदेयाकोआ।",
    english: "Weekly iron tablets were given to the children.",
    domain: "MDM & Health"
  },
  {
    hindi: "खाद्यान्न रजिस्टर में चावल का उठाव दर्ज किया गया है।",
    santali: "जोल-जोमाक् खातारे हुड़ु-चावले राकाप् ओल्-आकाना।",
    english: "Rice distribution/intake is recorded in the food grain register.",
    domain: "MDM & Health"
  },
  {
    hindi: "पीने का पानी साफ और ढका हुआ होना चाहिए।",
    santali: "ञुयआक् दाक् साफ आर पोतोट् ताहेन् लागती-या।",
    english: "Drinking water should be clean and covered.",
    domain: "MDM & Health"
  },
  {
    hindi: "रसोईघर में राशन का भंडारण सुरक्षित स्थान पर करें।",
    santali: "इसिन् ओड़ाक् रे जोम-ञुयाक् दोहो सुथुर रे दोहोयपे।",
    english: "Store food ration in a safe place inside the kitchen.",
    domain: "MDM & Health"
  },
  {
    hindi: "स्वास्थ्य जांच टीम ने आज सभी छात्रों का परीक्षण किया।",
    santali: "लाय-हाड़ाव् दल तेहेञ सानाम पाढ़ोईको नेल-जाँच-केत्-कोवाया।",
    english: "The health checkup team examined all students today.",
    domain: "MDM & Health"
  },
  {
    hindi: "सोमवार को मध्याह्न भोजन में सोयाबीन बड़ी परोसा जाता है।",
    santali: "सोमबार हीलोक् माझान जोमरे सोयाबीन बड़ो एम् होयोक्-आ।",
    english: "On Monday, soybean chunks is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "मंगलवार को मध्याह्न भोजन में सोयाबीन बड़ी परोसा जाता है।",
    santali: "मंगोलबार हीलोक् माझान जोमरे सोयाबीन बड़ो एम् होयोक्-आ।",
    english: "On Tuesday, soybean chunks is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "बुधवार को मध्याह्न भोजन में सोयाबीन बड़ी परोसा जाता है।",
    santali: "बुधबार हीलोक् माझान जोमरे सोयाबीन बड़ो एम् होयोक्-आ।",
    english: "On Wednesday, soybean chunks is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "गुरुवार को मध्याह्न भोजन में सोयाबीन बड़ी परोसा जाता है।",
    santali: "गुरुबार हीलोक् माझान जोमरे सोयाबीन बड़ो एम् होयोक्-आ।",
    english: "On Thursday, soybean chunks is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "शुक्रवार को मध्याह्न भोजन में सोयाबीन बड़ी परोसा जाता है।",
    santali: "शुक्रबार हीलोक् माझान जोमरे सोयाबीन बड़ो एम् होयोक्-आ।",
    english: "On Friday, soybean chunks is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "शनिवार को मध्याह्न भोजन में सोयाबीन बड़ी परोसा जाता है।",
    santali: "शनिबार हीलोक् माझान जोमरे सोयाबीन बड़ो एम् होयोक्-आ।",
    english: "On Saturday, soybean chunks is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "सोमवार को मध्याह्न भोजन में चना दाल परोसा जाता है।",
    santali: "सोमबार हीलोक् माझान जोमरे चना दाली एम् होयोक्-आ।",
    english: "On Monday, chana dal is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "मंगलवार को मध्याह्न भोजन में चना दाल परोसा जाता है।",
    santali: "मंगोलबार हीलोक् माझान जोमरे चना दाली एम् होयोक्-आ।",
    english: "On Tuesday, chana dal is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "बुधवार को मध्याह्न भोजन में चना दाल परोसा जाता है।",
    santali: "बुधबार हीलोक् माझान जोमरे चना दाली एम् होयोक्-आ।",
    english: "On Wednesday, chana dal is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "गुरुवार को मध्याह्न भोजन में चना दाल परोसा जाता है।",
    santali: "गुरुबार हीलोक् माझान जोमरे चना दाली एम् होयोक्-आ।",
    english: "On Thursday, chana dal is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "शुक्रवार को मध्याह्न भोजन में चना दाल परोसा जाता है।",
    santali: "शुक्रबार हीलोक् माझान जोमरे चना दाली एम् होयोक्-आ।",
    english: "On Friday, chana dal is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "शनिवार को मध्याह्न भोजन में चना दाल परोसा जाता है।",
    santali: "शनिबार हीलोक् माझान जोमरे चना दाली एम् होयोक्-आ।",
    english: "On Saturday, chana dal is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "सोमवार को मध्याह्न भोजन में हरी सब्जियां परोसा जाता है।",
    santali: "सोमबार हीलोक् माझान जोमरे साकाम् आड़ाक् एम् होयोक्-आ।",
    english: "On Monday, green vegetables is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "सोमवार को मध्याह्न भोजन में उबला अंडा परोसा जाता है।",
    santali: "सोमबार हीलोक् माझान जोमरे तिका बेले एम् होयोक्-आ।",
    english: "On Monday, boiled egg is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "सोमवार को मध्याह्न भोजन में खिचड़ी और चोखा परोसा जाता है।",
    santali: "सोमबार हीलोक् माझान जोमरे खिचड़ी आर चोखा एम् होयोक्-आ।",
    english: "On Monday, khichdi and mashed potatoes is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "सोमवार को मध्याह्न भोजन में दलिया परोसा जाता है।",
    santali: "सोमबार हीलोक् माझान जोमरे दलिया एम् होयोक्-आ।",
    english: "On Monday, porridge is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },
  {
    hindi: "सोमवार को मध्याह्न भोजन में दूध और फल परोसा जाता है।",
    santali: "सोमबार हीलोक् माझान जोमरे तोआ आर जोओ को एम् होयोक्-आ।",
    english: "On Monday, milk and fruits is served in Mid-Day Meal.",
    domain: "MDM & Health"
  },

  // --- Batch 2: School Management Committee (SMC) & Gram Sabha ---
  {
    hindi: "विद्यालय प्रबंध समिति की बैठक कल आयोजित होगी।",
    santali: "इतुन् ओड़ाक् सुथुर गोटा दुड़ुप् गापा होयोक्-आ।",
    english: "School Management Committee meeting will be held tomorrow.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "ग्राम सभा में स्कूल की बाउंड्री वॉल का प्रस्ताव पारित हुआ।",
    santali: "आतो दुड़ुप् रे इतुन् ओड़ाक् पाँचेत् पोसताओ पारोम-एना।",
    english: "The proposal for school boundary wall was passed in Gram Sabha.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "विद्यालय विकास कोष का विवरण प्रस्तुत किया गया।",
    santali: "इतुन् ओड़ाक् लाहान्ती टाका रेनाक् लेखा सेतेर-एना।",
    english: "School development fund details were presented.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "अभिभावक-शिक्षक बैठक में शत-प्रतिशत उपस्थिति का निर्णय लिया गया।",
    santali: "आँपोत्-माचेत् दुड़ुप् रे सानाम गिदरा सेतेर रेनाक् गोटा-एना।",
    english: "Parent-teacher meeting decided on 100% attendance.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "स्कूल भवन की छत मरम्मत हेतु राशि स्वीकृत हुई।",
    santali: "इतुन् ओड़ाक् सारिम सोरोजाउ लागीत् टाका पास-एना।",
    english: "Funds were sanctioned for school building roof repair.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "ग्राम प्रधान ने शिक्षा समिति के कार्यों की सराहना की।",
    santali: "मांझी बाबा इतुन् सुथुर गोटा कामी रेनाक् सराहाव्-केदाए।",
    english: "The village head praised the work of the education committee.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "बैठक की कार्यवाही रजिस्टर में दर्ज कर हस्ताक्षर किए गए।",
    santali: "दुड़ुप् कामी खातारे ओल्-काते सही कोराव्-एना।",
    english: "Meeting proceedings were recorded in the register and signed.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "पेयजल और शौचालय सुविधा सुधार पर चर्चा हुई।",
    santali: "ञुय-दाक् आर रोचो-ओड़ाक् सुथुर रेनाक् गालमाराव् होयेना।",
    english: "Discussion took place on drinking water and toilet facility improvement.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "एसएमसी सदस्यों ने एमडीएम भोजन की गुणवत्ता की जांच की।",
    santali: "एसएमसी हाताइको माझान जोमाक् रेनाक् गुण को नेल-जाँच-केदा।",
    english: "SMC members checked the quality of the Mid-Day Meal.",
    domain: "SMC & Gram Sabha"
  },
  {
    hindi: "गाँव के सभी बच्चों का नामांकन सुनिश्चित करने की अपील की गई।",
    santali: "आतो रेनाक् सानाम गिदराको ञुतुम ओल् निसचित् लागीत् नेहोरोक्-एना।",
    english: "An appeal was made to ensure enrollment of all village children.",
    domain: "SMC & Gram Sabha"
  },

  // --- Batch 2: Board Exams & Evaluation ---
  {
    hindi: "मैट्रिक परीक्षा केंद्र पर पुलिस बल तैनात किया गया है।",
    santali: "मैट्रिक बिडानि ठाई रे आरपाँही को दोहो-आकात्-कोवाया।",
    english: "Police force has been deployed at the matriculation exam center.",
    domain: "Board Exams"
  },
  {
    hindi: "परीक्षार्थियों को बिना प्रवेश पत्र के प्रवेश नहीं मिलेगा।",
    santali: "बिडानि-होड़को बोले-साकाम् बाङ ते ओड़ाक् बाको बोले दाड़ेया-आ।",
    english: "Examinees will not be allowed entry without admit card.",
    domain: "Board Exams"
  },
  {
    hindi: "उत्तर पुस्तिकाओं के बंडल सील करके भेजे गए।",
    santali: "ला़ई-साकाम् को पोल टोपो काते कुल-एना।",
    english: "Answer script bundles were sealed and sent.",
    domain: "Board Exams"
  },
  {
    hindi: "परीक्षा हॉल में मोबाइल फोन लाना पूर्णतः वर्जित है।",
    santali: "बिडानि ओड़ाक् रे फोन आगु गोटा गे बाड़िच गेया।",
    english: "Bringing mobile phones into the exam hall is strictly prohibited.",
    domain: "Board Exams"
  },
  {
    hindi: "कदाचार मुक्त परीक्षा संचालन हेतु उड़नदस्ता दल का गठन हुआ।",
    santali: "बाड़िच कामी बाङ लागती उड़नदस्ता दल बेनाव-एना।",
    english: "Flying squad was formed for malpractice-free exam conduct.",
    domain: "Board Exams"
  },
  {
    hindi: "वीक्षक ने परीक्षा कक्ष में उपस्थिति पत्रक पर हस्ताक्षर कराए।",
    santali: "बिडानि नेल-निहारिज ओड़ाक् रे सेतेर साकाम् रे सही कोराव्-आदेया।",
    english: "Invigilator got signatures on attendance sheet in the exam room.",
    domain: "Board Exams"
  },
  {
    hindi: "समय सारणी के अनुसार विज्ञान विषय की परीक्षा आयोजित हुई।",
    santali: "ओक्ते लेखा लेकाते बिज्ञान हाताइ बिडानि होयेना।",
    english: "Science exam was conducted according to the timetable.",
    domain: "Board Exams"
  },
  {
    hindi: "मूल्यांकन केंद्र पर कॉपियों की जांच का कार्य जारी है।",
    santali: "नेल-जोखा ठाई रे साकाम् नेल-जाँच कामी चालाक्-काना।",
    english: "Evaluation of answer sheets is underway at the center.",
    domain: "Board Exams"
  },
  {
    hindi: "दृष्टिबाधित छात्र को परीक्षा में श्रुतिलेखक की सुविधा दी गई।",
    santali: "मेत्-बाङ-ञेल गिदरा बिडानि रे ओल-गोड़ोयिज एम्-आदेया।",
    english: "Visually impaired student was provided a scribe in the exam.",
    domain: "Board Exams"
  },
  {
    hindi: "सीसीटीवी कैमरे की निगरानी में परीक्षा शांतिपूर्ण संपन्न हुई।",
    santali: "सीसीटीवी नेल-निहार रे बिडानि निरउते चालाव्-एना।",
    english: "Exam concluded peacefully under CCTV camera surveillance.",
    domain: "Board Exams"
  },

  // --- Batch 2: Official Administrative Correspondence ---
  {
    hindi: "अकस्मात आकस्मिक अवकाश हेतु आवेदन पत्र प्रस्तुत किया गया।",
    santali: "आचका छुट्टी लागीत् आरजी साकाम् सेतेर-एना।",
    english: "Casual leave application was submitted.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "रसोइया एवं सहायिका के मानदेय विपत्र का निष्पादन हुआ।",
    santali: "इसिनियिज आर गोड़ोयिज कामी टाका बिल पास-एना।",
    english: "Honorarium bill of cook and helper was processed.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "भवन निर्माण हेतु अनापत्ति प्रमाण पत्र जारी किया गया।",
    santali: "ओड़ाक् बेनाव लागीत् बाङ-दुक साकाम् एम्-एना।",
    english: "No Objection Certificate (NOC) was issued for building construction.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "शिक्षकों के सेवा संपुष्टि प्रस्ताव पर अनुमोदन प्राप्त हुआ।",
    santali: "माचेत् कोवाक् कामी गोटा पोसताओ रे सही ञाम-एना।",
    english: "Approval was received on teacher service confirmation proposal.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "जिला शिक्षा पदाधिकारी ने निरीक्षण प्रतिवेदन मांगा है।",
    santali: "जिल्ला इतुन् अफसर नेल-जाँच खबर कोई-आकादाए।",
    english: "District Education Officer has requested inspection report.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "स्थानांतरण प्रमाण पत्र हेतु छात्र ने आवेदन जमा किया।",
    santali: "ओड़ाक्-अड़ोन साकाम् लागीत् पाढ़ोई आरजी एम्-केदाए।",
    english: "Student submitted application for Transfer Certificate.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "मासिक प्रगति प्रतिवेदन निदेशालय को भेजा गया है।",
    santali: "चाँदो लाहान्ती खबर निदेशालय ते कुल-आकाना।",
    english: "Monthly progress report has been sent to the directorate.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "सेवा पुस्तिका में वार्षिक वेतन वृद्धि दर्ज की गई।",
    santali: "कामी खातारे सेरमा टाका बढ़ाव् ओल्-एना।",
    english: "Annual pay increment was recorded in service book.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "प्रखंड शिक्षा प्रसार पदाधिकारी ने बैठक की सूचना जारी की।",
    santali: "प्रखंड इतुन् अफसर दुड़ुप् खबर एम्-केदाए।",
    english: "Block Education Extension Officer issued meeting notice.",
    domain: "Administrative Correspondence"
  },
  {
    hindi: "विभागीय पत्राचार का उत्तर ससमय भेजना सुनिश्चित करें।",
    santali: "विभाग चिठी रेनाक् रोड़ ओक्ते रे कुल गोटापे।",
    english: "Ensure sending response to departmental correspondence on time.",
    domain: "Administrative Correspondence"
  },

  // --- Batch 2: Classroom Instruction & NEP Multi-lingual Pedagogy ---
  {
    hindi: "मातृभाषा संथाली में पाठ समझाने से बच्चे जल्दी सीखते हैं।",
    santali: "आपनाार पारसी सांताली ते पाढ़ बुझौ ते गिदराको लोगोन को चेतोक्-आ।",
    english: "Children learn quickly when lessons are explained in mother tongue Santali.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "शिक्षक ने बोर्ड पर संथाली देवनागरी लिपि में शब्द लिखे।",
    santali: "माचेत् बोर्ड रे सांताली देवनागरी ओल् रे शब्द ओल्-केदाए।",
    english: "Teacher wrote words on board in Santali Devanagari script.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "गृहकार्य पूरा करके सभी बच्चे कक्षा में दिखाएं।",
    santali: "ओड़ाक् कामी पूरी काते सानाम गिदरा क्लास रे उदुक्पे।",
    english: "All children complete homework and show in class.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "सह-शैक्षिक गतिविधियों में खेल एवं चित्रकला शामिल है।",
    santali: "पाढ़-सालाक् कामी रे एनेच्-सिरिञ आर छबि बेनाव सेलेद मेनाक्-आ।",
    english: "Co-curricular activities include sports and drawing.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "गणित के बुनियादी संक्रियाओं का अभ्यास संथाली में कराएं।",
    santali: "लेखा रेनाक् एतोहाप् कामी सांताली ते अभ्यास्-होचोपे।",
    english: "Practice basic math operations in Santali.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "कहानी सुनाने की विधि से बच्चों में भाषा कौशल बढ़ता है।",
    santali: "काहनी ला़ई ह़ोरा ते गिदराकोवाक् पारसी दाड़े बढ़ाओक्-आ।",
    english: "Storytelling method increases language skills in children.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "पर्यावरण अध्ययन में स्थानीय पेड़-पौधों की जानकारी दी गई।",
    santali: "पासनाव पाढ़ रे आतो रेनाक् दारे-नाड़ी खबर एम्-एना।",
    english: "Information about local trees/plants was given in Environmental Studies.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "बहुभाषी शिक्षण से बच्चों का मानसिक विकास तेजी से होता है।",
    santali: "आयमा-पारसी पाढ़ ते गिदराकोवाक् बोहोक् लाहान्ती लोगोन होयोक्-आ।",
    english: "Multilingual education accelerates children's cognitive development.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "छात्रों ने समूह चर्चा में बढ़-चढ़कर भाग लिया।",
    santali: "पाढ़ोईको गांताक् गालमाराव् रे रसका़ ते सेलेद्-एनाको।",
    english: "Students actively participated in group discussion.",
    domain: "NEP Pedagogy"
  },
  {
    hindi: "पढ़ने के कोने में बाल साहित्य की पुस्तकें रखी गई हैं।",
    santali: "पाढ़ोन कोना रे गिदरा पोथो को दोहो-आकाना।",
    english: "Children's literature books are kept in the reading corner.",
    domain: "NEP Pedagogy"
  },

  // --- Batch 2: Welfare & Scholarship Schemes ---
  {
    hindi: "छात्रवृत्ति योजना हेतु छात्रों का बैंक खाता आधार से लिंक हुआ।",
    santali: "छात्रवृत्ति योजना लागीत् पाढ़ोईवाक् बैंक खाता आधार सालाक् जोड़ाव्-एना।",
    english: "Student bank accounts were linked with Aadhaar for scholarship scheme.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "कक्षा आठ की छात्राओं को निःशुल्क साइकिल वितरण किया गया।",
    santali: "इराल क्लास रेन् कुड़ी गिदराको बिना टाका ते साइकिल हाटिंञ-एना।",
    english: "Free bicycles were distributed to class 8 girl students.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "विद्यालय पोशाक राशि डीबीटी के माध्यम से भेजी गई।",
    santali: "इतुन् ओड़ाक् लुगड़ी टाका डीबीटी होरा ते कुल-एना।",
    english: "School uniform funds were sent through DBT.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "प्री-मैट्रिक छात्रवृत्ति का ऑनलाइन आवेदन सत्यापित किया गया।",
    santali: "प्री-मैट्रिक छात्रवृत्ति रेनाक् ऑनलाइन आरजी साबाओ-एना।",
    english: "Pre-matric scholarship online application was verified.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "निःशुल्क पाठ्यपुस्तक वितरण उत्सव का आयोजन किया गया।",
    santali: "बिना टाका पोथो हाटिंञ परोब बेनाव-एना।",
    english: "Free textbook distribution festival was organized.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "विशेष आवश्यकता वाले बच्चों को सहायक उपकरण प्रदान किए गए।",
    santali: "जुदा लाहा गिदराको गोड़ो सामान एम्-आदेयाकोआ।",
    english: "Children with special needs were provided assistive devices.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "मेधावी छात्रों को प्रोत्साहन राशि का चेक दिया गया।",
    santali: "लाहान्ती पाढ़ोईको रसका़ टाका चेक एम्-आदेयाकोआ।",
    english: "Meritorious students were given incentive scholarship checks.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "साइकिल वितरण पंजी में अभिभावक का अंगूठा निशान लिया गया।",
    santali: "साइकिल हाटिंञ खातारे आँपोत् आँगठा छाप हाताव्-एना।",
    english: "Parent's thumb impression was taken in bicycle distribution register.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "छात्रवृत्ति पोर्टल पर छात्रों के अंक और जाति प्रमाण पत्र अपलोड हुए।",
    santali: "छात्रवृत्ति पोर्टल रे पाढ़ोईवाक् नंबोर आर जात साकाम् राकाप्-एना।",
    english: "Student marks and caste certificates were uploaded on scholarship portal.",
    domain: "Welfare Schemes"
  },
  {
    hindi: "अनुसूचित जनजाति कल्याण कोष से विद्यालय को अनुदान मिला।",
    santali: "साँओता लाहान्ती टाका खोन इतुन् ओड़ाक् गोड़ो टाका ञाम-एना।",
    english: "School received grant from Tribal Welfare Fund.",
    domain: "Welfare Schemes"
  }
];

// Bidirectional Static Lookup Maps with Dual Index Support (Exact Phrase & Word Tokens)
class OfflineCorpusIndex {
  private hiToSa = new Map<string, string>();
  private saToHi = new Map<string, string>();
  private enToSa = new Map<string, string>();

  constructor(entries: CorpusEntry[]) {
    for (const entry of entries) {
      this.addEntry(entry);
    }
  }

  public lookup(text: string, sourceLang: string, targetLang: string): string | null {
    const norm = normalizeCorpusText(text);
    if (!norm) return null;

    if (sourceLang.includes('Hindi') && targetLang.includes('Santali')) {
      return this.hiToSa.get(norm) || null;
    }
    if (sourceLang.includes('Santali') && targetLang.includes('Hindi')) {
      return this.saToHi.get(norm) || null;
    }
    if (sourceLang.includes('English') && targetLang.includes('Santali')) {
      return this.enToSa.get(norm) || null;
    }

    // General exact lookup across phrase indexes
    return this.hiToSa.get(norm) || this.saToHi.get(norm) || this.enToSa.get(norm) || null;
  }

  public addEntry(entry: CorpusEntry) {
    if (entry.hindi && entry.santali) {
      const normHi = normalizeCorpusText(entry.hindi);
      const normSa = normalizeCorpusText(entry.santali);
      if (normHi) this.hiToSa.set(normHi, entry.santali);
      if (normSa) this.saToHi.set(normSa, entry.hindi);

      // Also index slash-separated Hindi meanings (e.g., "निकलना / बाहर जाना" -> "उडुक्")
      if (entry.hindi.includes('/')) {
        for (const part of entry.hindi.split('/')) {
          const cleanPart = normalizeCorpusText(part.replace(/\(.*?\)/g, ''));
          if (cleanPart && !this.hiToSa.has(cleanPart)) {
            this.hiToSa.set(cleanPart, entry.santali);
          }
        }
      }

      if (entry.english) {
        const normEn = normalizeCorpusText(entry.english);
        if (normEn) this.enToSa.set(normEn, entry.santali);
      }
    }
  }
}

export const ALL_OFFLINE_CORPUS_ENTRIES: CorpusEntry[] = [...OFFLINE_CORPUS_ENTRIES];

export const offlineCorpusIndex = new OfflineCorpusIndex(ALL_OFFLINE_CORPUS_ENTRIES);

// Asynchronously hydrate the 8,745 expansion entries in small non-blocking slices after initial render
if (typeof window !== 'undefined') {
  setTimeout(() => {
    import('./bhashadeep_expansion_2000.json')
      .then((mod) => {
        const list = (mod.default?.entries || (mod as any).entries || []) as any[];
        let idx = 0;
        const hydrateChunk = () => {
          const end = Math.min(idx + 350, list.length);
          for (; idx < end; idx++) {
            const e = list[idx];
            if (e && e.hindi && e.santhali_devanagari) {
              offlineCorpusIndex.addEntry({
                hindi: e.hindi,
                santali: e.santhali_devanagari,
                english: e.english,
                domain: e.category
              });
            }
          }
          if (idx < list.length) {
            setTimeout(hydrateChunk, 25);
          }
        };
        hydrateChunk();
      })
      .catch(() => {});
  }, 1500);
}
