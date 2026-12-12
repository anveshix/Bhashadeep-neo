import { toBrowserPath } from '../lib/basePath';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

interface CreditsFooterProps {
  isSidebarCollapsed?: boolean;
}

export const CreditsFooter: React.FC<CreditsFooterProps> = ({ isSidebarCollapsed = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Close on Escape key and return focus to trigger
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        isOpen &&
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <footer 
      id="institutional-credits-footer"
      role="contentinfo"
      className={`w-full shrink-0 mt-auto min-h-[34px] sm:h-9 border-t border-[var(--border)] bg-[var(--surface-sunken)]/80 backdrop-blur-xs flex items-center justify-between px-3 sm:px-6 py-1 transition-all duration-300 relative z-20 ${
        isSidebarCollapsed ? 'layout-offset-collapsed' : 'layout-offset-expanded'
      }`}
    >
      {/* Left side: Official institutional attribution strip */}
      <div className="flex items-center gap-2 text-[11.5px] sm:text-xs text-[var(--text-muted)] truncate min-w-0 select-none">
        <span className="font-medium tracking-wide truncate text-[var(--text-secondary)]">
          An initiative of Dumka District Administration under DEEP
        </span>
      </div>

      {/* Right side: Legal links + Right-aligned collapsible trigger */}
      <div className="relative shrink-0 flex items-center gap-2 sm:gap-3">
        <a
          href={toBrowserPath('/privacy-policy')}
          className="text-[11px] sm:text-xs text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors hidden sm:inline"
        >
          Privacy Policy
        </a>
        <a
          href={toBrowserPath('/terms-of-service')}
          className="text-[11px] sm:text-xs text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors hidden md:inline"
        >
          Terms
        </a>
        <button
          ref={triggerRef}
          id="credits-attribution-trigger"
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls="credits-attribution-popover"
          aria-haspopup="dialog"
          className="inline-flex items-center gap-1.5 text-[12px] sm:text-[13px] text-[var(--text-muted)] hover:text-[var(--text)] font-medium transition-colors py-1 px-2.5 rounded hover:bg-[var(--border)]/25 focus:outline-none focus:ring-1 focus:ring-[var(--border-strong)] cursor-pointer select-none"
          title="About BHASHA DEEP-Neo & Institutional Credits"
        >
          <span>About & Credits</span>
          <span aria-hidden="true" className="text-[10px] text-[var(--text-muted)] font-mono leading-none">
            {isOpen ? '▴' : '▾'}
          </span>
        </button>

        {/* Compact Accessible Popover */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={popoverRef}
              id="credits-attribution-popover"
              role="dialog"
              aria-modal="false"
              aria-labelledby="credits-dialog-title"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="absolute bottom-[calc(100%+8px)] right-0 w-[calc(100vw-28px)] sm:w-[480px] md:w-[500px] max-w-[92vw] max-h-[85vh] overflow-y-auto custom-scrollbar bg-[var(--surface)] border border-[var(--border-strong)] rounded-xl shadow-xl p-4 sm:p-5 z-50 text-left"
            >
              {/* Popover Header */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--border)]">
                <h3 
                  id="credits-dialog-title" 
                  className="text-xs font-semibold text-[var(--text)] tracking-tight flex items-center gap-2"
                >
                  <span>Institutional Attribution & Credits</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] rounded hover:bg-[var(--border)]/20 transition-colors cursor-pointer"
                  aria-label="Close credits dialog"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Attribution Content Hierarchy */}
              <div className="space-y-3.5 text-xs text-[var(--text)]">
                {/* 1. Top Tier: Full Width & Prominent */}
                <div className="pb-3 border-b border-[var(--border)]">
                  <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-0.5">
                    INSPIRED BY
                  </span>
                  <p className="text-[var(--text)] font-semibold text-[13.5px] sm:text-[14px] leading-snug">
                    Sri Abhijeet Sinha
                  </p>
                  <span className="text-[11px] text-[var(--text-muted)] leading-tight block mt-0.5">
                    Deputy Commissioner, Dumka
                  </span>
                </div>

                {/* 2. Second Tier: Guidance & Support */}
                <div className="pb-3 border-b border-[var(--border)]">
                  <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    GUIDANCE & SUPPORT
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <p className="text-[var(--text)] font-semibold text-[12.5px] leading-tight">
                        Sri Sanjit Kumar
                      </p>
                      <span className="text-[11px] text-[var(--text-muted)] leading-tight">
                        DEO- Dumka
                      </span>
                    </div>
                    <div>
                      <p className="text-[var(--text)] font-semibold text-[12.5px] leading-tight">
                        Sri Bhutnath Rajwar
                      </p>
                      <span className="text-[11px] text-[var(--text-muted)] leading-tight">
                        Former DEO
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3. Third Tier: Developer & Contributor Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-0.5">
                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-0.5">
                      DEVELOPER
                    </span>
                    <p className="text-[var(--text)] font-semibold text-[12.5px] leading-snug">
                      Sri Paras Pranav
                    </p>
                    <span className="text-[11px] text-[var(--text-muted)] leading-tight block">
                      PGT-Comm.
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-0.5">
                      CONTRIBUTOR
                    </span>
                    <p className="text-[var(--text)] font-semibold text-[12.5px] leading-snug">
                      Sri Aditya Sankar
                    </p>
                    <span className="text-[11px] text-[var(--text-muted)] leading-tight block">
                      PPiA- Fellow
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </footer>
  );
};
