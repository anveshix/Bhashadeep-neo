import React, { useState, useRef, useEffect } from 'react';
import { 
  X, 
  ChevronDown, 
  ChevronUp, 
  Maximize2, 
  Minimize2, 
  Delete, 
  CornerDownLeft, 
  Space, 
  Trash2, 
  Languages, 
  Sparkles, 
  Crosshair, 
  Move,
  Layers,
  ArrowUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { KeyboardLanguage, KeyboardLayer, KeyboardMode, KeyItem } from './types';
import { 
  SANTALI_LAYOUTS, 
  SANTALI_DIACRITICS_BAR, 
  SANTALI_QUICK_AFFIXES, 
  HINDI_LAYOUTS, 
  ENGLISH_LAYOUTS 
} from './keyboardLayouts';
import { useActiveInput } from './useActiveInput';

interface VirtualKeyboardProps {
  isOpen: boolean;
  onClose: () => void;
  defaultLanguage?: KeyboardLanguage;
  isSidebarCollapsed: boolean;
}

export const VirtualKeyboard: React.FC<VirtualKeyboardProps> = ({
  isOpen,
  onClose,
  defaultLanguage = 'santali',
  isSidebarCollapsed,
}) => {
  const [language, setLanguage] = useState<KeyboardLanguage>(defaultLanguage);
  const [layer, setLayer] = useState<KeyboardLayer>('normal');
  const [mode, setMode] = useState<KeyboardMode>('docked');
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [showQuickAffixes, setShowQuickAffixes] = useState<boolean>(true);

  // Floating window coordinates
  const [floatPos, setFloatPos] = useState<{ x: number; y: number }>({ x: 80, y: 140 });
  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number }>({
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
  });

  const {
    activeInput,
    injectText,
    handleBackspace,
    handleSpace,
    handleEnter,
    handleClear,
    scrollToActiveInput,
  } = useActiveInput(isOpen);

  // Auto-switch to symbols if user toggles matras in English mode
  useEffect(() => {
    if (language === 'english' && layer === 'matras') {
      setLayer('symbols');
    }
  }, [language, layer]);

  // Handle floating drag movement
  const handleMouseDownDrag = (e: React.MouseEvent) => {
    if (mode !== 'floating') return;
    isDraggingRef.current = true;
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: floatPos.x,
      initialY: floatPos.y,
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dx = moveEvent.clientX - dragStartRef.current.startX;
      const dy = moveEvent.clientY - dragStartRef.current.startY;
      setFloatPos({
        x: Math.max(10, Math.min(window.innerWidth - 380, dragStartRef.current.initialX + dx)),
        y: Math.max(10, Math.min(window.innerHeight - 200, dragStartRef.current.initialY + dy)),
      });
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  if (!isOpen) return null;

  // Resolve current layout grid
  const getLayout = (): KeyItem[][] => {
    switch (language) {
      case 'santali':
        return SANTALI_LAYOUTS[layer] || SANTALI_LAYOUTS.normal;
      case 'hindi':
        return HINDI_LAYOUTS[layer] || HINDI_LAYOUTS.normal;
      case 'english':
        return ENGLISH_LAYOUTS[layer] || ENGLISH_LAYOUTS.normal;
      default:
        return SANTALI_LAYOUTS.normal;
    }
  };

  const currentLayoutRows = getLayout();

  // Handle key press
  const onKeyPress = (key: KeyItem) => {
    if (key.value) {
      injectText(key.value);
    }
  };

  return (
    <AnimatePresence>
      {isMinimized ? (
        // MINIMIZED PILL (STATIONED AT BOTTOM RIGHT OR TOP)
        <motion.div
          key="minimized-keyboard-pill"
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          className="fixed bottom-3 right-6 z-[90] flex items-center gap-2 bg-[var(--surface)] text-[var(--text)] border-2 border-[var(--primary)] shadow-2xl rounded-full px-4 py-2 backdrop-blur-xl"
        >
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsMinimized(false)}
            className="flex items-center gap-2 font-bold text-xs hover:text-[var(--primary)] transition-colors cursor-pointer"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-laterite-500 animate-pulse" />
            <span>वर्चुअल कीबोर्ड ({language === 'santali' ? 'संथाली' : language === 'hindi' ? 'हिंदी' : 'English'})</span>
            <Maximize2 className="w-3.5 h-3.5 text-[var(--primary)] ml-1" />
          </button>
          <div className="h-4 w-[1px] bg-[var(--border)]" />
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClose}
            className="text-[var(--text-muted)] hover:text-red-500 p-1 cursor-pointer"
            title="कीबोर्ड बंद करें"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      ) : (
        // EXPANDED KEYBOARD CONTAINER
        <motion.div
          key="expanded-virtual-keyboard"
          initial={{ opacity: 0, y: mode === 'docked' ? 80 : 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: mode === 'docked' ? 80 : 20 }}
          transition={{ type: 'spring', damping: 26, stiffness: 300 }}
          style={
            mode === 'floating'
              ? { left: `${floatPos.x}px`, top: `${floatPos.y}px` }
              : undefined
          }
          className={`z-[85] bg-[var(--surface)] shadow-2xl backdrop-blur-md select-none flex flex-col overflow-hidden transition-all duration-200 ${
            mode === 'docked'
              ? `fixed bottom-0 ${
                  isSidebarCollapsed ? 'keyboard-docked-collapsed' : 'keyboard-docked-expanded'
                } right-0 mx-auto w-[calc(100%-1rem)] max-w-[620px] sm:max-w-[660px] border-t-2 border-x border-t-[var(--primary)] border-[var(--border)] rounded-t-xl`
              : 'fixed w-[96vw] sm:w-[620px] max-w-[660px] border-2 border-[var(--primary)]/80 rounded-xl'
          }`}
        >
          {/* Top Control Header Bar (Single Ultra-Slim Line) */}
          <div 
            onMouseDown={handleMouseDownDrag}
            className={`h-6 sm:h-6.5 px-1.5 sm:px-2 border-b border-[var(--border)] bg-[var(--surface-sunken)]/80 flex items-center justify-between gap-1 shrink-0 overflow-x-auto no-scrollbar ${
              mode === 'floating' ? 'cursor-move' : ''
            }`}
          >
            {/* Left: Language switcher */}
            <div className="flex items-center gap-0.5 shrink-0">
              <div className="flex items-center bg-[var(--surface)] p-0.5 rounded border border-[var(--border)] shadow-2xs">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setLanguage('english')}
                  className={`h-4.5 px-1.5 text-[9.5px] sm:text-[10px] font-bold rounded transition-all cursor-pointer flex items-center ${
                    language === 'english'
                      ? 'bg-[var(--primary)] text-[var(--primary-contrast)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setLanguage('hindi')}
                  className={`h-4.5 px-1.5 text-[9.5px] sm:text-[10px] font-bold rounded transition-all cursor-pointer flex items-center ${
                    language === 'hindi'
                      ? 'bg-[var(--primary)] text-[var(--primary-contrast)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  हिं
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setLanguage('santali')}
                  className={`h-4.5 px-1.5 text-[9.5px] sm:text-[10px] font-bold rounded transition-all cursor-pointer flex items-center ${
                    language === 'santali'
                      ? 'bg-[var(--primary)] text-[var(--primary-contrast)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  संथाली
                </button>
              </div>

              {/* Quick Affixes Toggle */}
              {language === 'santali' && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowQuickAffixes(!showQuickAffixes)}
                  className={`h-4.5 px-1.5 text-[9px] rounded border transition-colors cursor-pointer flex items-center gap-0.5 shrink-0 ${
                    showQuickAffixes 
                      ? 'bg-[var(--primary-subtle)] text-[var(--primary)] border-[var(--primary)] font-bold' 
                      : 'text-[var(--text-muted)] border-transparent hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                  title="सर्वनाम व प्रत्यय बार चालू/बंद करें"
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  <span className="hidden sm:inline">प्रत्यय</span>
                </button>
              )}
            </div>

            {/* Middle: Active Target Field Indicator */}
            <div className="hidden md:flex items-center gap-1 text-[9px] text-[var(--text-muted)] max-w-[140px] truncate bg-[var(--surface)] px-1.5 py-0.2 rounded border border-[var(--border)] shrink-0">
              <Crosshair className="w-2.5 h-2.5 text-[var(--primary)] shrink-0" />
              <span className="truncate">
                {activeInput.element ? activeInput.label : 'इनपुट चुनें'}
              </span>
            </div>

            {/* Right: Layers & Window Controls */}
            <div className="flex items-center gap-0.5 shrink-0">
              <div className="flex items-center bg-[var(--surface)] p-0.5 rounded border border-[var(--border)] text-[9px]">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setLayer('normal')}
                  className={`h-4.5 px-1 rounded font-semibold transition-colors cursor-pointer ${
                    layer === 'normal'
                      ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  मूल
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setLayer('shift')}
                  className={`h-4.5 px-1 rounded font-semibold transition-colors cursor-pointer ${
                    layer === 'shift'
                      ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  Shift
                </button>
                {language !== 'english' && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setLayer('matras')}
                    className={`h-4.5 px-1 rounded font-semibold transition-colors cursor-pointer ${
                      layer === 'matras'
                        ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    मात्रा
                  </button>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setLayer('symbols')}
                  className={`h-4.5 px-1 rounded font-semibold transition-colors cursor-pointer ${
                    layer === 'symbols'
                      ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  123#
                </button>
              </div>

              {/* Dock/Float Toggle */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setMode(mode === 'docked' ? 'floating' : 'docked')}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                title={mode === 'docked' ? 'फ्लोटिंग बनाएं' : 'नीचे डॉक करें'}
              >
                {mode === 'docked' ? <Move className="w-3 h-3" /> : <Layers className="w-3 h-3" />}
              </button>

              {/* Minimize */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setIsMinimized(true)}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                title="कीबोर्ड समेटें (Minimize)"
              >
                <Minimize2 className="w-3 h-3" />
              </button>

              {/* Close */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onClose}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                title="कीबोर्ड बंद करें"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Santali Micro-Ribbon */}
          {language === 'santali' && (
            <div className="h-5 sm:h-5.5 px-1.5 bg-[var(--primary-subtle)]/30 border-b border-[var(--border)] flex items-center gap-0.5 overflow-x-auto whitespace-nowrap no-scrollbar shrink-0">
              <span className="text-[8.5px] font-extrabold text-[var(--primary)] uppercase tracking-tight shrink-0 mr-0.5">
                आड़ां (ध्वनि):
              </span>
              {SANTALI_DIACRITICS_BAR.map((item, idx) => (
                <button
                  key={`diacritic-${idx}-${item.label}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onKeyPress(item)}
                  title={item.tooltip}
                  className="h-4.5 min-w-5 px-1 rounded bg-[var(--surface)] text-[var(--text)] border border-[var(--primary)]/30 hover:bg-[var(--primary)] hover:text-[var(--primary-contrast)] font-bold text-[11px] flex items-center justify-center transition-all shadow-2xs active:scale-95 cursor-pointer shrink-0"
                >
                  {item.label}
                </button>
              ))}

              {showQuickAffixes && (
                <>
                  <div className="h-3 w-px bg-[var(--border)] shrink-0 mx-0.5" />
                  <span className="text-[8.5px] font-extrabold text-[var(--text-muted)] uppercase tracking-tight shrink-0">
                    व्याकरण:
                  </span>
                  {SANTALI_QUICK_AFFIXES.map((item, idx) => (
                    <button
                      key={`affix-${idx}-${item.label}`}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onKeyPress(item)}
                      title={item.tooltip}
                      className="h-4.5 px-1 rounded-full bg-[var(--surface)] hover:bg-[var(--primary)] hover:text-[var(--primary-contrast)] text-[var(--text)] border border-[var(--border)] text-[9.5px] font-medium transition-all shadow-2xs active:scale-95 cursor-pointer shrink-0"
                    >
                      {item.label}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}

          {/* Hindi Matras Micro-Ribbon */}
          {language === 'hindi' && layer === 'normal' && (
            <div className="h-5 sm:h-5.5 px-1.5 bg-[var(--surface-sunken)]/40 border-b border-[var(--border)] flex items-center gap-0.5 overflow-x-auto whitespace-nowrap no-scrollbar shrink-0">
              <span className="text-[8.5px] font-extrabold text-[var(--text-muted)] uppercase tracking-tight shrink-0 mr-0.5">
                मात्राएं:
              </span>
              {['ा', 'ि', 'ी', 'ु', 'ू', 'े', 'ै', 'ो', 'ौ', 'ं', '्', '़', 'ँ'].map((matra, idx) => (
                <button
                  key={`quick-matra-${idx}-${matra}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => injectText(matra)}
                  className="h-4.5 min-w-5 px-1 rounded bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] hover:bg-[var(--primary)] hover:text-[var(--primary-contrast)] text-[11px] font-bold transition-all shadow-2xs active:scale-95 cursor-pointer shrink-0"
                >
                  {matra}
                </button>
              ))}
            </div>
          )}

          {/* Main Virtual Key Grid (Edge-to-Edge Compact Density - Zero Blank Space) */}
          <div className="p-1 flex flex-col gap-0.5 w-full flex-1 justify-center overflow-hidden">
            {currentLayoutRows.map((row, rowIdx) => (
              <div
                key={`row-${rowIdx}`}
                className="flex items-center gap-0.5 w-full flex-nowrap"
              >
                {row.map((keyItem, keyIdx) => (
                  <button
                    key={`key-${rowIdx}-${keyIdx}-${keyItem.label}`}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onKeyPress(keyItem)}
                    title={keyItem.tooltip}
                    className={`h-6 sm:h-6.5 md:h-7 flex-1 min-w-0 rounded border transition-all flex flex-col items-center justify-center text-[12px] sm:text-[13px] font-semibold leading-none shadow-2xs active:scale-95 cursor-pointer p-0 ${
                      keyItem.highlight
                        ? 'bg-[var(--primary-subtle)] text-[var(--primary)] border-[var(--primary)]/60 hover:bg-[var(--primary)] hover:text-[var(--primary-contrast)] font-bold'
                        : 'bg-[var(--surface)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface-sunken)] hover:border-[var(--primary)]/40'
                    }`}
                  >
                    <span>{keyItem.label}</span>
                    {keyItem.subLabel && (
                      <span className="text-[6.5px] sm:text-[7.5px] opacity-60 leading-none">
                        {keyItem.subLabel}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ))}

            {/* Consolidated Ultra-Slim Functional Footer */}
            <div className="flex items-center gap-1 pt-0.5 w-full border-t border-[var(--border)]/60 shrink-0">
              {/* Clear */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleClear}
                className="h-6 sm:h-6.5 px-1.5 sm:px-2 rounded bg-[var(--surface-sunken)] text-[var(--text-muted)] border border-[var(--border)] hover:text-red-500 hover:border-red-500 transition-all flex items-center justify-center gap-0.5 font-medium text-[10px] sm:text-xs active:scale-95 cursor-pointer shrink-0"
                title="पूरा साफ़ करें (Clear Input)"
              >
                <Trash2 className="w-3 h-3" />
                <span className="hidden sm:inline">साफ़</span>
              </button>

              {/* Shift Key */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setLayer(layer === 'shift' ? 'normal' : 'shift')}
                className={`h-6 sm:h-6.5 px-1.5 sm:px-2 rounded border font-bold text-[10px] sm:text-xs flex items-center justify-center gap-0.5 transition-all active:scale-95 cursor-pointer shrink-0 ${
                  layer === 'shift'
                    ? 'bg-[var(--primary)] text-[var(--primary-contrast)] border-[var(--primary)] shadow-2xs'
                    : 'bg-[var(--surface-sunken)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--primary-subtle)]'
                }`}
                title="Shift Key (बड़ा / वैकल्पिक रूप)"
              >
                <ArrowUp className="w-3 h-3" />
                <span className="hidden sm:inline">Shift</span>
              </button>

              {/* Halant (for Indic languages) */}
              {language !== 'english' && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => injectText('्')}
                  className="h-6 sm:h-6.5 px-1.5 sm:px-2 rounded bg-[var(--primary-subtle)] text-[var(--primary)] border border-[var(--primary)]/60 hover:bg-[var(--primary)] hover:text-[var(--primary-contrast)] transition-all font-bold text-xs flex items-center justify-center active:scale-95 cursor-pointer shrink-0"
                  title="हलन्त (्) - आधा अक्षर"
                >
                  हलन्त ्
                </button>
              )}

              {/* Spacebar */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleSpace}
                className="h-6 sm:h-6.5 flex-1 rounded bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] hover:bg-[var(--surface-sunken)] hover:border-[var(--primary)] transition-all flex items-center justify-center gap-1 font-medium text-xs active:scale-95 cursor-pointer shadow-2xs"
                title="स्पेस (Spacebar)"
              >
                <Space className="w-3 h-3 opacity-50" />
                <span className="opacity-70 font-sans text-[10px] sm:text-xs">
                  Space
                </span>
              </button>

              {/* Backspace */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleBackspace}
                className="h-6 sm:h-6.5 px-1.5 sm:px-2 rounded bg-[var(--surface-sunken)] text-[var(--text)] border border-[var(--border)] hover:bg-mahua-500/10 hover:border-mahua-500 hover:text-mahua-600 transition-all flex items-center justify-center gap-0.5 font-bold text-[10px] sm:text-xs active:scale-95 cursor-pointer shrink-0"
                title="Backspace (मिटाएं)"
              >
                <Delete className="w-3 h-3" />
                <span className="hidden sm:inline">Back</span>
              </button>

              {/* Enter */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleEnter}
                className="h-6 sm:h-6.5 px-2 sm:px-3 rounded bg-[var(--primary)] text-[var(--primary-contrast)] border border-[var(--primary)] hover:opacity-90 transition-all flex items-center justify-center gap-0.5 font-bold text-[10px] sm:text-xs active:scale-95 cursor-pointer shadow-2xs shrink-0"
                title="Enter (सबमिट / नई पंक्ति)"
              >
                <CornerDownLeft className="w-3 h-3" />
                <span className="hidden sm:inline">Enter</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
