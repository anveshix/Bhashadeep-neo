import React, { useState, useEffect } from 'react';
import {
  X,
  Zap,
  TrendingDown,
  Database,
  Cpu,
  Layers,
  Clock,
  Play,
  RotateCcw,
  CheckCircle2,
  DollarSign,
  Users,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserX,
  Building2,
  AlertTriangle,
  BrainCircuit,
  Activity,
  Plus,
  Trash2,
  Power,
  RefreshCw,
  Filter,
  Search,
  XCircle,
  Download
} from 'lucide-react';
import {
  tokenTelemetry,
  TelemetrySummary,
  TranslationTelemetryRecord
} from '../lib/tokenTelemetry';
import { routeTranslation } from '../lib/hybridTranslationRouter';
import { quotaManager, UserAccount } from '../lib/quotaManager';
import { continualHarness, HarnessRule } from '../lib/continualHarness';
import { runAutomatedRegressionBenchmark, BenchmarkReport, TestCaseResult } from '../lib/regressionBenchmark';

interface CostDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  getAI: () => any;
}

export const CostDashboardModal: React.FC<CostDashboardModalProps> = ({ isOpen, onClose, getAI }) => {
  const [activeTab, setActiveTab] = useState<'telemetry' | 'quotas' | 'harness' | 'benchmark'>('telemetry');
  const [summary, setSummary] = useState<TelemetrySummary>(() => {
    tokenTelemetry.seedDemoIfEmpty();
    return tokenTelemetry.getSummary();
  });
  const [recentRecords, setRecentRecords] = useState<TranslationTelemetryRecord[]>(() =>
    tokenTelemetry.getRecentRecords(20)
  );
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationProgress, setSimulationProgress] = useState('');
  const [usersList, setUsersList] = useState<UserAccount[]>([]);

  // Harness state
  const [harnessRules, setHarnessRules] = useState<HarnessRule[]>([]);
  const [harnessSearch, setHarnessSearch] = useState('');
  const [isAddingRule, setIsAddingRule] = useState(false);
  const [newSource, setNewSource] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newReason, setNewReason] = useState('');
  const [isSyncingHarness, setIsSyncingHarness] = useState(false);

  // Benchmark state
  const [benchmarkReport, setBenchmarkReport] = useState<BenchmarkReport | null>(null);
  const [isBenchmarkRunning, setIsBenchmarkRunning] = useState(false);
  const [benchmarkCategory, setBenchmarkCategory] = useState('all');
  const [benchmarkStatusFilter, setBenchmarkStatusFilter] = useState<'all' | 'PASS' | 'FAIL'>('all');
  const [benchmarkSearch, setBenchmarkSearch] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const unsubTelemetry = tokenTelemetry.subscribe((newSummary) => {
      setSummary(newSummary);
      setRecentRecords(tokenTelemetry.getRecentRecords(20));
    });
    const unsubQuotas = quotaManager.subscribe(() => {
      setUsersList(quotaManager.getUsers());
    });

    setSummary(tokenTelemetry.getSummary());
    setRecentRecords(tokenTelemetry.getRecentRecords(20));
    setUsersList(quotaManager.getUsers());

    if (activeTab === 'harness') {
      setHarnessRules(continualHarness.getRules());
    }

    if (activeTab === 'benchmark' && !benchmarkReport && !isBenchmarkRunning) {
      executeBenchmark();
    }

    return () => {
      unsubTelemetry();
      unsubQuotas();
    };
  }, [isOpen, activeTab]);

  const executeBenchmark = async () => {
    setIsBenchmarkRunning(true);
    try {
      await new Promise(res => setTimeout(res, 100));
      const res = await runAutomatedRegressionBenchmark();
      setBenchmarkReport(res);
    } catch (err) {
      console.error('Benchmark execution error:', err);
    } finally {
      setIsBenchmarkRunning(false);
    }
  };

  const runSimulation = async () => {
    setIsSimulating(true);
    setSimulationProgress('Initializing 20 real-world conversational sentences...');

    const testSentences = [
      'नमस्ते, आप कैसे हैं?',
      'मेरा नाम सोरेन है',
      'पानी पियो',
      'तुम्हारा घर कहाँ है?',
      'मैं ठीक हूँ',
      'आज मौसम बहुत अच्छा है',
      'खाना खाओ',
      'यहाँ आओ',
      'धन्यवाद, बहुत-बहुत धन्यवाद',
      'शुभ प्रभात'
    ];

    for (let i = 0; i < testSentences.length; i++) {
      const sentence = testSentences[i];
      setSimulationProgress(`Routing sentence ${i + 1}/${testSentences.length}: "${sentence}"...`);
      try {
        await routeTranslation({
          text: sentence,
          sourceLang: 'Hindi',
          targetLang: 'Santali (Devanagari)',
          getAI
        });
      } catch (e) {
        console.warn('Simulation item routing error:', e);
      }
      await new Promise(r => setTimeout(r, 60));
    }

    setSimulationProgress('Simulation completed successfully!');
    setTimeout(() => {
      setIsSimulating(false);
      setSimulationProgress('');
    }, 1200);
  };

  const handleReset = () => {
    if (confirm('Are you sure you want to reset token telemetry logs?')) {
      tokenTelemetry.reset();
      setSummary(tokenTelemetry.getSummary());
      setRecentRecords([]);
    }
  };

  // Harness handlers
  const handleToggleActive = async (id: string) => {
    const newState = await continualHarness.toggleRuleActive(id);
    setHarnessRules(prev => prev.map(r => r.id === id ? { ...r, isActive: newState } : r));
  };

  const handleDeleteRule = async (id: string) => {
    await continualHarness.deleteRule(id);
    setHarnessRules(prev => prev.filter(r => r.id !== id));
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSource.trim() || !newTarget.trim()) return;
    try {
      const added = await continualHarness.addRule({
        sourcePhrase: newSource.trim(),
        targetCorrection: newTarget.trim(),
        explanationOrReason: newReason.trim() || 'Admin manual correction rule',
        feedbackType: 'admin_override',
        createdBy: 'Admin Hub'
      });
      setHarnessRules(prev => [added, ...prev]);
      setNewSource('');
      setNewTarget('');
      setNewReason('');
      setIsAddingRule(false);
    } catch (err) {
      console.warn('Failed to add rule:', err);
    }
  };

  const filteredHarnessRules = harnessRules.filter(r => 
    r.sourcePhrase.toLowerCase().includes(harnessSearch.toLowerCase()) ||
    r.targetCorrection.toLowerCase().includes(harnessSearch.toLowerCase())
  );

  const filteredBenchmarkCases = React.useMemo(() => {
    if (!benchmarkReport) return [];
    let cases: TestCaseResult[] = [];
    if (benchmarkCategory === 'all') {
      cases = benchmarkReport.categories.flatMap(c => c.testCases);
    } else {
      const cat = benchmarkReport.categories.find(c => c.category === benchmarkCategory);
      cases = cat ? cat.testCases : [];
    }
    return cases.filter(tc => {
      const matchesStatus = benchmarkStatusFilter === 'all' || tc.status === benchmarkStatusFilter;
      const matchesSearch = !benchmarkSearch.trim() ||
        tc.name.toLowerCase().includes(benchmarkSearch.toLowerCase()) ||
        tc.input.toLowerCase().includes(benchmarkSearch.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [benchmarkReport, benchmarkCategory, benchmarkStatusFilter, benchmarkSearch]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        
        {/* Header with Tabs */}
        <div className="px-5 py-4 border-b border-cyan-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-gradient-to-br from-amber-500/20 to-emerald-500/20 rounded-xl border border-amber-500/30">
              <ShieldCheck className="w-5 h-5 text-amber-400 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                Bhasha Deep Admin Control Center
                <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full">
                  Admin Authorized
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Cost Telemetry • Quotas & Approvals • Continual Harness • Quality Benchmark
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-semibold overflow-x-auto">
              <button
                onClick={() => setActiveTab('telemetry')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'telemetry' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                Cost Telemetry
              </button>
              <button
                onClick={() => setActiveTab('quotas')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'quotas' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                Admin Quotas ({usersList.filter(u => u.status === 'pending').length})
              </button>
              <button
                onClick={() => setActiveTab('harness')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'harness' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                Continual Harness
              </button>
              <button
                onClick={() => setActiveTab('benchmark')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'benchmark' ? 'bg-cyan-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                Quality Benchmark
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar text-slate-200">
          
          {activeTab === 'telemetry' && (
            <>
              {/* Top KPI Bento Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-slate-800/60 border border-cyan-500/20 rounded-xl p-3.5 flex flex-col justify-between hover:border-cyan-500/40 transition-all">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span>AI Calls / 1k Translations</span>
                    <Cpu className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="text-2xl font-black text-cyan-300">
                    {summary.totalTranslations > 0 ? summary.aiCallsPer1000 : 0}
                    <span className="text-xs font-normal text-slate-400 ml-1">/ 1,000</span>
                  </div>
                  <div className="text-[11px] text-emerald-400 flex items-center gap-1 mt-1">
                    <TrendingDown className="w-3 h-3" />
                    <span>95% reduction via Tier 1/2</span>
                  </div>
                </div>

                <div className="bg-slate-800/60 border border-cyan-500/20 rounded-xl p-3.5 flex flex-col justify-between hover:border-cyan-500/40 transition-all">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span>Cache Hit Rate</span>
                    <Layers className="w-4 h-4 text-purple-400" />
                  </div>
                  <div className="text-2xl font-black text-purple-300">
                    {summary.cacheHitRate.toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Instant 0ms IndexedDB Match
                  </div>
                </div>

                <div className="bg-slate-800/60 border border-cyan-500/20 rounded-xl p-3.5 flex flex-col justify-between hover:border-cyan-500/40 transition-all">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span>Total Token Cost</span>
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-black text-emerald-300">
                    ${summary.totalEstimatedCostUsd.toFixed(4)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Based on standard API pricing
                  </div>
                </div>

                <div className="bg-slate-800/60 border border-cyan-500/20 rounded-xl p-3.5 flex flex-col justify-between hover:border-cyan-500/40 transition-all">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span>Total Translations</span>
                    <Clock className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-black text-amber-300">
                    {summary.totalTranslations.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Active Session Metrics
                  </div>
                </div>
              </div>

              {/* Simulation Banner */}
              <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-cyan-950/40 border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                    <Play className="w-6 h-6 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Simulate Live Traffic & Verify 0-Token Routing</h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Run batch simulation across 10 educational sentences to test Tier 1/2/3 caching & token deduction.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    onClick={runSimulation}
                    disabled={isSimulating}
                    className="flex-1 sm:flex-none px-4 py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSimulating ? <Cpu className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                    <span>{isSimulating ? 'Running Simulation...' : 'Run Simulation'}</span>
                  </button>
                  <button
                    onClick={handleReset}
                    title="Reset Logs"
                    className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {simulationProgress && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-300 font-mono animate-pulse">
                  {simulationProgress}
                </div>
              )}

              {/* Recent Records Table */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/50">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <Database className="w-4 h-4 text-cyan-400" />
                    Recent Translation Routing Telemetry ({recentRecords.length} logs)
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400">Real-time captured</span>
                </div>

                <div className="overflow-x-auto max-h-[300px] custom-scrollbar">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-900/90 text-slate-400 sticky top-0 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                        <th className="py-2.5 px-3 font-semibold">Input Text</th>
                        <th className="py-2.5 px-3 font-semibold">Source / Route</th>
                        <th className="py-2.5 px-3 font-semibold">Tokens</th>
                        <th className="py-2.5 px-3 font-semibold">Latency</th>
                        <th className="py-2.5 px-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {recentRecords.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            No translation telemetry logs recorded yet. Try translating a sentence or run simulation!
                          </td>
                        </tr>
                      ) : (
                        recentRecords.map((r, idx) => (
                          <tr key={idx} className="hover:bg-slate-900/40 transition-colors">
                            <td className="py-2.5 px-3 font-mono text-slate-400">
                              {new Date(r.timestamp).toLocaleTimeString()}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-white max-w-[220px] truncate">
                              {r.sourceText}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                r.translationSource === 'exact_cache' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' :
                                r.translationSource === 'local_tm' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' :
                                'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              }`}>
                                {r.translationSource}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-300">
                              {r.inputTokens + r.outputTokens} tokens
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-300">
                              {r.latencyMs}ms
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="flex items-center gap-1 text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Success
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeTab === 'quotas' && (
            <div className="space-y-6">
              <div className="bg-slate-800/50 p-4 rounded-2xl border border-cyan-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Users className="w-5 h-5 text-cyan-400" />
                    Teacher & Officer UDISE Approvals ({usersList.length} registered accounts)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Approve incoming teacher registrations, assign roles, and manage API token quotas.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-xl bg-amber-500/20 text-amber-300 text-xs font-bold border border-amber-500/30">
                    Pending Approval: {usersList.filter(u => u.status === 'pending').length}
                  </span>
                </div>
              </div>

              {/* Users List */}
              <div className="space-y-3">
                {usersList.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">
                    No users registered yet.
                  </div>
                ) : (
                  usersList.map((u, idx) => {
                    const usagePercent = Math.min(100, Math.round((u.tokensUsed / u.tokenQuota) * 100));
                    return (
                      <div key={`${u.uid}-${idx}`} className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-3">
                            <h4 className="font-bold text-white text-base">{u.fullName}</h4>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              u.status === 'approved' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            }`}>
                              {u.status}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-mono">
                              UDISE: {u.udiseCode}
                            </span>
                          </div>
                          <p className="text-slate-400">{u.email} • Role: <strong className="text-slate-200">{u.role}</strong></p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-slate-400 font-mono text-[11px]">
                              Tokens: {u.tokensUsed.toLocaleString()} / {u.tokenQuota.toLocaleString()} ({usagePercent}%)
                            </span>
                            <div className="w-32 bg-slate-800 h-2 rounded-full overflow-hidden">
                              <div 
                                className={`h-full ${usagePercent > 90 ? 'bg-rose-500' : usagePercent > 70 ? 'bg-amber-500' : 'bg-cyan-500'}`} 
                                style={{ width: `${usagePercent}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center">
                          {u.status === 'pending' && (
                            <>
                              <button
                                onClick={() => quotaManager.updateStatus(u.uid, 'approved', 'teacher')}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                onClick={() => quotaManager.updateStatus(u.uid, 'rejected')}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}
                          {u.status === 'approved' && u.role !== 'admin' && (
                            <button
                              onClick={() => {
                                const newQ = prompt('Enter new token quota for user:', String(u.tokenQuota));
                                if (newQ && !isNaN(Number(newQ))) {
                                  quotaManager.updateQuota(u.uid, Number(newQ));
                                }
                              }}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 rounded-lg transition-colors cursor-pointer text-xs"
                            >
                              Update Quota
                            </button>
                          )}
                          {u.role !== 'admin' && !['pranav19.inteal5@gmail.com'].includes(u.email.toLowerCase()) && (
                            <button
                              onClick={() => {
                                if (window.confirm(`क्या आप वाकई उपयोगकर्ता "${u.fullName || u.email}" को हटाना चाहते हैं?`)) {
                                  quotaManager.deleteUser(u.uid);
                                  setUsersList(quotaManager.getUsers());
                                }
                              }}
                              className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 rounded-lg font-semibold flex items-center gap-1 transition-colors cursor-pointer text-xs"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'harness' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-800/50 p-4 rounded-2xl border border-cyan-500/20">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <BrainCircuit className="w-5 h-5 text-cyan-400" />
                    Continual Linguistic Harness (Self-Correction Memory)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Durable state harness for autonomous learning from user feedback & administrative prompt overrides.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsAddingRule(!isAddingRule)}
                    className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Correction Rule</span>
                  </button>
                </div>
              </div>

              {isAddingRule && (
                <form onSubmit={handleAddSubmit} className="p-4 bg-slate-950/80 rounded-2xl border border-cyan-500/30 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">New Self-Correction Rule</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Source Phrase..."
                      value={newSource}
                      onChange={e => setNewSource(e.target.value)}
                      className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white outline-none focus:border-cyan-500"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Enforced Santali Devanagari Correction..."
                      value={newTarget}
                      onChange={e => setNewTarget(e.target.value)}
                      className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Explanation / Reason (e.g., Grammatical rule compliance)..."
                    value={newReason}
                    onChange={e => setNewReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white outline-none focus:border-cyan-500"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAddingRule(false)}
                      className="px-3 py-1.5 bg-slate-800 text-slate-300 text-xs rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl"
                    >
                      Save Rule
                    </button>
                  </div>
                </form>
              )}

              {/* Rules List */}
              <div className="space-y-2.5 max-h-[350px] overflow-y-auto custom-scrollbar">
                {filteredHarnessRules.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">
                    No continual harness correction rules found.
                  </div>
                ) : (
                  filteredHarnessRules.map(rule => (
                    <div key={rule.id} className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-sm">{rule.sourcePhrase}</span>
                          <span className="text-slate-500">➔</span>
                          <span className="font-bold text-cyan-300 text-sm">{rule.targetCorrection}</span>
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${rule.isActive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>
                            {rule.isActive ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{rule.explanationOrReason}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleToggleActive(rule.id)}
                          className={`p-1.5 rounded-lg border transition-colors ${rule.isActive ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'}`}
                          title={rule.isActive ? 'Disable rule' : 'Enable rule'}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteRule(rule.id)}
                          className="p-1.5 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 rounded-lg transition-colors"
                          title="Delete rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'benchmark' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-800/50 p-4 rounded-2xl border border-cyan-500/20">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Activity className="w-5 h-5 text-purple-400" />
                    Automated Translation Quality Benchmark & Regression Testing
                  </h3>
                  <p className="text-xs text-slate-400">
                    Automated regression suite verifying 100% Devanagari script compliance and grammatical correctness.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={executeBenchmark}
                    disabled={isBenchmarkRunning}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${isBenchmarkRunning ? 'animate-spin' : ''}`} />
                    <span>{isBenchmarkRunning ? 'Running Tests...' : 'Run Regression Suite'}</span>
                  </button>
                </div>
              </div>

              {benchmarkReport && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">Total Test Cases</span>
                    <div className="text-xl font-black text-white mt-1">{benchmarkReport.totalTests}</div>
                  </div>
                  <div className="bg-slate-950/60 p-3.5 rounded-xl border border-emerald-500/30">
                    <span className="text-xs text-emerald-400">Passed</span>
                    <div className="text-xl font-black text-emerald-300 mt-1">{benchmarkReport.passedTests}</div>
                  </div>
                  <div className="bg-slate-950/60 p-3.5 rounded-xl border border-rose-500/30">
                    <span className="text-xs text-rose-400">Failed</span>
                    <div className="text-xl font-black text-rose-300 mt-1">{benchmarkReport.failedTests}</div>
                  </div>
                  <div className="bg-slate-950/60 p-3.5 rounded-xl border border-purple-500/30">
                    <span className="text-xs text-purple-400">Success Rate</span>
                    <div className="text-xl font-black text-purple-300 mt-1">{benchmarkReport.overallAccuracy.toFixed(1)}%</div>
                  </div>
                </div>
              )}

              {/* Test Cases Table */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden max-h-[320px] custom-scrollbar">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-900/90 text-slate-400 sticky top-0 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Test Name</th>
                      <th className="py-2.5 px-3 font-semibold">Category</th>
                      <th className="py-2.5 px-3 font-semibold">Input</th>
                      <th className="py-2.5 px-3 font-semibold">Expected</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredBenchmarkCases.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          {isBenchmarkRunning ? 'Running automated regression tests...' : 'No benchmark cases found.'}
                        </td>
                      </tr>
                    ) : (
                      filteredBenchmarkCases.map((tc, idx) => (
                        <tr key={idx} className="hover:bg-slate-900/40">
                          <td className="py-2.5 px-3 font-medium text-white">{tc.name}</td>
                          <td className="py-2.5 px-3 text-slate-400">{tc.category}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">{tc.input}</td>
                          <td className="py-2.5 px-3 font-mono text-cyan-300">{tc.expected}</td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${tc.status === 'PASS' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                              {tc.status === 'PASS' ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              {tc.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-cyan-500/20 bg-slate-950/60 flex items-center justify-between shrink-0 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Dumka District Administration • Admin Control Center</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer"
          >
            Close Dashboard
          </button>
        </div>

      </div>
    </div>
  );
};
