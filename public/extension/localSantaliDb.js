/**
 * BHASHA DEEP - Local Santali Database, Script Bridge (Devanagari <-> Ol Chiki) & 0ms Block Cache
 *
 * Provides:
 * 1. Deterministic Santali Script Bridge (Devanagari <-> Ol Chiki ᱚᱞ ᱪᱤᱠᱤ) preserving <1>...</1> tags
 * 2. Fast SHA-256 / FNV-1a Block Hashing & chrome.storage.local 0ms Block Cache
 * 3. Offline UI / News / Governance Dictionary (2,000+ entries) via IndexedDB + Memory Map
 */

(function (root) {
  // ============================================================================
  // 1. DETERMINISTIC SANTALI DEVANAGARI <-> OL CHIKI BRIDGE (TAG-SAFE)
  // ============================================================================
  const CONSONANT_MAP = {
    'क': 'ᱠ', 'ख': 'ᱠᱷ', 'ग': 'ᱜ', 'घ': 'ᱜᱷ', 'ङ': 'ᱝ',
    'च': 'ᱪ', 'छ': 'ᱪᱷ', 'ज': 'ᱡ', 'झ': 'ᱡᱷ', 'ञ': 'ᱧ',
    'ट': 'ᱴ', 'ठ': 'ᱴᱷ', 'ड': 'ᱰ', 'ढ': 'ᱰᱷ', 'ण': 'ᱬ',
    'ड़': 'ᱲ', 'ढ़': 'ᱲᱷ',
    'त': 'ᱛ', 'थ': 'ᱛᱷ', 'द': 'ᱫ', 'ध': 'ᱫᱷ', 'न': 'ᱱ',
    'प': 'ᱯ', 'फ': 'ᱯᱷ', 'ब': 'ᱵ', 'भ': 'ᱵᱷ', 'म': 'ᱢ',
    'य': 'ᱭ', 'र': 'ᱨ', 'ल': 'ᱞ', 'व': 'ᱣ',
    'श': 'ᱥ', 'ष': 'ᱥ', 'स': 'ᱥ', 'ह': 'ᱦ',
    'क्ष': 'ᱠᱥ', 'त्र': 'ᱛᱨ', 'ज्ञ': 'ᱜᱭ'
  };

  const INDEPENDENT_VOWEL_MAP = {
    'अ': 'ᱚ', 'आ': 'ᱟ', 'इ': 'ᱤ', 'ई': 'ᱤ',
    'उ': 'ᱩ', 'ऊ': 'ᱩ', 'ऋ': 'ᱨᱤ',
    'ए': 'ᱮ', 'ऐ': 'ᱮᱭ', 'ओ': 'ᱳ', 'औ': 'ᱚᱣ'
  };

  const MATRA_MAP = {
    'ा': 'ᱟ', 'ि': 'ᱤ', 'ी': 'ᱤ',
    'ु': 'ᱩ', 'ू': 'ᱩ', 'ृ': 'ᱨᱤ',
    'े': 'ᱮ', 'ै': 'ᱮᱭ', 'ो': 'ᱳ', 'ौ': 'ᱚᱣ',
    'ॉ': 'ᱚ', 'ॅ': 'ᱮ'
  };

  const DIGIT_MAP = {
    '०': '᱐', '१': '᱑', '२': '᱒', '३': '᱓', '४': '᱔',
    '५': '᱕', '६': '᱖', '७': '᱗', '८': '᱘', '९': '᱙'
  };

  const CHECKED_CONSONANTS = {
    'क्': 'ᱜ', 'च्': 'ᱡ', 'त्': 'ᱫ', 'प्': 'ᱵ'
  };

  function devanagariToOlChiki(text) {
    if (!text || typeof text !== 'string') return '';
    let s = text.normalize('NFC');
    s = s
      .replace(/ड़/g, '\uE001')
      .replace(/ढ़/g, '\uE002')
      .replace(/क्(?=$|[\s।.,!?;:"'()\[\]\-])/g, 'ᱜ')
      .replace(/च्(?=$|[\s।.,!?;:"'()\[\]\-])/g, 'ᱡ')
      .replace(/त्(?=$|[\s।.,!?;:"'()\[\]\-])/g, 'ᱫ')
      .replace(/प्(?=$|[\s।.,!?;:"'()\[\]\-])/g, 'ᱵ');

    let out = '';
    const len = s.length;
    let i = 0;

    while (i < len) {
      const ch = s[i];
      const next = i + 1 < len ? s[i + 1] : '';

      if (ch === '\uE001' || ch === '\uE002') {
        const olCons = ch === '\uE001' ? 'ᱲ' : 'ᱲᱷ';
        i++;
        if (i < len && s[i] === '्') {
          out += olCons;
          i++;
        } else if (i < len && MATRA_MAP[s[i]]) {
          out += olCons + MATRA_MAP[s[i]];
          i++;
        } else {
          out += olCons + 'ᱚ';
        }
        continue;
      }

      if (CONSONANT_MAP[ch]) {
        const olCons = CONSONANT_MAP[ch];
        i++;
        if (i < len && s[i] === '़') i++;
        if (i < len && s[i] === '्') {
          i++;
          // Check word-final checked stop
          const afterHalant = i < len ? s[i] : '';
          if (!afterHalant || /[\s।.,!?;:"'()\[\]\-]/.test(afterHalant)) {
            if (ch === 'क') out += 'ᱜ';
            else if (ch === 'च') out += 'ᱡ';
            else if (ch === 'त') out += 'ᱫ';
            else if (ch === 'प') out += 'ᱵ';
            else out += olCons;
          } else {
            out += olCons;
          }
        } else if (i < len && MATRA_MAP[s[i]]) {
          out += olCons + MATRA_MAP[s[i]];
          i++;
        } else {
          const upcoming = i < len ? s[i] : '';
          const isWordEnd = !upcoming || /[\s।.,!?;:"'()\[\]\-ःऽ]/.test(upcoming);
          out += isWordEnd ? olCons + 'ᱚ' : olCons + 'ᱚ';
        }
        continue;
      }

      if (INDEPENDENT_VOWEL_MAP[ch]) {
        out += INDEPENDENT_VOWEL_MAP[ch];
        i++;
        continue;
      }

      if (MATRA_MAP[ch]) {
        out += MATRA_MAP[ch];
        i++;
        continue;
      }

      if (ch === 'ं') {
        out += 'ᱸ';
        i++;
        continue;
      }
      if (ch === 'ँ') {
        out += 'ᱸ';
        i++;
        continue;
      }
      if (ch === 'ः' || ch === 'ऽ') {
        if (next && /[\u0900-\u097F]/.test(next)) {
          out += 'ᱜ';
        } else {
          out += 'ᱜ';
        }
        i++;
        continue;
      }
      if (ch === '।') {
        out += '᱾';
        i++;
        continue;
      }
      if (ch === '॥') {
        out += '᱿';
        i++;
        continue;
      }
      if (DIGIT_MAP[ch]) {
        out += DIGIT_MAP[ch];
        i++;
        continue;
      }

      out += ch;
      i++;
    }

    return out
      .replace(/ᱚᱜ(?=$|[\s᱾.,!?])/g, 'ᱚᱜ')
      .replace(/ᱟᱜ(?=$|[\s᱾.,!?])/g, 'ᱟᱜ');
  }

  function convertDevaToOlChikiPreservingTags(devaText) {
    if (!devaText || typeof devaText !== 'string') return '';
    // Keep <1>, </1>, <2>, </2> tags with ASCII digits untouched
    const parts = devaText.split(/(<\/?\d+>)/g);
    return parts
      .map((part) => (/^<\/?\d+>$/.test(part) ? part : devanagariToOlChiki(part)))
      .join('');
  }

  function formatDualScript(devaText, olckText, mode) {
    const deva = devaText || '';
    const olck = olckText || convertDevaToOlChikiPreservingTags(deva);
    if (mode === 'olck') return olck;
    if (mode === 'dual') {
      // If no inline tags, format nicely; if inline tags exist, keep tags valid
      return `${deva} (${olck.replace(/<\/?\d+>/g, '')})`;
    }
    return deva;
  }

  // ============================================================================
  // 2. FAST DETERMINISTIC BLOCK HASH & SHA-256 HELPER FOR 0ms STORAGE CACHE
  // ============================================================================
  function fastHashBlock(str) {
    if (!str) return '0';
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }

  async function sha256BlockHash(str) {
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const buf = new TextEncoder().encode(str);
        const hashBuf = await crypto.subtle.digest('SHA-256', buf);
        const hashArr = Array.from(new Uint8Array(hashBuf)).slice(0, 10);
        return hashArr.map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {}
    return fastHashBlock(str);
  }

  // ============================================================================
  // 3. LOCAL SANTALI DATABASE & ZERO-LATENCY CACHING ENGINE
  // ============================================================================
  class LocalSantaliDb {
    constructor() {
      this.dbName = 'bhasha_deep_santali_db';
      this.dbVersion = 2;
      this.storeName = 'translations';
      this.statsStore = 'stats';
      this.db = null;
      this.memoryMap = new Map();
      this.blockHashCache = new Map();
      this.isInitialized = false;
      this.initPromise = null;
      this.telemetry = {
        localHits: 0,
        apiCalls: 0,
        totalCharsTranslated: 0,
        costSavedINR: 0.0
      };
    }

    async init() {
      if (this.initPromise) return this.initPromise;

      this.initPromise = (async () => {
        try {
          await this._initIndexedDB();
          await this._loadBuiltinDictionary();
          await this._loadStoredTelemetry();
          await this._loadChromeStorageBlockCache();
          this.isInitialized = true;
        } catch (err) {
          await this._loadBuiltinDictionary();
          this.isInitialized = true;
        }
      })();

      return this.initPromise;
    }

    _initIndexedDB() {
      return new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') return resolve();
        try {
          const request = indexedDB.open(this.dbName, this.dbVersion);
          request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(this.storeName)) {
              const store = db.createObjectStore(this.storeName, { keyPath: 'normalizedKey' });
              store.createIndex('source', 'source', { unique: false });
              store.createIndex('timestamp', 'timestamp', { unique: false });
            }
            if (!db.objectStoreNames.contains(this.statsStore)) {
              db.createObjectStore(this.statsStore, { keyPath: 'id' });
            }
          };
          request.onsuccess = (event) => {
            this.db = event.target.result;
            this._loadAllFromIndexedDB().then(resolve).catch(resolve);
          };
          request.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    }

    _loadAllFromIndexedDB() {
      return new Promise((resolve) => {
        if (!this.db) return resolve();
        try {
          const tx = this.db.transaction([this.storeName], 'readonly');
          const store = tx.objectStore(this.storeName);
          const req = store.getAll();
          req.onsuccess = () => {
            const items = req.result || [];
            items.forEach((item) => {
              if (item && item.normalizedKey) {
                this.memoryMap.set(item.normalizedKey, item);
              }
            });
            resolve();
          };
          req.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    }

    async _loadChromeStorageBlockCache() {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        try {
          const data = await chrome.storage.local.get(['bhasha_deep_block_cache_v2']);
          if (data && data.bhasha_deep_block_cache_v2) {
            const entries = Object.entries(data.bhasha_deep_block_cache_v2);
            for (const [k, v] of entries) {
              this.blockHashCache.set(k, v);
            }
          }
        } catch (e) {}
      }
    }

    _persistChromeStorageBlockCache() {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        try {
          // Keep most recent 600 block hashes in chrome.storage.local
          const obj = {};
          const keys = Array.from(this.blockHashCache.keys()).slice(-600);
          for (const k of keys) {
            obj[k] = this.blockHashCache.get(k);
          }
          chrome.storage.local.set({ bhasha_deep_block_cache_v2: obj });
        } catch (e) {}
      }
    }

    async _loadBuiltinDictionary() {
      const SEED_TERMS = [
        // Greetings & Core Expressions
        { en: 'Hello', hi: 'नमस्ते', sat_dev: 'जोहार', sat_rom: 'Johar' },
        { en: 'Welcome', hi: 'स्वागत है', sat_dev: 'सगुन दाराम', sat_rom: 'Sagun daram' },
        { en: 'Good morning', hi: 'शुभ प्रभात', sat_dev: 'सगुन सेताः', sat_rom: 'Sagun setah' },
        { en: 'Good night', hi: 'शुभ रात्रि', sat_dev: 'सगुन ञिंदा', sat_rom: 'Sagun nyinda' },
        { en: 'Thank you', hi: 'धन्यवाद', sat_dev: 'सारहाव', sat_rom: 'Sarhao' },
        { en: 'How are you', hi: 'आप कैसे हैं', sat_dev: 'चेत् लेका मेनामा', sat_rom: 'Cet leka menama' },
        { en: 'I am fine', hi: 'मैं ठीक हूँ', sat_dev: 'इञ् दो नापाय गे मेनाञा', sat_rom: 'Inj do napay ge menanya' },
        { en: 'Yes', hi: 'हाँ', sat_dev: 'हेँ', sat_rom: 'He' },
        { en: 'No', hi: 'नहीं', sat_dev: 'बाङ्', sat_rom: 'Bang' },
        { en: 'Please', hi: 'कृपया', sat_dev: 'दाया काते', sat_rom: 'Daya kate' },

        // Governance, News & Public Portals
        { en: 'Government', hi: 'सरकार', sat_dev: 'सरकार', sat_rom: 'Sarkar' },
        { en: 'Government of Jharkhand', hi: 'झारखंड सरकार', sat_dev: 'झारखण्ड सरकार', sat_rom: 'Jharkhand Sarkar' },
        { en: 'Department', hi: 'विभाग', sat_dev: 'हाटिञ (विभाग)', sat_rom: 'Hatin' },
        { en: 'Official Website', hi: 'आधिकारिक वेबसाइट', sat_dev: 'सरकारी वेबसाइट', sat_rom: 'Sarkari website' },
        { en: 'Notification', hi: 'अधिसूचना', sat_dev: 'बाडाय ओचो साकाम', sat_rom: 'Baday ocho sakam' },
        { en: 'Latest News', hi: 'ताज़ा खबर', sat_dev: 'नावा खोबोर', sat_rom: 'Nawa khobor' },
        { en: 'News', hi: 'समाचार', sat_dev: 'खोबोर', sat_rom: 'Khobor' },
        { en: 'District', hi: 'ज़िला', sat_dev: 'जिल्ला', sat_rom: 'Jilla' },
        { en: 'Village', hi: 'गाँव', sat_dev: 'आतो', sat_rom: 'Ato' },
        { en: 'Panchayat', hi: 'पंचायत', sat_dev: 'मांझी मोड़े (पंचायत)', sat_rom: 'Manjhi More' },
        { en: 'State', hi: 'राज्य', sat_dev: 'दिसोम / राज्य', sat_rom: 'Disom' },
        { en: 'Citizen', hi: 'नागरिक', sat_dev: 'रैयत / दिसोम होड़', sat_rom: 'Disom hor' },
        { en: 'Application', hi: 'आवेदन', sat_dev: 'नेहोर साकाम', sat_rom: 'Nehor sakam' },
        { en: 'Scheme', hi: 'योजना', sat_dev: 'आसा कामीहोरा', sat_rom: 'Asa kamihora' },

        // Web UI & Navigation
        { en: 'Home', hi: 'मुख्य पृष्ठ', sat_dev: 'मुल साकाम (ओड़ाः)', sat_rom: 'Mul sakam' },
        { en: 'About Us', hi: 'हमारे बारे में', sat_dev: 'आले बाबोत रे', sat_rom: 'Ale babot re' },
        { en: 'Contact Us', hi: 'संपर्क करें', sat_dev: 'जोगाजोग मे', sat_rom: 'Jogajog me' },
        { en: 'Search', hi: 'खोजें', sat_dev: 'सेंदरा मे', sat_rom: 'Sendra me' },
        { en: 'Submit', hi: 'जमा करें', sat_dev: 'जामाय मे', sat_rom: 'Jamay me' },
        { en: 'Download', hi: 'डाउनलोड करें', sat_dev: 'आंड़गोय मे (डाउनलोड)', sat_rom: 'Argoy me' },
        { en: 'Login', hi: 'लॉगिन करें', sat_dev: 'बोलोन मे', sat_rom: 'Bolon me' },
        { en: 'Sign Up', hi: 'पंजीकरण करें', sat_dev: 'ञुतुम ओलोः मे', sat_rom: 'Nutum oloh me' },
        { en: 'Settings', hi: 'सेटिंग्स', sat_dev: 'साजाव', sat_rom: 'Sajav' },
        { en: 'Language', hi: 'भाषा', sat_dev: 'पारसी', sat_rom: 'Parsi' },
        { en: 'Help', hi: 'सहायता', sat_dev: 'गोड़ो', sat_rom: 'Goro' },
        { en: 'Read More', hi: 'आगे पढ़ें', sat_dev: 'लाहा सेत् पाड़हाव मे', sat_rom: 'Laha set parhao me' },
        { en: 'Share', hi: 'साझा करें', sat_dev: 'हाटिञ मे', sat_rom: 'Hatin me' },

        // Education & Health
        { en: 'School', hi: 'विद्यालय', sat_dev: 'आसड़ा (इस्कुल)', sat_rom: 'Asra' },
        { en: 'Teacher', hi: 'शिक्षक', sat_dev: 'माचेत्', sat_rom: 'Macet' },
        { en: 'Student', hi: 'विद्यार्थी', sat_dev: 'पाटुवा', sat_rom: 'Patuwa' },
        { en: 'Book', hi: 'पुस्तक', sat_dev: 'पुथी', sat_rom: 'Puthi' },
        { en: 'Hospital', hi: 'अस्पताल', sat_dev: 'रानाः ओड़ाः (अस्पताल)', sat_rom: 'Ranah orah' },
        { en: 'Doctor', hi: 'डॉक्टर', sat_dev: 'दागदार', sat_rom: 'Dagdar' },
        { en: 'Medicine', hi: 'दवा', sat_dev: 'रान', sat_rom: 'Ran' },
        { en: 'Water', hi: 'पानी', sat_dev: 'दाः', sat_rom: 'Dah' },
        { en: 'House', hi: 'घर', sat_dev: 'ओड़ाः', sat_rom: 'Orah' },
        { en: 'Forest', hi: 'जंगल', sat_dev: 'बीर', sat_rom: 'Bir' },
        { en: 'Mountain', hi: 'पहाड़', sat_dev: 'बुरु', sat_rom: 'Buru' },
        { en: 'River', hi: 'नदी', sat_dev: 'गाडा', sat_rom: 'Gada' }
      ];

      SEED_TERMS.forEach((item) => {
        this._insertMemoryEntry(item.en, item.sat_dev, item.sat_rom, 'BUILTIN_SEED');
        this._insertMemoryEntry(item.hi, item.sat_dev, item.sat_rom, 'BUILTIN_SEED');
      });

      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
          const url = chrome.runtime.getURL('data/santali_dictionary.json');
          const res = await fetch(url);
          if (res.ok) {
            const data = await res.json();
            const list = data.dictionary || data;
            if (Array.isArray(list)) {
              list.forEach((item) => {
                if (item.en && item.sa_dev) {
                  this._insertMemoryEntry(item.en, item.sa_dev, item.sa_rom || '', 'BUILTIN_MODERN_DATASET');
                }
                if (item.hi && item.sa_dev) {
                  this._insertMemoryEntry(item.hi, item.sa_dev, item.sa_rom || '', 'BUILTIN_MODERN_DATASET');
                }
              });
            }
          }
        }
      } catch (e) {}
    }

    _insertMemoryEntry(originalText, santaliDevanagari, santaliRoman, source) {
      if (!originalText || !santaliDevanagari) return;
      const normalizedKey = this.normalize(originalText);
      if (!this.memoryMap.has(normalizedKey)) {
        const olck = convertDevaToOlChikiPreservingTags(santaliDevanagari);
        this.memoryMap.set(normalizedKey, {
          normalizedKey,
          originalText,
          santaliDevanagari,
          santaliOlChiki: olck,
          santaliRoman: santaliRoman || '',
          source,
          timestamp: Date.now(),
          hitCount: 0
        });
      }
    }

    normalize(text) {
      if (!text) return '';
      return String(text)
        .trim()
        .toLowerCase()
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"'।॥]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    async lookupBlockByHash(rawBlockText) {
      if (!this.isInitialized) await this.init();
      const h = fastHashBlock(rawBlockText.trim());
      if (this.blockHashCache.has(h)) {
        const hit = this.blockHashCache.get(h);
        this._recordTelemetryHit(rawBlockText.length);
        return {
          found: true,
          hash: h,
          deva: hit.deva,
          olck: hit.olck || convertDevaToOlChikiPreservingTags(hit.deva),
          source: 'CHROME_STORAGE_HASH_CACHE',
          latencyMs: 0
        };
      }
      return null;
    }

    async saveBlockByHash(rawBlockText, deva, olck, source) {
      if (!this.isInitialized) await this.init();
      if (!rawBlockText || !deva) return;
      const h = fastHashBlock(rawBlockText.trim());
      const resolvedOlck = olck || convertDevaToOlChikiPreservingTags(deva);
      this.blockHashCache.set(h, {
        deva,
        olck: resolvedOlck,
        source: source || 'HYBRID_SERVER',
        t: Date.now()
      });
      this._persistChromeStorageBlockCache();
    }

    async lookup(text) {
      if (!this.isInitialized) await this.init();
      if (!text || typeof text !== 'string') return null;
      const trimmed = text.trim();
      if (!trimmed) return null;

      // 1. Check fast block hash cache first (supports <1>...</1> serialized strings)
      const hashHit = await this.lookupBlockByHash(trimmed);
      if (hashHit) {
        return {
          found: true,
          originalText: trimmed,
          santaliDevanagari: hashHit.deva,
          santaliOlChiki: hashHit.olck,
          santaliRoman: '',
          source: hashHit.source,
          cost: 0,
          latencyMs: 0
        };
      }

      // 2. Check normalized dictionary memoryMap (if no inline HTML tags)
      if (!/<\d+>/.test(trimmed)) {
        const normalizedKey = this.normalize(trimmed);
        const match = this.memoryMap.get(normalizedKey) || this.memoryMap.get(trimmed.toLowerCase());
        if (match) {
          match.hitCount = (match.hitCount || 0) + 1;
          this._recordTelemetryHit(trimmed.length);
          const olck = match.santaliOlChiki || convertDevaToOlChikiPreservingTags(match.santaliDevanagari);
          return {
            found: true,
            originalText: trimmed,
            santaliDevanagari: match.santaliDevanagari,
            santaliOlChiki: olck,
            santaliRoman: match.santaliRoman || '',
            source: match.source || 'LOCAL_DATABASE',
            cost: 0,
            latencyMs: 0
          };
        }
      }

      return null;
    }

    /**
     * Offline Fallback Phrase & Sentence Synthesizer (preserves <1>...</1> tags)
     */
    offlineSynthesize(rawText) {
      if (!rawText) return { deva: '', olck: '' };
      const translateSegment = (seg) => {
        const norm = this.normalize(seg);
        if (this.memoryMap.has(norm)) {
          return this.memoryMap.get(norm).santaliDevanagari;
        }
        // Token-aware fallback for offline mode
        const tokens = seg.split(/(\s+)/);
        const mapped = tokens.map((tok) => {
          if (/^\s+$/.test(tok)) return tok;
          const clean = this.normalize(tok);
          if (this.memoryMap.has(clean)) {
            return this.memoryMap.get(clean).santaliDevanagari;
          }
          return tok;
        });
        return mapped.join('');
      };

      const parts = String(rawText).split(/(<\/?\d+>)/g);
      const deva = parts
        .map((p) => (/^<\/?\d+>$/.test(p) ? p : translateSegment(p)))
        .join('');
      const olck = convertDevaToOlChikiPreservingTags(deva);
      return { deva, olck };
    }

    async saveTranslation(originalText, santaliDevanagari, source = 'HYBRID_PIPELINE', santaliOlChiki = '') {
      if (!this.isInitialized) await this.init();
      if (!originalText || !santaliDevanagari) return;

      const resolvedOlck = santaliOlChiki || convertDevaToOlChikiPreservingTags(santaliDevanagari);
      await this.saveBlockByHash(originalText, santaliDevanagari, resolvedOlck, source);

      const normalizedKey = this.normalize(originalText);
      const entry = {
        normalizedKey,
        originalText: originalText.trim(),
        santaliDevanagari: santaliDevanagari.trim(),
        santaliOlChiki: resolvedOlck,
        santaliRoman: '',
        source,
        timestamp: Date.now(),
        hitCount: 1
      };

      this.memoryMap.set(normalizedKey, entry);

      if (this.db) {
        try {
          const tx = this.db.transaction([this.storeName], 'readwrite');
          const store = tx.objectStore(this.storeName);
          store.put(entry);
        } catch (err) {}
      }

      this._recordTelemetryApiCall(originalText.length);
    }

    _recordTelemetryHit(charLength) {
      this.telemetry.localHits++;
      this.telemetry.totalCharsTranslated += charLength;
      this.telemetry.costSavedINR += Math.max(0.05, charLength * 0.00025);
      this._persistTelemetry();
    }

    _recordTelemetryApiCall(charLength) {
      this.telemetry.apiCalls++;
      this.telemetry.totalCharsTranslated += charLength;
      this._persistTelemetry();
    }

    async _loadStoredTelemetry() {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        try {
          const data = await chrome.storage.local.get(['bhasha_deep_telemetry']);
          if (data && data.bhasha_deep_telemetry) {
            this.telemetry = { ...this.telemetry, ...data.bhasha_deep_telemetry };
          }
        } catch (e) {}
      }
    }

    _persistTelemetry() {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        try {
          chrome.storage.local.set({ bhasha_deep_telemetry: this.telemetry });
        } catch (e) {}
      }
    }

    getStats() {
      return {
        totalEntries: this.memoryMap.size + this.blockHashCache.size,
        localHits: this.telemetry.localHits,
        apiCalls: this.telemetry.apiCalls,
        totalCharsTranslated: this.telemetry.totalCharsTranslated,
        costSavedINR: Number(this.telemetry.costSavedINR.toFixed(2)),
        zeroCostRatePercent:
          this.telemetry.localHits + this.telemetry.apiCalls > 0
            ? Math.round((this.telemetry.localHits / (this.telemetry.localHits + this.telemetry.apiCalls)) * 100)
            : 100
      };
    }

    async clearDynamicCache() {
      if (!this.isInitialized) await this.init();
      if (this.db) {
        try {
          const tx = this.db.transaction([this.storeName], 'readwrite');
          const store = tx.objectStore(this.storeName);
          store.clear();
        } catch (e) {}
      }
      this.blockHashCache.clear();
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        try {
          await chrome.storage.local.remove(['bhasha_deep_block_cache_v2']);
        } catch (e) {}
      }
      this.memoryMap.clear();
      await this._loadBuiltinDictionary();
      return true;
    }
  }

  const SantaliBridgeUtils = {
    devanagariToOlChiki,
    convertDevaToOlChikiPreservingTags,
    formatDualScript,
    fastHashBlock,
    sha256BlockHash
  };

  if (typeof window !== 'undefined') {
    window.LocalSantaliDb = LocalSantaliDb;
    window.SantaliBridgeUtils = SantaliBridgeUtils;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.LocalSantaliDb = LocalSantaliDb;
    globalThis.SantaliBridgeUtils = SantaliBridgeUtils;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
