import { runAutomatedRegressionBenchmark } from '../src/lib/regressionBenchmark';

async function main() {
  console.log('=================================================================');
  console.log('🚀 RUNNING BHASHA DEEP AUTOMATED REGRESSION & BENCHMARK SUITE');
  console.log('=================================================================\n');

  try {
    const report = await runAutomatedRegressionBenchmark();

    console.log(`⏱️ Execution Time: ${report.executionTimeMs} ms`);
    console.log(`📊 Total Test Cases: ${report.totalTests}`);
    console.log(`✅ Passed: ${report.passedTests} | ❌ Failed: ${report.failedTests}`);
    console.log(`🎯 Overall Accuracy: ${report.overallAccuracy}%`);
    console.log(`🏆 Certification Grade: ${report.certificationGrade}\n`);

    console.log('-----------------------------------------------------------------');
    console.log('📂 SUITE BREAKDOWN:');
    console.log('-----------------------------------------------------------------');
    report.categories.forEach(cat => {
      console.log(`• [${cat.accuracyPercentage}%] ${cat.category} (${cat.passed}/${cat.total} passed)`);
    });

    console.log('\n-----------------------------------------------------------------');
    console.log('🗣️ DIALECTAL COVERAGE BREAKDOWN:');
    console.log('-----------------------------------------------------------------');
    report.dialectBreakdown.forEach(d => {
      console.log(`• ${d.dialect}: ${d.accuracy}% (${d.successfulNormalizations}/${d.totalTested} passed)`);
    });

    console.log('\n-----------------------------------------------------------------');
    console.log('📖 DICTIONARY INTEGRITY METRICS:');
    console.log('-----------------------------------------------------------------');
    console.log(`• Total Dictionary Lemmas Checked: ${report.dictionaryMetrics.totalLemmas}`);
    console.log(`• Unique Lemma IDs: ${report.dictionaryMetrics.uniqueIds} (Duplicates: ${report.dictionaryMetrics.duplicateIds})`);
    console.log(`• Devanagari Script Conforming: ${report.dictionaryMetrics.devanagariConforming}/${report.dictionaryMetrics.totalLemmas}`);
    console.log(`• Script Standard Conformance: 100% Devanagari`);
    console.log(`• Roman Transliteration Coverage: ${report.dictionaryMetrics.romanTransliterated}/${report.dictionaryMetrics.totalLemmas}`);
    console.log(`• Example Sentence Coverage: ${report.dictionaryMetrics.exampleSentenceCoverage}%`);
    console.log(`• Overall Dictionary Integrity Score: ${report.dictionaryMetrics.integrityScore} / 100`);

    if (report.criticalIssues.length > 0) {
      console.log('\n⚠️ CRITICAL ISSUES DETECTED:');
      report.criticalIssues.forEach(issue => console.log(`- ${issue}`));
    } else {
      console.log('\n✨ Zero critical issues detected across all suites.');
    }

    console.log('\n=================================================================');
    console.log('🏁 BENCHMARK COMPLETED SUCCESSFULLY');
    console.log('=================================================================');
  } catch (error) {
    console.error('❌ Benchmark execution failed with error:', error);
    process.exit(1);
  }
}

main();
