import React, { useState, useEffect } from 'react';
import { X, BrainCircuit, Plus, Sparkles, CheckCircle2, ShieldCheck, Trash2, Power, RefreshCw, Filter, Search, AlertCircle, BookOpen } from 'lucide-react';
import { continualHarness, HarnessRule } from '../lib/continualHarness';

interface ContinualHarnessModalProps {
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const ContinualHarnessModal: React.FC<ContinualHarnessModalProps> = ({
  isOpen,
  onClose,
  showToast
}) => {
  const [rules, setRules] = useState<HarnessRule[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // New Rule Form
  const [newSource, setNewSource] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newReason, setNewReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      loadRules();
    }
  }, [isOpen]);

  const loadRules = async () => {
    setIsSyncing(true);
    try {
      const current = await continualHarness.syncFromFirestore();
      setRules([...current]);
    } catch (e) {
      setRules(continualHarness.getRules());
    } finally {
      setIsSyncing(false);
    }
  };

  const handleToggleActive = async (id: string) => {
    const newState = await continualHarness.toggleRuleActive(id);
    setRules(prev => prev.map(r => r.id === id ? { ...r, isActive: newState } : r));
    showToast(`Rule ${newState ? 'activated' : 'deactivated'} in Harness Memory`, 'info');
  };

  const handleDeleteRule = async (id: string) => {
    await continualHarness.deleteRule(id);
    setRules(prev => prev.filter(r => r.id !== id));
    showToast('Correction rule removed from Harness Memory', 'warning');
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSource.trim() || !newTarget.trim()) {
      showToast('Source phrase and target translation are required', 'error');
      return;
    }

    try {
      const added = await continualHarness.addRule({
        sourcePhrase: newSource.trim(),
        targetCorrection: newTarget.trim(),
        explanationOrReason: newReason.trim() || 'Manual user self-correction rule',
        feedbackType: 'admin_override',
        createdBy: 'Admin / Expert Harness Interface'
      });

      setRules(prev => [added, ...prev]);
      setNewSource('');
      setNewTarget('');
      setNewReason('');
      setIsAdding(false);
      showToast('✨ New self-correction rule added to Continual Harness!', 'success');
    } catch (err) {
      showToast('Failed to add harness rule', 'error');
    }
  };

  if (!isOpen) return null;

  const filteredRules = rules.filter(r => {
    const matchesSearch = r.sourcePhrase.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          r.targetCorrection.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          r.explanationOrReason.toLowerCase().includes(searchQuery.toLowerCase());
    if (filterType === 'all') return matchesSearch;
    if (filterType === 'active') return matchesSearch && r.isActive;
    if (filterType === 'learned') return matchesSearch && r.feedbackType === 'autonomous_learned';
    if (filterType === 'override') return matchesSearch && (r.feedbackType === 'admin_override' || r.feedbackType === 'user_feedback');
    return matchesSearch;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        
        {/* Header */}
        <div className="p-5 border-b border-cyan-500/20 bg-slate-950/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <BrainCircuit className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-indigo-300 bg-clip-text text-transparent">
                  Continual Linguistic Harness
                </h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  Self-Correction Memory Engine
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Durable state harness for autonomous learning from user feedback & administrative prompt overrides.
              </p>
            </div>
          </div>
          
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Bar */}
        <div className="bg-slate-950/80 px-6 py-3 border-b border-cyan-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4 text-slate-300">
            <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
              <ShieldCheck className="w-4 h-4" /> Script Guard: Devanagari Only
            </span>
            <span className="flex items-center gap-1.5 text-cyan-400 font-medium">
              <Sparkles className="w-4 h-4" /> Autonomous Learning: Active
            </span>
            <span className="text-slate-400">
              Total Learned Memories: <strong className="text-white">{rules.length}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadRules}
              disabled={isSyncing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync Cloud Memory</span>
            </button>
            <button
              onClick={() => setIsAdding(!isAdding)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-medium shadow-lg shadow-cyan-950/50 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Self-Correction Rule</span>
            </button>
          </div>
        </div>

        {/* Add Form Drawer */}
        {isAdding && (
          <form onSubmit={handleAddSubmit} className="p-5 bg-slate-950/90 border-b border-cyan-500/20 space-y-4 animate-slideDown">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
                <Sparkles className="w-4 h-4" /> Inject Custom Self-Correction Memory Rule
              </h3>
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Source Phrase / Keyword / Pattern
                </label>
                <input
                  type="text"
                  placeholder="e.g. आप कैसे हैं or phrase pattern..."
                  value={newSource}
                  onChange={e => setNewSource(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Enforced Correct Santali Translation (Devanagari Only)
                </label>
                <input
                  type="text"
                  placeholder="e.g. चेकालेका मेनामा..."
                  value={newTarget}
                  onChange={e => setNewTarget(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-mono"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Linguistic Reason / Admin Note
              </label>
              <input
                type="text"
                placeholder="e.g. Correcting formal address verb ending for administrative compliance..."
                value={newReason}
                onChange={e => setNewReason(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="submit"
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs rounded-lg transition-colors shadow-md"
              >
                Save to Continual Harness
              </button>
            </div>
          </form>
        )}

        {/* Controls / Filter Bar */}
        <div className="p-4 bg-slate-900/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search harness memories & self-corrections..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/50"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setFilterType('all')}
              className={`px-3 py-1 rounded-lg transition-colors ${filterType === 'all' ? 'bg-cyan-500/20 text-cyan-300 font-medium' : 'text-slate-400 hover:text-white'}`}
            >
              All ({rules.length})
            </button>
            <button
              onClick={() => setFilterType('active')}
              className={`px-3 py-1 rounded-lg transition-colors ${filterType === 'active' ? 'bg-cyan-500/20 text-cyan-300 font-medium' : 'text-slate-400 hover:text-white'}`}
            >
              Active
            </button>
            <button
              onClick={() => setFilterType('learned')}
              className={`px-3 py-1 rounded-lg transition-colors ${filterType === 'learned' ? 'bg-cyan-500/20 text-cyan-300 font-medium' : 'text-slate-400 hover:text-white'}`}
            >
              Feedback Learned
            </button>
            <button
              onClick={() => setFilterType('override')}
              className={`px-3 py-1 rounded-lg transition-colors ${filterType === 'override' ? 'bg-cyan-500/20 text-cyan-300 font-medium' : 'text-slate-400 hover:text-white'}`}
            >
              Admin Overrides
            </button>
          </div>
        </div>

        {/* Rules List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {filteredRules.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <BrainCircuit className="w-12 h-12 mx-auto mb-3 opacity-30 text-cyan-400" />
              <p className="text-sm font-medium">No harness rules matched your query.</p>
              <p className="text-xs text-slate-600 mt-1">Try adding a new self-correction rule or clear search filters.</p>
            </div>
          ) : (
            filteredRules.map(rule => (
              <div
                key={rule.id}
                className={`p-4 rounded-xl border transition-all ${
                  rule.isActive
                    ? 'bg-slate-950/80 border-cyan-500/30 hover:border-cyan-500/60 shadow-lg shadow-cyan-950/20'
                    : 'bg-slate-950/30 border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 text-[10px] uppercase tracking-wider font-semibold rounded-md border ${
                      rule.feedbackType === 'admin_override'
                        ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                        : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                    }`}>
                      {rule.feedbackType || 'User Correction'}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      Source: {rule.createdBy}
                    </span>
                    <span className="text-[10px] text-slate-500 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                      Triggers: {rule.triggerCount}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleActive(rule.id)}
                      title={rule.isActive ? 'Deactivate Rule' : 'Activate Rule'}
                      className={`p-1.5 rounded-lg border transition-colors ${
                        rule.isActive
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30'
                          : 'bg-slate-800 text-slate-500 border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    {!rule.id.startsWith('default_') && (
                      <button
                        onClick={() => handleDeleteRule(rule.id)}
                        title="Delete Rule"
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-900/90 p-3 rounded-lg border border-slate-800/80 my-2">
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">Input Pattern / Source</span>
                    <p className="text-xs font-mono text-slate-200 bg-slate-950 p-2 rounded border border-slate-800">
                      {rule.sourcePhrase}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-cyan-400 block mb-0.5">Correct Santali Output (Devanagari)</span>
                    <p className="text-xs font-mono text-cyan-200 bg-slate-950 p-2 rounded border border-cyan-900/50">
                      {rule.targetCorrection}
                    </p>
                  </div>
                </div>

                <div className="text-xs text-slate-400 flex items-start gap-1.5 mt-2">
                  <BookOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                  <span><strong>Linguistic Reason:</strong> {rule.explanationOrReason}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Continual Harness automatically injects relevant self-correction memories into Gemini AI requests.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-xl transition-colors"
          >
            Close Inspector
          </button>
        </div>

      </div>
    </div>
  );
};
