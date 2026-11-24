export interface KeyTerm {
  english: string;
  hindi: string;
  santaliDeva: string;
  romanized: string;
}

export interface TextbookSection {
  id: string;
  headingHindi: string;
  headingSantaliDeva: string;
  contentHindi: string;
  contentSantaliDeva: string;
  villageAnalogy?: string;
}

export interface PracticeQuestion {
  id: string;
  questionSantali: string;
  questionHindi: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface TextbookChapter {
  id: string;
  classNumber: number; // 1 to 12
  subject: string;
  chapterNumber: number;
  titleHindi: string;
  titleSantaliDeva: string;
  titleEnglish: string;
  summaryHindi: string;
  summarySantaliDeva: string;
  ncertBookCode?: string;
  ncertUrl?: string;
  cbseSyllabusUrl?: string;
  officialSource?: string;
  sections: TextbookSection[];
  keyTerms: KeyTerm[];
  practiceQuestions: PracticeQuestion[];
}

export interface CBSEClassInfo {
  number: number;
  label: string;
  stage: 'Primary (प्राथमिक)' | 'Middle (उच्च प्राथमिक)' | 'Secondary (माध्यमिक)' | 'Senior Secondary (उच्चतर माध्यमिक)';
  description: string;
  ncertClassParam: string;
  cbseCurriculumUrl: string;
}

export interface NCERTQuickResource {
  classNumber: number;
  subject: string;
  bookTitleHindi: string;
  bookTitleEnglish: string;
  ncertCode: string;
  ncertUrl: string;
  cbseSyllabusUrl: string;
  chapterCount: number;
  description: string;
}

export const CBSE_CLASSES: CBSEClassInfo[] = [
  { 
    number: 1, 
    label: 'Class 1 (कक्षा 1)', 
    stage: 'Primary (प्राथमिक)', 
    description: 'बुनियादी भाषा, अंकज्ञान, पर्यावरण एवं नैतिक शिक्षा',
    ncertClassParam: 'class_1',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 2, 
    label: 'Class 2 (कक्षा 2)', 
    stage: 'Primary (प्राथमिक)', 
    description: 'मौलिक गणित, शब्दकोश एवं हमारे आसपास की दुनिया',
    ncertClassParam: 'class_2',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 3, 
    label: 'Class 3 (कक्षा 3)', 
    stage: 'Primary (प्राथमिक)', 
    description: 'पर्यावरण अध्ययन (EVS), प्राकृतिक अवलोकन एवं गणित',
    ncertClassParam: 'class_3',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 4, 
    label: 'Class 4 (कक्षा 4)', 
    stage: 'Primary (प्राथमिक)', 
    description: 'पर्यावरण, जल संरक्षण, पौधे एवं बुनियादी विज्ञान',
    ncertClassParam: 'class_4',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 5, 
    label: 'Class 5 (कक्षा 5)', 
    stage: 'Primary (प्राथमिक)', 
    description: 'सजीव जगत, स्वास्थ्य, मापन एवं सामाजिक परिवेश',
    ncertClassParam: 'class_5',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 6, 
    label: 'Class 6 (कक्षा 6)', 
    stage: 'Middle (उच्च प्राथमिक)', 
    description: 'NCERT विज्ञान प्रवेश, भोजन के स्रोत, हमारा अतीत, भूगोल एवं संख्याएं',
    ncertClassParam: 'class_6',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 7, 
    label: 'Class 7 (कक्षा 7)', 
    stage: 'Middle (उच्च प्राथमिक)', 
    description: 'NCERT पादपों में पोषण, ऊष्मा, अम्ल-क्षार, पर्यावरण एवं नागरिक जीवन',
    ncertClassParam: 'class_7',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 8, 
    label: 'Class 8 (कक्षा 8)', 
    stage: 'Middle (उच्च प्राथमिक)', 
    description: 'NCERT कोशिका संरचना, कृषि प्रबंधन, भारतीय संविधान एवं संसाधन',
    ncertClassParam: 'class_8',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 9, 
    label: 'Class 9 (कक्षा 9)', 
    stage: 'Secondary (माध्यमिक)', 
    description: 'NCERT पदार्थ की प्रकृति, बल एवं गति, जीवन की मौलिक इकाई, अर्थशास्त्र',
    ncertClassParam: 'class_9',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 10, 
    label: 'Class 10 (कक्षा 10)', 
    stage: 'Secondary (माध्यमिक)', 
    description: 'NCERT बोर्ड पाठ्यक्रम: रासायनिक अभिक्रियाएँ, जैव प्रक्रम, प्रकाश, लोकतंत्र व विकास',
    ncertClassParam: 'class_10',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 11, 
    label: 'Class 11 (कक्षा 11)', 
    stage: 'Senior Secondary (उच्चतर माध्यमिक)', 
    description: 'NCERT भौतिकी, रसायन विज्ञान, जीव विज्ञान, उच्च गणित एवं अर्थशास्त्र',
    ncertClassParam: 'class_11',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
  { 
    number: 12, 
    label: 'Class 12 (कक्षा 12)', 
    stage: 'Senior Secondary (उच्चतर माध्यमिक)', 
    description: 'NCERT बोर्ड पाठ्यक्रम: पारिस्थितिकी, आनुवंशिकी, वैद्युतरसायन, समकालीन विश्व व समाज',
    ncertClassParam: 'class_12',
    cbseCurriculumUrl: 'https://cbseacademic.nic.in/curriculum_2027.html'
  },
];

export const NCERT_OFFICIAL_LINKS = {
  textbooksPortal: 'https://ncert.nic.in/textbook.php',
  cbseCurriculum2027: 'https://cbseacademic.nic.in/curriculum_2027.html',
  cbseCurriculum: 'https://cbseacademic.nic.in/curriculum_2027.html',
  epathshala: 'https://epathshala.nic.in/',
  diksha: 'https://diksha.gov.in/',
  cbseAcademicHome: 'https://cbseacademic.nic.in/',
  cbseSamplePapers: 'https://cbseacademic.nic.in/sqp_classx_2024-25.html',
  cbseQuestionBank: 'https://cbseacademic.nic.in/qbclass10.html',
  ncertSyllabusPdf: 'https://ncert.nic.in/syllabus.php'
};

export const getAuthenticSearchUrls = (query: string) => {
  const cleanQuery = encodeURIComponent(query.trim());
  return {
    ncertPortal: 'https://ncert.nic.in/textbook.php',
    cbseCurriculum2027: 'https://cbseacademic.nic.in/curriculum_2027.html',
    googleNcertSearch: `https://www.google.com/search?q=site:ncert.nic.in/textbook.php+${cleanQuery}`,
    googleCbse2027Search: `https://www.google.com/search?q=site:cbseacademic.nic.in/curriculum_2027.html+${cleanQuery}`,
    googleAllAcademicSearch: `https://www.google.com/search?q=site:ncert.nic.in+OR+site:cbseacademic.nic.in+${cleanQuery}`
  };
};

export const NCERT_QUICK_RESOURCES: NCERTQuickResource[] = [
  // Class 6
  {
    classNumber: 6,
    subject: 'Science (विज्ञान)',
    bookTitleHindi: 'विज्ञान (कक्षा 6)',
    bookTitleEnglish: 'Science - Curiosity & Wonder',
    ncertCode: 'fesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?fesc1=0-16',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 16,
    description: 'भोजन के स्रोत, पदार्थों का पृथक्करण, तंतु से वस्त्र तक, सजीव एवं परिवेश'
  },
  {
    classNumber: 6,
    subject: 'Social Science (सामाजिक विज्ञान)',
    bookTitleHindi: 'हमारा अतीत - भाग १ (इतिहास)',
    bookTitleEnglish: 'Our Pasts - I',
    ncertCode: 'fess1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?fess1=0-11',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 11,
    description: 'आरंभिक मानव, आखेट-खाद्य संग्रह से भोजन उत्पादन, प्राचीन नगर व राज्य'
  },
  {
    classNumber: 6,
    subject: 'Mathematics (गणित)',
    bookTitleHindi: 'गणित (कक्षा 6)',
    bookTitleEnglish: 'Mathematics',
    ncertCode: 'femh1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?femh1=0-14',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 14,
    description: 'अपनी संख्याओं की जानकारी, पूर्ण संख्याएं, पूर्णांक, भिन्न एवं बीजगणित'
  },

  // Class 7
  {
    classNumber: 7,
    subject: 'Science (विज्ञान)',
    bookTitleHindi: 'विज्ञान (कक्षा 7)',
    bookTitleEnglish: 'Science',
    ncertCode: 'gesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?gesc1=0-18',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 18,
    description: 'पादपों में पोषण, प्राणियों में पोषण, ऊष्मा, अम्ल-क्षारक और लवण, मौसम एवं जलवायु'
  },
  {
    classNumber: 7,
    subject: 'Social Science (सामाजिक विज्ञान)',
    bookTitleHindi: 'हमारा पर्यावरण (भूगोल)',
    bookTitleEnglish: 'Our Environment',
    ncertCode: 'gess1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?gess1=0-9',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 9,
    description: 'पर्यावरण के घटक, हमारी पृथ्वी के अंदर, वायु, जल, प्राकृतिक वनस्पति व वन्य जीवन'
  },

  // Class 8
  {
    classNumber: 8,
    subject: 'Science (विज्ञान)',
    bookTitleHindi: 'विज्ञान (कक्षा 8)',
    bookTitleEnglish: 'Science',
    ncertCode: 'hesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?hesc1=0-18',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 18,
    description: 'फसल उत्पादन एवं प्रबंध, सूक्ष्मजीव: मित्र एवं शत्रु, कोशिका, बल तथा दाब'
  },
  {
    classNumber: 8,
    subject: 'Social Science (सामाजिक विज्ञान)',
    bookTitleHindi: 'सामाजिक एवं राजनीतिक जीवन - III (नागरिक शास्त्र)',
    bookTitleEnglish: 'Social and Political Life - III',
    ncertCode: 'hess3',
    ncertUrl: 'https://ncert.nic.in/textbook.php?hess3=0-10',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 10,
    description: 'भारतीय संविधान, धर्मनिरपेक्षता की समझ, संसद, न्यायपालिका एवं हाशिए की समझ'
  },

  // Class 9
  {
    classNumber: 9,
    subject: 'Science (विज्ञान)',
    bookTitleHindi: 'विज्ञान (कक्षा 9)',
    bookTitleEnglish: 'Science',
    ncertCode: 'iesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?iesc1=0-15',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 15,
    description: 'हमारे आस-पास के पदार्थ, जीवन की मौलिक इकाई (कोशिका), ऊतक, गति, बल एवं गति के नियम'
  },
  {
    classNumber: 9,
    subject: 'Social Science (सामाजिक विज्ञान)',
    bookTitleHindi: 'समकालीन भारत - I (भूगोल)',
    bookTitleEnglish: 'Contemporary India - I',
    ncertCode: 'iess1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?iess1=0-6',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 6,
    description: 'भारत - आकार और स्थिति, भारत का भौतिक स्वरूप, अपवाह, जलवायु, प्राकृतिक वनस्पति'
  },

  // Class 10
  {
    classNumber: 10,
    subject: 'Science (विज्ञान)',
    bookTitleHindi: 'विज्ञान (कक्षा 10)',
    bookTitleEnglish: 'Science',
    ncertCode: 'jesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?jesc1=0-16',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 16,
    description: 'रासायनिक अभिक्रियाएँ एवं समीकरण, अम्ल-क्षारक, धातु-अधातु, जैव प्रक्रम, प्रकाश, विद्युत'
  },
  {
    classNumber: 10,
    subject: 'Social Science (सामाजिक विज्ञान)',
    bookTitleHindi: 'लोकतांत्रिक राजनीति - II (नागरिक शास्त्र)',
    bookTitleEnglish: 'Democratic Politics - II',
    ncertCode: 'jess3',
    ncertUrl: 'https://ncert.nic.in/textbook.php?jess3=0-8',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 8,
    description: 'सत्ता की साझेदारी, संघवाद, लोकतंत्र और विविधता, राजनीतिक दल, लोकतंत्र के परिणाम'
  },
  {
    classNumber: 10,
    subject: 'Mathematics (गणित)',
    bookTitleHindi: 'गणित (कक्षा 10)',
    bookTitleEnglish: 'Mathematics',
    ncertCode: 'jemh1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?jemh1=0-15',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 15,
    description: 'वास्तविक संख्याएं, बहुपद, दो चर वाले रैखिक समीकरण, द्विघात समीकरण, त्रिकोणमिति'
  },

  // Class 11
  {
    classNumber: 11,
    subject: 'Biology (जीव विज्ञान)',
    bookTitleHindi: 'जीव विज्ञान (कक्षा 11)',
    bookTitleEnglish: 'Biology',
    ncertCode: 'kebo1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?kebo1=0-22',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 22,
    description: 'जीव जगत, पादप व प्राणी वर्गीकरण, कोशिका: जीवन की इकाई, पादप एवं मानव शरीर क्रिया विज्ञान'
  },
  {
    classNumber: 11,
    subject: 'Physics (भौतिकी)',
    bookTitleHindi: 'भौतिकी भाग-१ (कक्षा 11)',
    bookTitleEnglish: 'Physics Part-I',
    ncertCode: 'keph1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?keph1=0-8',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 8,
    description: 'मात्रक और मापन, सरल रेखा में गति, समतल में गति, कार्य, ऊर्जा और शक्ति'
  },

  // Class 12
  {
    classNumber: 12,
    subject: 'Biology (जीव विज्ञान)',
    bookTitleHindi: 'जीव विज्ञान (कक्षा 12)',
    bookTitleEnglish: 'Biology',
    ncertCode: 'lebo1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?lebo1=0-16',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 16,
    description: 'जीवों में जनन, आनुवंशिकी तथा विकास, मानव कल्याण में जीव विज्ञान, जैव प्रौद्योगिकी, पारिस्थितिकी'
  },
  {
    classNumber: 12,
    subject: 'Chemistry (रसायन विज्ञान)',
    bookTitleHindi: 'रसायन विज्ञान भाग-१ (कक्षा 12)',
    bookTitleEnglish: 'Chemistry Part-I',
    ncertCode: 'lech1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?lech1=0-9',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    chapterCount: 9,
    description: 'विलयन, वैद्युतरसायन, रासायनिक बलगतिकी, d- एवं f- ब्लॉक के तत्व, उपसहसंयोजन यौगिक'
  }
];

export const PRELOADED_CHAPTERS: TextbookChapter[] = [
  // CLASS 1 - EVS
  {
    id: 'c1-evs-ch1',
    classNumber: 1,
    subject: 'Environmental Studies (EVS)',
    chapterNumber: 1,
    titleHindi: 'हमारा परिवार और आसपास का वातावरण',
    titleSantaliDeva: 'आबोवाः घारोंज आर पास-पोड़ोस',
    titleEnglish: 'Our Family and Surroundings',
    summaryHindi: 'इस पाठ में हम अपने परिवार के सदस्यों, घर के काम और अपने गाँव-टोले की हरियाली के बारे में सीखेंगे।',
    summarySantaliDeva: 'नोआ पाठ रे आबो घारोंज रेन हड़ो को, ओड़ाः काम आर आतो रेनाः हरियाली बाबत बो चेत् आ।',
    ncertBookCode: 'aeev1',
    ncertUrl: 'https://ncert.nic.in/textbook.php',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT / CBSE Primary Curriculum',
    sections: [
      {
        id: 'c1-sec-1',
        headingHindi: '१. हमारा प्यारा घर (आबोवाः दुलार ओड़ाः)',
        headingSantaliDeva: '१. आबोवाः दुलार ओड़ाः',
        contentHindi: 'घर में हम सब मिलकर रहते हैं। माँ-पिताजी, दादा-दादी और भाई-बहन एक साथ भोजन करते हैं।',
        contentSantaliDeva: 'ओड़ाः रे आबो जोतो मिते बो ताहेना। एङ्गा-आपुम, हाड़ा़म-बुढ़ी आर बोयहा-मिसि मिद ठेन जोम-ञुया बो।',
        villageAnalogy: 'जैसे चिड़िया घोंसले में अपने बच्चों के साथ सुरक्षित रहती है, वैसे ही हमारा परिवार घर में रहता है।'
      },
      {
        id: 'c1-sec-2',
        headingHindi: '२. हमारे पशु और पेड़-पौधे (आबो रेन जीब-जंतु आर दारे को)',
        headingSantaliDeva: '२. आबो रेन जीब-जंतु आर दारे को',
        contentHindi: 'गाय, बकरी और मुर्गियाँ हमारे घर के आँगन की शोभा हैं। नीम और महुआ के पेड़ हमें ठंडी छाया देते हैं।',
        contentSantaliDeva: 'डाँगरा, मेरीमे आर सिम आबोवाः राचा रेको ताहेना। नीम आर मातोम दारे आबो के राबाङ उमुले एम आबोआ।',
        villageAnalogy: 'गाँव में महुआ का पेड़ केवल छाया नहीं देता, बल्कि इसके फूल और फल पूरे गाँव को खुशहाली देते हैं।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q1',
        questionSantali: 'ओड़ाः रे आबो को ओकोयाः साओ बो ताहेना?',
        questionHindi: 'घर में हम किसके साथ रहते हैं?',
        options: ['घारोंज रेन हड़ो साओ (परिवार के साथ)', 'एस्करा गे (अकेले)', 'पेड़े साओ (अजनबियों के साथ)', 'ओकोय हो बाङ (किसी के साथ नहीं)'],
        answerIndex: 0,
        explanation: 'हम अपने परिवार (घारोंज) के सभी सदस्यों के साथ घर में प्यार से रहते हैं।'
      }
    ]
  },

  // CLASS 3 - SCIENCE / EVS
  {
    id: 'c3-sci-ch3',
    classNumber: 3,
    subject: 'Environmental Studies (EVS)',
    chapterNumber: 3,
    titleHindi: 'पौधों की अनोखी दुनिया और प्रकाश संश्लेषण',
    titleSantaliDeva: 'दारे कोवाः अनोखा दुनिया आर जोम-जोमाओ',
    titleEnglish: 'The Plants World & Photosynthesis',
    summaryHindi: 'पौधे सूरज की रोशनी, हवा और पानी की मदद से अपना भोजन स्वयं बनाते हैं।',
    summarySantaliDeva: 'दारे को चोंदोवाः आरसाल, होय आर दाः ते आकोवाः जोमाः आको गेको बेनावा।',
    ncertBookCode: 'ceev1',
    ncertUrl: 'https://ncert.nic.in/textbook.php',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT Class 3 EVS Looking Around',
    sections: [
      {
        id: 'c3-sec-1',
        headingHindi: '१. पत्तियाँ: पौधे की रसोई (साकाम: दारे रेनाः रांचा)',
        headingSantaliDeva: '१. साकाम: दारे रेनाः रांचा',
        contentHindi: 'हरी पत्तियों में क्लोरोफिल नामक हरा वर्णक होता है, जो धूप को सोखकर भोजन बनाने में मदद करता है।',
        contentSantaliDeva: 'हरीया साकाम रे क्लोरोफिल ताहेना, ओका डो सीञ-चोंदोवाः आरसाल सब काटे जोमाः बेनाव रे साहाजोआ।',
        villageAnalogy: 'जैसे घर की रसोई में माँ चूल्हे पर चावल पकाती है, वैसे ही हरी पत्तियाँ धूप की गर्मी से भोजन पकाती हैं।'
      },
      {
        id: 'c3-sec-2',
        headingHindi: '२. जड़ और पानी (रेहेत् आर दाः)',
        headingSantaliDeva: '२. रेहेत् आर दाः',
        contentHindi: 'जड़ें ज़मीन के नीचे से पानी और खनिज लवण सोखकर पौधे के सभी भागों तक पहुँचाती हैं।',
        contentSantaliDeva: 'रेहेत् को हासा भितरी खोच दाः आर सार-पसार सब काटे दारे रेनाः जोतो आङ रे सेटोरा।',
        villageAnalogy: 'जैसे खेत में नहर से पानी फसलों की जड़ों तक पहुँचता है, वैसे ही जड़ें पूरे पौधे को पानी पिलाती हैं।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q3-1',
        questionSantali: 'दारे को जोमाः बेनाव लागित ओका साकाम रे ताहेना?',
        questionHindi: 'पौधे भोजन बनाने के लिए पत्तियों में क्या उपयोग करते हैं?',
        options: ['सीञ-चोंदो आरसाल आर क्लोरोफिल', 'खाली बिलिं दाः', 'खाली ओथे हासा', 'ओकोयाः हो बाङ'],
        answerIndex: 0,
        explanation: 'पौधे सूरज की रोशनी (सीञ-चोंदो आरसाल) और पत्तियों के क्लोरोफिल से भोजन बनाते हैं।'
      }
    ]
  },

  // CLASS 6 - SCIENCE (NCERT Chapter 1 & 9)
  {
    id: 'c6-sci-ch1',
    classNumber: 6,
    subject: 'Science (विज्ञान)',
    chapterNumber: 1,
    titleHindi: 'भोजन: यह कहाँ से आता है? (अन्न स्रोत)',
    titleSantaliDeva: 'जोमाः: नोआ ओका खोच ञामोःआ?',
    titleEnglish: 'Food: Where Does It Come From?',
    summaryHindi: 'हम जो अनाज, दाल, फल और दूध खाते हैं, वे मुख्य रूप से दो स्रोतों - पौधों और जानवरों से प्राप्त होते हैं।',
    summarySantaliDeva: 'आबो ओका चावले, दाल, जो आर तोवा बो जोम-ञुया, नोआ को दो बारिया ठाँव - दारे आर जीव को खोच ञामोःआ।',
    ncertBookCode: 'fesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?fesc1=1-16',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT Class 6 Science Textbook (Curiosity)',
    sections: [
      {
        id: 'c6-sec-1',
        headingHindi: '१. पौधों से प्राप्त खाद्य पदार्थ (दारे खोच ञामोः जोमाः)',
        headingSantaliDeva: '१. दारे खोच ञामोः जोमाः',
        contentHindi: 'धान, गेहूं, मक्का, सरसों और सब्जियां पौधों की देन हैं। हम पौधों के बीज, जड़, तना और पत्तियाँ खाते हैं।',
        contentSantaliDeva: 'होड़े, गुहूम्, जनाड़ा, मोरी आर आरअ-साकाम दारे खोच ञामोःआ। आबो दारे रेनाः जानुम्, रेहेत्, डांटा आर साकाम बो जोमा।',
        villageAnalogy: 'हमारे गाँवों में महुआ का फूल, कंद-मूल और जंगली साग प्रकृति का अनमोल उपहार हैं।'
      },
      {
        id: 'c6-sec-2',
        headingHindi: '२. जंतुओं से प्राप्त खाद्य पदार्थ (जीव-जंतु खोच ञामोः जोमाः)',
        headingSantaliDeva: '२. जीव-जंतु खोच ञामोः जोमाः',
        contentHindi: 'दूध, दही, मक्खन, अंडे और माँस जानवरों से मिलते हैं। गाय, भैंस और बकरी दूध के मुख्य स्रोत हैं।',
        contentSantaliDeva: 'तोवा, दोही, गोटा तोवा, बेले आर जिल जीव-जंतु को खोच ञामोःआ। डाँगरा, काड़ा आर मेरीम तोवा रेनाः असोल ठाँव कानाको।',
        villageAnalogy: 'हमारे टोले में पाली जाने वाली बकरियाँ और मुर्गियाँ परिवारों की आजीविका एवं पोषण का आधार हैं।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q6-1',
        questionSantali: 'ओका डाँगरा आर मेरीम खोच असोल ते ञामोःआ?',
        questionHindi: 'गाय और बकरी से मुख्य रूप से क्या प्राप्त होता है?',
        options: ['तोवा (दूध)', 'चावले (चावल)', 'दाः (पानी)', 'हासा (मिट्टी)'],
        answerIndex: 0,
        explanation: 'गाय और बकरी हमें पौष्टिक दूध (तोवा) प्रदान करते हैं।'
      }
    ]
  },

  // CLASS 7 - SCIENCE (NCERT Chapter 1: Nutrition in Plants)
  {
    id: 'c7-sci-ch1',
    classNumber: 7,
    subject: 'Science (विज्ञान)',
    chapterNumber: 1,
    titleHindi: 'पादपों में पोषण एवं सहजीविता',
    titleSantaliDeva: 'दारे कोरे पोषण आर साओ-ताहेन',
    titleEnglish: 'Nutrition in Plants & Symbiosis',
    summaryHindi: 'पादप स्वपोषी होते हैं जो सौर ऊर्जा से कार्बोहाइड्रेट बनाते हैं, जबकि अमरबेल जैसे पौधे विषमपोषी होते हैं।',
    summarySantaliDeva: 'दारे को आको तेगे जोमाः बेनाव आको, मेनखान अमरबेल लेकान दारे दो एटाः दारे रे ताहे काटे जोमाः साबाको।',
    ncertBookCode: 'gesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?gesc1=1-18',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT Class 7 Science Textbook',
    sections: [
      {
        id: 'c7-sec-1',
        headingHindi: '१. स्वपोषी और विषमपोषी (आकोते जोम आर एटाःते जोम)',
        headingSantaliDeva: '१. आकोते जोम आर एटाःते जोम',
        contentHindi: 'हरे पौधे स्वपोषी कहलाते हैं क्योंकि वे भोजन स्वयं बनाते हैं। जंतु और अन्य जीव विषमपोषी हैं।',
        contentSantaliDeva: 'हारीया दारे को आकोते जोमाः बेनाव को मेताःआ। जीव आर जंतु को एटाः दारे आर जीव जोम काटे जीवी को खांडावा।',
        villageAnalogy: 'जैसे किसान अपने खेत में धान खुद उगाता है, वैसे ही हरा पौधा अपना भोजन खुद बनाता है।'
      },
      {
        id: 'c7-sec-2',
        headingHindi: '२. लाइकेन और सहजीवी संबंध (लाइकेन आर साओ-जोपड़ोत)',
        headingSantaliDeva: '२. लाइकेन आर साओ-जोपड़ोत',
        contentHindi: 'लाइकेन में शैवाल और कवक एक साथ रहते हैं। शैवाल भोजन बनाता है और कवक जल व आश्रय देता है।',
        contentSantaliDeva: 'लाइकेन रे शैवाल आर कवक मिते को ताहेना। शैवाल जोमाः बेनावा आर कवक दाः आर ओड़ाः एमा।',
        villageAnalogy: 'गाँव में "मदत" (एक-दूसरे के खेत में मिलकर काम करना) की तरह शैवाल और कवक एक दूसरे की मदद करते हैं।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q7-1',
        questionSantali: 'लाइकेन रे शैवाल आर कवक ताला रे ओका लेकान संबंध ताहेना?',
        questionHindi: 'लाइकेन में शैवाल और कवक के बीच कौन सा संबंध होता है?',
        options: ['सहजीवी संबंध (साओ-जोपड़ोत)', 'परजीवी संबंध', 'मृतजीवी संबंध', 'ओकोयाः हो बाङ'],
        answerIndex: 0,
        explanation: 'लाइकेन में दोनों साझेदार एक-दूसरे को पोषण व आश्रय देते हैं, इसे सहजीविता (Symbiosis) कहते हैं।'
      }
    ]
  },

  // CLASS 8 - SCIENCE (NCERT Chapter 8: Cell)
  {
    id: 'c8-sci-ch8',
    classNumber: 8,
    subject: 'Science (विज्ञान)',
    chapterNumber: 8,
    titleHindi: 'कोशिका: संरचना एवं प्रकार्य',
    titleSantaliDeva: 'कोशिका: गोड़हन आर का़मी',
    titleEnglish: 'Cell: Structure and Functions',
    summaryHindi: 'कोशिका जीवन की सबसे छोटी संरचनात्मक और कार्यात्मक इकाई है, जैसे ईंटों से मकान बनता है।',
    summarySantaliDeva: 'कोशिका दो जीवी कोवाः जोतो खोच हुडीञ गोड़हन आर का़मी अंग काना, जेलेका ईटा ते ओड़ाः बेनावोःआ।',
    ncertBookCode: 'hesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?hesc1=8-18',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT Class 8 Science Textbook',
    sections: [
      {
        id: 'c8-sec-1',
        headingHindi: '१. कोशिका की खोज और परिभाषा (कोशिका नामाम आर आरसोङ)',
        headingSantaliDeva: '१. कोशिका नामाम आर आरसोङ',
        contentHindi: 'रोबर्ट हुक ने १६६५ में कॉर्क की पतली काट में कोशिका की खोज की थी। सभी जीव कोशिकाओं से बने हैं।',
        contentSantaliDeva: 'रॉबर्ट हुक १६६५ साले रे कॉर्क रेनाः हुडीञ काट रे कोशिकाए ञाम लेदा। जोतो जीवी कोशिका तेगेको बेनाव आकाना।',
        villageAnalogy: 'जैसे हमारे गाँव का मिट्टी का बड़ा बाँध छोटी-छोटी मिट्टी की गोलियों से जुड़कर बनता है, वैसे ही शरीर कोशिकाओं से बनता है।'
      },
      {
        id: 'c8-sec-2',
        headingHindi: '२. केंद्रक और कोशिका द्रव्य (केंद्रक आर कोशिका रस)',
        headingSantaliDeva: '२. केंद्रक आर कोशिका रस',
        contentHindi: 'कोशिका के मध्य में एक गोल संरचना होती है जिसे केंद्रक (Nucleus) कहते हैं। यह कोशिका का मस्तिष्क है।',
        contentSantaliDeva: 'कोशिका रेनाः ताला रे मिद् गोल गोड़हन ताहेना ओका दो केंद्रक बो मेताःआ। नोआ कोशिका रेनाः बोहोः लेका का़मीया।',
        villageAnalogy: 'जैसे हमारे गाँव की पंचायत का मांझी हड़ाम (मुखिया) पूरे गाँव का संचालन करता है, वैसे ही केंद्रक कोशिका का नियंत्रण करता है।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q8-1',
        questionSantali: 'कोशिका रेनाः बोहोः आर का़मी सुतरोइचा ओकोया?',
        questionHindi: 'कोशिका का नियंत्रण केंद्र (मस्तिष्क) किसे कहा जाता है?',
        options: ['केंद्रक (Nucleus)', 'कोशिका झिल्ली', 'दाः रस', 'प्लास्टिड'],
        answerIndex: 0,
        explanation: 'केंद्रक (Nucleus) ही कोशिका की सभी गतिविधियों का नियंत्रण करता है।'
      }
    ]
  },

  // CLASS 9 - SCIENCE (NCERT Chapter 5: Fundamental Unit of Life)
  {
    id: 'c9-sci-ch5',
    classNumber: 9,
    subject: 'Science (विज्ञान)',
    chapterNumber: 5,
    titleHindi: 'जीवन की मौलिक इकाई: प्लाज्मा झिल्ली व माइटोकॉन्ड्रिया',
    titleSantaliDeva: 'जीवी रेनाः असोल गोड़हन: माइटोकॉन्ड्रिया आर झिल्ली',
    titleEnglish: 'The Fundamental Unit of Life: Cell Organelles',
    summaryHindi: 'माइटोकॉन्ड्रिया को कोशिका का बिजलीघर (Powerhouse) कहा जाता है क्योंकि यह ATP के रूप में ऊर्जा उत्पन्न करता है।',
    summarySantaliDeva: 'माइटोकॉन्ड्रिया दो कोशिका रेनाः दड़े ओड़ाः (Powerhouse) काना चेदाः जे नोआ ATP रूप ते दड़े बेनावा।',
    ncertBookCode: 'iesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?iesc1=5-15',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT Class 9 Science Textbook',
    sections: [
      {
        id: 'c9-sec-1',
        headingHindi: '१. माइटोकॉन्ड्रिया: कोशिका का बिजलीघर (दड़े ओड़ाः)',
        headingSantaliDeva: '१. माइटोकॉन्ड्रिया: दड़े ओड़ाः',
        contentHindi: 'माइटोकॉन्ड्रिया में दोहरी झिल्ली होती है। यह श्वसन द्वारा ATP (ऊर्जा अणु) का निर्माण करता है।',
        contentSantaliDeva: 'माइटोकॉन्ड्रिया रे बारिया झिल्ली ताहेना। नोआ साहेत् ते ATP रूप ते दड़े बेनाव काटे कोशिका के एमा।',
        villageAnalogy: 'जैसे गाँव में सोलर पैनल या जनरेटर पूरे टोले को बिजली देता है, वैसे ही माइटोकॉन्ड्रिया कोशिका को ऊर्जा देता है।'
      },
      {
        id: 'c9-sec-2',
        headingHindi: '२. पादप और जंतु कोशिका में अंतर (दारे आर जीव कोशिका भिन्नता)',
        headingSantaliDeva: '२. दारे आर जीव कोशिका भिन्नता',
        contentHindi: 'पादप कोशिका में सेलूलोज़ की कठोर कोशिका भित्ति और क्लोरोप्लास्ट होते हैं, जो जंतु कोशिका में नहीं होते।',
        contentSantaliDeva: 'दारे कोशिका रे सेलूलोज़ रेनाः केटेच् कोशिका भित्ति आर क्लोरोप्लास्ट ताहेना, ओका दो जीव कोशिका रे बाङ ताहेना।',
        villageAnalogy: 'जैसे घर के चारों तरफ पक्की बाड़ या दीवार सुरक्षा देती है, वैसे ही कोशिका भित्ति पादप कोशिका को आकार और सुरक्षा देती है।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q9-1',
        questionSantali: 'कोशिका रेनाः दड़े ओड़ाः (Powerhouse of Cell) ओकोय को मेताःआ?',
        questionHindi: 'कोशिका का पावरहाउस (बिजलीघर) किसे कहा जाता है?',
        options: ['माइटोकॉन्ड्रिया (Mitochondria)', 'लाइसोसोम', 'गॉल्जी काय', 'राइबोसोम'],
        answerIndex: 0,
        explanation: 'माइटोकॉन्ड्रिया को कोशिका का बिजलीघर कहा जाता है क्योंकि यह ऊर्जा (ATP) उत्पन्न करता है।'
      }
    ]
  },

  // CLASS 10 - SCIENCE (NCERT Chapter 1: Chemical Reactions)
  {
    id: 'c10-sci-ch1',
    classNumber: 10,
    subject: 'Science (विज्ञान)',
    chapterNumber: 1,
    titleHindi: 'रासायनिक अभिक्रियाएं एवं समीकरण',
    titleSantaliDeva: 'रासायनिक औरसोङ आर समीकरण',
    titleEnglish: 'Chemical Reactions and Equations',
    summaryHindi: 'जब दो या दो से अधिक पदार्थ मिलकर नए गुण वाले पदार्थ बनाते हैं, तो उसे रासायनिक अभिक्रिया कहते हैं।',
    summarySantaliDeva: 'तिनजोक बारिया या बाढिये समान मिसा काटे नवा गुण आनाः समान बेनावा, ओना दो रासायनिक औरसोङ बो मेताःआ।',
    ncertBookCode: 'jesc1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?jesc1=1-16',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT Class 10 Board Science Textbook',
    sections: [
      {
        id: 'c10-sec-1',
        headingHindi: '१. रासायनिक परिवर्तन की पहचान (नवा गुण बेनाव)',
        headingSantaliDeva: '१. नवा गुण बेनाव',
        contentHindi: 'रंग में परिवर्तन, तापमान में बदलाव, गैस का उत्सर्जन और अवस्था में बदलाव रासायनिक अभिक्रिया के लक्षण हैं।',
        contentSantaliDeva: 'रंङ बदलोः, लोल बदलोः, गैस ओडोोः आर गोड़हन बदलोः रासायनिक औरसोङ रेनाः चिनहा काना।',
        villageAnalogy: 'जैसे चूने (Chuna) में पानी मिलाने पर ज़ोरदार गर्मी और बुलबुले निकलते हैं, वह एक रासायनिक अभिक्रिया है।'
      },
      {
        id: 'c10-sec-2',
        headingHindi: '२. संयोजन एवं वियोजन अभिक्रियाएँ (मिदाओ आर हाटीञ औरसोङ)',
        headingSantaliDeva: '२. मिदाओ आर हाटीञ औरसोङ',
        contentHindi: 'संयोजन अभिक्रिया में दो अभिकारक मिलकर एकल उत्पाद बनाते हैं। वियोजन में एक यौगिक टूटकर कई उत्पाद देता है।',
        contentSantaliDeva: 'मिदाओ औरसोङ रे बारिया अभिकारक मिसा काटे मिद् उत्पाद बेनावा। हाटीञ औरसोङ रे मिद् यौगिक रापुद् काटे बाढिये उत्पाद एमा।',
        villageAnalogy: 'जैसे मिट्टी और पानी मिलाकर गीली गारा बनाई जाती है, वैसे ही संयोजन में दो तत्व जुड़ते हैं।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q10-1',
        questionSantali: 'चुना रे दाः मिसा लेरे लोल आर गेंस ओडोोःआ, नोआ ओका लेकाना औरसोङ काना?',
        questionHindi: 'चूने में पानी मिलाने पर गर्मी निकलना किस प्रकार की अभिक्रिया है?',
        options: ['उष्माक्षेपी रासायनिक औरसोङ (Exothermic Reaction)', 'उष्माशोषी औरसोङ', 'खाली भौतिक बदलोः', 'ओकोयाः हो बाङ'],
        answerIndex: 0,
        explanation: 'चूने और पानी की अभिक्रिया में ऊष्मा (गर्मी) बाहर निकलती है, अतः यह उष्माक्षेपी रासायनिक अभिक्रिया (Exothermic Reaction) है।'
      }
    ]
  },

  // CLASS 11 - PHYSICS (NCERT Chapter 2: Units and Measurement)
  {
    id: 'c11-phy-ch2',
    classNumber: 11,
    subject: 'Physics (भौतिकी)',
    chapterNumber: 2,
    titleHindi: 'मात्रक एवं मापन (SI मात्रक व विमीय विश्लेषण)',
    titleSantaliDeva: 'जोखा आर नाप (SI मात्रक आर जोखा)',
    titleEnglish: 'Units and Measurement (SI Units)',
    summaryHindi: 'भौतिक राशियों को सटीक रूप से मापने के लिए अंतरराष्ट्रीय स्तर पर SI मात्रकों (मीटर, किलोग्राम, सेकंड) का प्रयोग होता है।',
    summarySantaliDeva: 'भौतिक राशि को ठीक-साही जोखा लागित दुनिया भर रे SI मात्रक (मीटर, किलोग्राम, सेकंड) बेभारोःआ।',
    ncertBookCode: 'keph1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?keph1=2-8',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT Class 11 Physics Textbook Part-I',
    sections: [
      {
        id: 'c11-sec-1',
        headingHindi: '१. मूल एवं व्युत्पन्न मात्रक (असोल आर बेनाव मात्रक)',
        headingSantaliDeva: '१. असोल आर बेनाव मात्रक',
        contentHindi: 'लंबाई (मीटर), द्रव्यमान (किलोग्राम), समय (सेकंड) मूल मात्रक हैं। चाल, बल और कार्य व्युत्पन्न मात्रक हैं।',
        contentSantaliDeva: 'जिलिञ (मीटर), ओजोन (किलोग्राम), ओकतो (सेकंड) असोल मात्रक काना। गती आर दड़े दो बेनाव मात्रक काना।',
        villageAnalogy: 'जैसे हाट-बाज़ार में अनाज तोलने के लिए पक्का बटखरा (Kilogram) मानक होता है, वैसे ही भौतिकी में SI मात्रक मानक हैं।'
      },
      {
        id: 'c11-sec-2',
        headingHindi: '२. त्रुटियों का विश्लेषण (जोखा रे भुल हिसाब)',
        headingSantaliDeva: '२. जोखा रे भुल हिसाब',
        contentHindi: 'किसी भी मापक यंत्र से ली गई माप में अनिश्चितता को त्रुटि कहते हैं। क्रमबद्ध और यादृच्छिक त्रुटियां मुख्य प्रकार हैं।',
        contentSantaliDeva: 'ओका हो जोखा समान ते नाप जोखा रेनाः हुडीञ भुल दो त्रुटि बो मेताःआ।',
        villageAnalogy: 'जैसे खेत की डोरी से जमीन नापते समय डोरी ढीली रहने से थोड़ा अंतर आ जाता है, वही मापन त्रुटि है।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q11-1',
        questionSantali: 'समय (Time) रेनाः SI मात्रक चेत काना?',
        questionHindi: 'समय की अंतर्राष्ट्रीय (SI) इकाई क्या है?',
        options: ['सेकंड (Second)', 'घंटा', 'मिनट', 'दिन'],
        answerIndex: 0,
        explanation: 'समय का SI मानक मात्रक सेकंड (Second - s) है।'
      }
    ]
  },

  // CLASS 12 - BIOLOGY (NCERT Chapter 14: Ecosystem)
  {
    id: 'c12-bio-ch14',
    classNumber: 12,
    subject: 'Biology (जीव विज्ञान)',
    chapterNumber: 14,
    titleHindi: 'पारिस्थितिकी तंत्र एवं जैव विविधता',
    titleSantaliDeva: 'पारिस्थितिकी तंत्र आर जीव-भिन्नता',
    titleEnglish: 'Ecosystem and Biodiversity',
    summaryHindi: 'पारिस्थितिक तंत्र जैविक एवं अजैविक घटकों के बीच ऊर्जा प्रवाह और पोषक तत्वों के चक्रण की प्राकृतिक व्यवस्था है।',
    summarySantaliDeva: 'पारिस्थितिक तंत्र दो जीवी आर बोजीवी समान को ताला रे दड़े चलाव आर पोषाहार फिरोव रेनाः कुदरती नियम काना।',
    ncertBookCode: 'lebo1',
    ncertUrl: 'https://ncert.nic.in/textbook.php?lebo1=14-16',
    cbseSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    officialSource: 'NCERT Class 12 Senior Secondary Biology Textbook',
    sections: [
      {
        id: 'c12-sec-1',
        headingHindi: '१. जैविक एवं अजैविक घटक (जीवी आर बोजीवी अंग)',
        headingSantaliDeva: '१. जीवी आर बोजीवी अंग',
        contentHindi: 'उत्पादक (पौधे), उपभोक्ता (हिरण, शेर) और अपघटक (कवक, जीवाणु) जैविक घटक हैं; जबकि जल, हवा, मिट्टी अजैविक घटक हैं।',
        contentSantaliDeva: 'बेनाविज (दारे), जोमिज (जंतू को) आर रापुदिज (जीवाणु) जीवी अंग कानाको; आर दाः, होय, हासा दो बोजीवी अंग काना।',
        villageAnalogy: 'हमारा सरना स्थल (जाहेर थान) और पवित्र वन (Jahir Bonga) जैव विविधता संरक्षण का प्राचीन जनजातीय उदाहरण हैं।'
      },
      {
        id: 'c12-sec-2',
        headingHindi: '२. खाद्य श्रृंखला एवं ऊर्जा का १०% नियम (जोमाः माला आर दड़े)',
        headingSantaliDeva: '२. जोमाः माला आर दड़े',
        contentHindi: 'एक पोषी स्तर से अगले पोषी स्तर में केवल १०% ऊर्जा ही स्थानांतरित होती है, शेष ९०% ऊर्जा ऊष्मा के रूप में क्षय हो जाती है।',
        contentSantaliDeva: 'मिद् पोषी स्तर खोच लाहा पोषी स्तर रे खाली १०% दड़े गे चलाःआ, बांकी ९०% दड़े दो लोल रूप ते नासआ।',
        villageAnalogy: 'जैसे घास को हिरण खाता है और हिरण को बाघ, वैसे ही ऊर्जा एक से दूसरे जीव तक पहुँचती है।'
      }
    ],
    keyTerms: [
    ],
    practiceQuestions: [
      {
        id: 'q12-1',
        questionSantali: 'खाद्य श्रृंखला रे मिद् स्तर खोच लाहा स्तर रे तिनाः दड़े (Energy) चलाःआ?',
        questionHindi: 'खाद्य श्रृंखला में एक स्तर से अगले स्तर पर कितने प्रतिशत ऊर्जा स्थानांतरित होती है?',
        options: ['१०% (10 Percent)', '५०%', '१००%', '०%'],
        answerIndex: 0,
        explanation: 'लिंडमैन के नियम के अनुसार केवल १०% ऊर्जा अगले पोषी स्तर तक पहुँचती है।'
      }
    ]
  }
];
