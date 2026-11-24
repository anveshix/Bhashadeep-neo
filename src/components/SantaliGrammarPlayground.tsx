import React, { useState } from 'react';
import { 
  SantaliRuleEngine, 
  SANTALI_GRAMMAR_SPEC, 
  ConjugationResult 
} from '../lib/santali_rule_engine';
import { 
  Sparkles, 
  Repeat, 
  Wand2, 
  Bot, 
  BookOpen, 
  ArrowRight, 
  Volume2, 
  CheckCircle2, 
  Layers,
  HelpCircle
} from 'lucide-react';

interface SantaliGrammarPlaygroundProps {
  onAskMiru?: (query: string) => void;
  onSpeak?: (text: string, id?: string) => void;
}

export const SantaliGrammarPlayground: React.FC<SantaliGrammarPlaygroundProps> = ({
  onAskMiru,
  onSpeak
}) => {
  // 1. Reciprocal Infix (-p-) State
  const [reciprocalInputDev, setReciprocalInputDev] = useState('दाल');
  const reciprocalExamples = [
    { root: 'दाल', rom: 'dal', hi: 'पीटना', recipDev: 'दापाल', recipRom: 'dapal', recipHi: 'परस्पर मारना / लड़ना' },
    { root: 'ञेल', rom: 'nel', hi: 'देखना', recipDev: 'ञेपेल', recipRom: 'nepel', recipHi: 'आपस में देखना / मिलना' },
    { root: 'रोड़', rom: 'ror', hi: 'बोलना', recipDev: 'रोपोड़', recipRom: 'ropor', recipHi: 'बातचीत करना' },
    { root: 'कुपुल', rom: 'kupul', hi: 'रिश्तेदार बनना', recipDev: 'कुपुपुल', recipRom: 'kupupul', recipHi: 'परस्पर रिश्तेदारी निभाना' }
  ];

  const calculatedReciprocal = SantaliRuleEngine.applyReciprocalInfixDevanagari(reciprocalInputDev);

  // 2. Nominal Derived Infix (-n-) State
  const [nominalInputDev, setNominalInputDev] = useState('जोक्');
  const nominalExamples = [
    { root: 'जोक्', rom: 'jok', hi: 'नापना', nounDev: 'जोनोक्', nounRom: 'jonok', nounHi: 'माप / पैमाना' },
    { root: 'रोड़', rom: 'ror', hi: 'बोलना', nounDev: 'रोनोड़', nounRom: 'ronor', nounHi: 'भाषा / व्याकरण / बोलचाल' },
    { root: 'उम', rom: 'um', hi: 'नहाना', nounDev: 'उनुम', nounRom: 'unum', nounHi: 'स्नान / डुबकी' },
    { root: 'हेर', rom: 'her', hi: 'बोना', nounDev: 'हेनेर', nounRom: 'hener', nounHi: 'बुवाई' }
  ];

  const calculatedNominal = SantaliRuleEngine.applyNominalInfixDevanagari(nominalInputDev);

  // 3. Verb Agglutination 7-Slot Engine State
  const [verbRoot, setVerbRoot] = useState('दाल');
  const [isReciprocalActive, setIsReciprocalActive] = useState(false);
  const [selectedTense, setSelectedTense] = useState('present_continuous');
  const [selectedSubject, setSelectedSubject] = useState('1sg');
  const [selectedObject, setSelectedObject] = useState('none');

  const conjugation: ConjugationResult = SantaliRuleEngine.conjugateVerb({
    rootDev: verbRoot,
    isReciprocal: isReciprocalActive,
    tenseKey: selectedTense,
    subjectKey: selectedSubject,
    objectKey: selectedObject
  });

  // 4. Case Marker State
  const [nounInput, setNounInput] = useState('ओड़ाक्');
  const [selectedCase, setSelectedCase] = useState('Locative');
  const calculatedCase = SantaliRuleEngine.applyCaseMarker(nounInput, selectedCase);

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-gradient-to-r from-cyan-950/70 via-slate-900/90 to-blue-950/70 border border-cyan-500/30 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shadow-inner">
              <Wand2 className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h3 className="text-xl font-bold font-outfit text-white flex items-center gap-2">
                संथाली रूपात्मक व्याकरण इंजन (Morphology Rule Engine)
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                  Bodding &amp; Skrefsrud Rules
                </span>
              </h3>
              <p className="text-xs text-cyan-200/70 mt-0.5">
                प्रत्यय (Infix), संकलन (Agglutination), काल व कारक निर्माण का सजीव इंटरैक्टिव परीक्षण
              </p>
            </div>
          </div>
          {onAskMiru && (
            <button
              onClick={() => onAskMiru('मुझे संथाली के इनफिक्स (Infix) नियमों और 7-स्लॉट एग्ग्लूटिनेशन के बारे में विस्तार से बताएं।')}
              className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-cyan-900/40 transition-all cursor-pointer shrink-0"
            >
              <Bot className="w-4 h-4 text-cyan-200" />
              <span>मि़रु से नियम समझें</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid of Interactive Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Module 1: Reciprocal Infix (-p-) */}
        <div className="bg-slate-900/60 border border-cyan-500/20 rounded-2xl p-5 backdrop-blur-md flex flex-col justify-between hover:border-cyan-500/40 transition-all">
          <div>
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-300">
                  <Repeat className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-cyan-100">1. परस्परवाची अंतःप्रत्यय (-p- Infix)</h4>
                  <p className="text-[11px] text-cyan-200/60">C1 V1 C2... ➔ C1 V1 p V1 C2 (पारस्परिक क्रिया)</p>
                </div>
              </div>
              <span className="text-[10px] font-mono bg-cyan-950 px-2 py-0.5 rounded border border-cyan-500/30 text-cyan-300">
                Rule: -p-
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-medium text-cyan-300 mb-1">मूल क्रिया (Verb Root):</label>
                  <input
                    type="text"
                    value={reciprocalInputDev}
                    onChange={(e) => setReciprocalInputDev(e.target.value)}
                    className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-3 py-2 text-sm text-cyan-50 outline-none focus:border-cyan-400 font-semibold"
                    placeholder="जैसे: दाल, ञेल, रोड़"
                  />
                </div>
                <div className="flex items-center justify-center pt-5">
                  <ArrowRight className="w-5 h-5 text-cyan-400" />
                </div>
                <div className="flex-1">
                  <label className="block text-[11px] font-medium text-emerald-300 mb-1">परस्पर रूप (Reciprocal):</label>
                  <div className="w-full bg-slate-950/80 border border-emerald-500/40 rounded-xl px-3 py-2 text-sm text-emerald-300 font-bold flex items-center justify-between">
                    <span>{calculatedReciprocal}</span>
                    {onSpeak && (
                      <button 
                        onClick={() => onSpeak(calculatedReciprocal)}
                        className="text-emerald-400/80 hover:text-emerald-200 p-1 cursor-pointer"
                        title="उच्चारण सुनें"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Preset Buttons */}
              <div className="pt-2">
                <p className="text-[10px] font-semibold text-cyan-300/80 mb-1.5">मानक उदाहरण (Tap to test):</p>
                <div className="flex flex-wrap gap-1.5">
                  {reciprocalExamples.map((ex, idx) => (
                    <button
                      key={idx}
                      onClick={() => setReciprocalInputDev(ex.root)}
                      className={`text-[11px] px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                        reciprocalInputDev === ex.root 
                          ? 'bg-cyan-500/30 border-cyan-400 text-white shadow-sm' 
                          : 'bg-slate-800/60 border-slate-700/60 text-cyan-200/80 hover:bg-slate-700'
                      }`}
                    >
                      {ex.root} ({ex.hi}) ➔ <strong>{ex.recipDev}</strong>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-cyan-500/15 flex items-center justify-between text-[11px] text-cyan-300/70">
            <span>उदाहरण: <strong>दाल</strong> (मारना) ➔ <strong>दापाल</strong> (आपस में लड़ना)</span>
            {onAskMiru && (
              <button 
                onClick={() => onAskMiru(`संथाली में '${reciprocalInputDev}' का परस्पर रूप '${calculatedReciprocal}' कैसे बना और इसका वाक्य में प्रयोग कैसे होता है?`)}
                className="text-cyan-400 hover:text-cyan-200 underline cursor-pointer"
              >
                मि़रु से पूछें
              </button>
            )}
          </div>
        </div>

        {/* Module 2: Nominal Derived Infix (-n-) */}
        <div className="bg-slate-900/60 border border-cyan-500/20 rounded-2xl p-5 backdrop-blur-md flex flex-col justify-between hover:border-cyan-500/40 transition-all">
          <div>
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-300">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-cyan-100">2. करणवाचक संज्ञा अंतःप्रत्यय (-n- Infix)</h4>
                  <p className="text-[11px] text-cyan-200/60">क्रिया से करण/साधन संज्ञा (Instrumental Noun) व्युत्पत्ति</p>
                </div>
              </div>
              <span className="text-[10px] font-mono bg-amber-950 px-2 py-0.5 rounded border border-amber-500/30 text-amber-300">
                Rule: -n-
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-medium text-cyan-300 mb-1">मूल क्रिया (Verb Root):</label>
                  <input
                    type="text"
                    value={nominalInputDev}
                    onChange={(e) => setNominalInputDev(e.target.value)}
                    className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-3 py-2 text-sm text-cyan-50 outline-none focus:border-cyan-400 font-semibold"
                    placeholder="जैसे: जोक्, रोड़, उम"
                  />
                </div>
                <div className="flex items-center justify-center pt-5">
                  <ArrowRight className="w-5 h-5 text-amber-400" />
                </div>
                <div className="flex-1">
                  <label className="block text-[11px] font-medium text-amber-300 mb-1">संज्ञा रूप (Derived Noun):</label>
                  <div className="w-full bg-slate-950/80 border border-amber-500/40 rounded-xl px-3 py-2 text-sm text-amber-300 font-bold flex items-center justify-between">
                    <span>{calculatedNominal}</span>
                    {onSpeak && (
                      <button 
                        onClick={() => onSpeak(calculatedNominal)}
                        className="text-amber-400/80 hover:text-amber-200 p-1 cursor-pointer"
                        title="उच्चारण सुनें"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Preset Buttons */}
              <div className="pt-2">
                <p className="text-[10px] font-semibold text-cyan-300/80 mb-1.5">मानक उदाहरण (Tap to test):</p>
                <div className="flex flex-wrap gap-1.5">
                  {nominalExamples.map((ex, idx) => (
                    <button
                      key={idx}
                      onClick={() => setNominalInputDev(ex.root)}
                      className={`text-[11px] px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                        nominalInputDev === ex.root 
                          ? 'bg-amber-500/30 border-amber-400 text-white shadow-sm' 
                          : 'bg-slate-800/60 border-slate-700/60 text-cyan-200/80 hover:bg-slate-700'
                      }`}
                    >
                      {ex.root} ({ex.hi}) ➔ <strong>{ex.nounDev}</strong>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-cyan-500/15 flex items-center justify-between text-[11px] text-cyan-300/70">
            <span>उदाहरण: <strong>जोक्</strong> (नापना) ➔ <strong>जोनोक्</strong> (माप / पैमाना)</span>
            {onAskMiru && (
              <button 
                onClick={() => onAskMiru(`संथाली में '-n-' इनफिक्स से क्रिया से संज्ञा कैसे बनती है? जैसे '${nominalInputDev}' से '${calculatedNominal}'।`)}
                className="text-cyan-400 hover:text-cyan-200 underline cursor-pointer"
              >
                मि़रु से पूछें
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Module 3: 7-Slot Full Agglutination Conjugator */}
      <div className="bg-slate-900/70 border border-cyan-500/30 rounded-2xl p-5 sm:p-6 backdrop-blur-xl shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-cyan-500/20 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/30">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white flex items-center gap-2">
                3. सप्त-स्थानिक संकलन सूत्र (7-Slot Verb Agglutination Formula)
                <span className="text-[10px] font-mono bg-purple-950 px-2 py-0.5 rounded border border-purple-500/40 text-purple-200">
                  Universal Santali Formula
                </span>
              </h4>
              <p className="text-xs text-cyan-200/70">
                [धातु] + [काल प्रत्यय] + [कर्म प्रत्यय] + [आ (सूचक)] + [कर्ता प्रत्यय]
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-cyan-200 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-cyan-500/30 cursor-pointer">
              <input
                type="checkbox"
                checked={isReciprocalActive}
                onChange={(e) => setIsReciprocalActive(e.target.checked)}
                className="rounded accent-cyan-500 w-4 h-4 cursor-pointer"
              />
              <span>परस्पर क्रिया (-p- Infix)</span>
            </label>
          </div>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div>
            <label className="block text-[11px] font-semibold text-cyan-300 mb-1">धातु (Root Verb):</label>
            <input
              type="text"
              value={verbRoot}
              onChange={(e) => setVerbRoot(e.target.value)}
              className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-3 py-2 text-sm text-white font-bold outline-none focus:border-cyan-400"
              placeholder="दाल, ञेल, जोम..."
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-cyan-300 mb-1">काल (Tense / Aspect):</label>
            <select
              value={selectedTense}
              onChange={(e) => setSelectedTense(e.target.value)}
              className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-3 py-2 text-xs text-cyan-100 font-medium outline-none focus:border-cyan-400 cursor-pointer"
            >
              {SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.tense_suffixes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.description} ({t.dev || 'शून्य'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-cyan-300 mb-1">कर्ता प्रत्यय (Subject):</label>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-3 py-2 text-xs text-cyan-100 font-medium outline-none focus:border-cyan-400 cursor-pointer"
            >
              {Object.entries(SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.subject_suffixes).map(([key, val]: [string, any]) => (
                <option key={key} value={key}>
                  {val.meaning_hi} ({val.dev})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-cyan-300 mb-1">कर्म प्रत्यय (Object):</label>
            <select
              value={selectedObject}
              onChange={(e) => setSelectedObject(e.target.value)}
              className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-3 py-2 text-xs text-cyan-100 font-medium outline-none focus:border-cyan-400 cursor-pointer"
            >
              <option value="none">कर्म रहित (None)</option>
              {Object.entries(SANTALI_GRAMMAR_SPEC.verb_agglutination_slots.object_infixes).map(([key, val]: [string, any]) => (
                <option key={key} value={key}>
                  {val.meaning_hi} ({val.dev})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live Agglutination Output Card */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-cyan-950/60 p-4 sm:p-5 rounded-xl border border-cyan-500/30 shadow-inner flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
                संयोजित संथाली क्रिया रूप (Conjugated Word):
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-2xl sm:text-3xl font-extrabold text-white tracking-wide font-hindi">
                {conjugation.conjugated_santhali}
              </span>
              {onSpeak && (
                <button
                  onClick={() => onSpeak(conjugation.conjugated_santhali)}
                  className="p-1.5 bg-cyan-500/20 hover:bg-cyan-500/40 text-cyan-300 rounded-lg transition-colors cursor-pointer"
                  title="उच्चारण सुनें"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-xs font-mono text-cyan-300/80 bg-slate-950/80 px-2.5 py-1 rounded-md border border-cyan-500/20 inline-block">
              सूत्र: {conjugation.formula}
            </p>
          </div>

          {onAskMiru && (
            <button
              onClick={() => onAskMiru(`संथाली क्रिया '${conjugation.conjugated_santhali}' का अर्थ, काल और वाक्य रचना मुझे विस्तार से समझाइए।`)}
              className="self-start md:self-auto px-4 py-2 bg-slate-800 hover:bg-cyan-900/50 text-cyan-200 border border-cyan-500/30 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0"
            >
              <HelpCircle className="w-4 h-4 text-cyan-400" />
              <span>मि़रु से इसका अर्थ पूछें</span>
            </button>
          )}
        </div>
      </div>

      {/* Module 4: Case Markers & Number Markers */}
      <div className="bg-slate-900/60 border border-cyan-500/20 rounded-2xl p-5 backdrop-blur-md">
        <div className="flex items-center gap-2.5 border-b border-cyan-500/20 pb-3 mb-4">
          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-300">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-cyan-100">4. कारक एवं वचन प्रत्यय (Case &amp; Number Inflection)</h4>
            <p className="text-[11px] text-cyan-200/60">संज्ञा के साथ कारक प्रत्यय (Locative, Genitive, Ablative, Allative) जोड़ना</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-medium text-cyan-300 mb-1">संज्ञा (Noun):</label>
            <input
              type="text"
              value={nounInput}
              onChange={(e) => setNounInput(e.target.value)}
              className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-3 py-2 text-sm text-cyan-50 outline-none focus:border-cyan-400 font-semibold"
              placeholder="ओड़ाक् (घर)"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-cyan-300 mb-1">कारक चुनिए (Select Case):</label>
            <select
              value={selectedCase}
              onChange={(e) => setSelectedCase(e.target.value)}
              className="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-3 py-2 text-xs text-cyan-100 font-medium outline-none focus:border-cyan-400 cursor-pointer"
            >
              <option value="Locative">अधिकरण (Locative: -रे / में)</option>
              <option value="Genitive">सम्बन्ध (Genitive: -रेयाक् / का/की)</option>
              <option value="Ablative">अपादान (Ablative: -खोन / से)</option>
              <option value="Allative">दिशा/सम्प्रदान (Allative: -ठेन / के पास/को)</option>
              <option value="Instrumental">करण (Instrumental: -ते / से/द्वारा)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-emerald-300 mb-1">कारक युक्त रूप (Inflected):</label>
            <div className="w-full bg-slate-950/80 border border-emerald-500/40 rounded-xl px-3 py-2 text-sm text-emerald-300 font-bold flex items-center justify-between">
              <span>{calculatedCase}</span>
              {onSpeak && (
                <button 
                  onClick={() => onSpeak(calculatedCase)}
                  className="text-emerald-400/80 hover:text-emerald-200 p-1 cursor-pointer"
                  title="उच्चारण सुनें"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SantaliGrammarPlayground;
