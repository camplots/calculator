import { useState } from 'react';
import { ArrowLeft, ArrowRight, Zap, BarChart3, Target } from 'lucide-react';
import StepHeader from '@/components/calculator/StepHeader';
import Step1Bill from '@/components/calculator/Step1Bill';
import Step2Tariff from '@/components/calculator/Step2Tariff';
import Step3Consumption from '@/components/calculator/Step3Consumption';
import Step4Preview from '@/components/calculator/Step4Preview';
import Step5Results from '@/components/calculator/Step5Results';
import Step6Scenarios from '@/components/calculator/Step6Scenarios';
import {
  CalculatorState,
  DEFAULT_BILL,
  DEFAULT_TARIFF,
  DEFAULT_CONSUMPTION,
} from '@/components/calculator/CalculatorTypes';

const CTA_IMAGE = 'https://images.fillout.com/orgid-875502/flowpublicid-dkgbvv8e9n/widgetid-default/bNL5vEtE6qxCWNQq6RxiaW/pasted-image-1778964017445-xufb682p.png';

const TOTAL_SOLUTION_PAGES = 3;

const SOLUTION_PAGE_LABELS = [
  'Current Plan',
  'SmartShift',
  'Full Comparison',
];

function WelcomeBanner() {
  return (
    <div className="mb-8 rounded-2xl overflow-hidden"
      style={{ background: 'linear-gradient(135deg, rgba(226,255,49,0.06) 0%, rgba(0,240,255,0.04) 50%, rgba(255,94,0,0.04) 100%)', border: '1px solid rgba(226,255,49,0.15)' }}>
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(226,255,49,0.15)', border: '1px solid rgba(226,255,49,0.25)' }}>
            <Zap size={16} style={{ color: 'var(--c-yellow)' }} />
          </div>
          <h2 className="text-lg font-bold text-white">Advanced Energy Analysis</h2>
        </div>
        <p className="text-sm leading-relaxed mb-4" style={{ color: 'var(--text-2)' }}>
          This calculator models <span className="font-semibold text-white">hundreds of solar & battery combinations</span> against
          your actual tariffs, usage patterns, and existing systems — then ranks every solution specific to your household.
        </p>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { icon: <BarChart3 size={14} />, label: '250+ combos', sub: 'Compared', color: 'var(--c-yellow)' },
            { icon: <Target size={14} />, label: 'Your tariff', sub: 'Modelled', color: 'var(--c-cyan)' },
            { icon: <Zap size={14} />, label: 'Ranked', sub: 'For you', color: 'var(--c-orange)' },
          ].map((item, i) => (
            <div key={i} className="flex flex-col items-center text-center p-2.5 sm:p-3 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <span style={{ color: item.color }}>{item.icon}</span>
              <span className="text-xs font-bold mt-1.5 text-white">{item.label}</span>
              <span className="text-[10px]" style={{ color: 'var(--text-2)' }}>{item.sub}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function CalculatorPage() {
  const [step, setStep] = useState(1);
  const [solutionPage, setSolutionPage] = useState(1);
  const [showSplash, setShowSplash] = useState(false);
  const [state, setState] = useState<CalculatorState>({
    bill: DEFAULT_BILL,
    tariff: DEFAULT_TARIFF,
    consumption: DEFAULT_CONSUMPTION,
  });

  const isOnSolutions = step === 6;

  const goNext = () => {
    if (isOnSolutions) {
      if (solutionPage < TOTAL_SOLUTION_PAGES) setSolutionPage(p => p + 1);
    } else if (step < 6) {
      if (step === 5) {
        setSolutionPage(1);
        setShowSplash(true);
        setTimeout(() => {
          setShowSplash(false);
          setStep(6);
        }, 3000);
      } else {
        setStep(s => s + 1);
      }
    }
  };

  const goBack = () => {
    if (isOnSolutions) {
      if (solutionPage > 1) {
        setSolutionPage(p => p - 1);
      } else {
        setStep(5);
      }
    } else if (step > 1) {
      setStep(s => s - 1);
    }
  };

  const canGoBack = step > 1 || (isOnSolutions && solutionPage > 1);
  const showContinue = isOnSolutions ? solutionPage < TOTAL_SOLUTION_PAGES : (step < 6 && step !== 5);
  const showExport = isOnSolutions && solutionPage === TOTAL_SOLUTION_PAGES;

  const renderStep = () => {
    switch (step) {
      case 1: return <Step1Bill
          data={state.bill}
          onChange={bill => setState(s => ({ ...s, bill }))}
          onTariffExtracted={tariff => setState(s => ({ ...s, tariff: { ...s.tariff, ...tariff } }))}
          onConsumptionExtracted={consumption => setState(s => ({ ...s, consumption: { ...s.consumption, ...consumption } }))}
        />;
      case 2: return <Step2Tariff data={state.tariff} onChange={tariff => setState(s => ({ ...s, tariff }))} />;
      case 3: return <Step3Consumption data={state.consumption} onChange={consumption => setState(s => ({ ...s, consumption }))} tariff={state.tariff} />;
      case 4: return <Step4Preview tariff={state.tariff} consumption={state.consumption} />;
      case 5: return <Step5Results tariff={state.tariff} consumption={state.consumption} name={state.bill.name} onNext={goNext} />;
      case 6: return <Step6Scenarios tariff={state.tariff} consumption={state.consumption} name={state.bill.name} solutionPage={solutionPage} />;
      default: return null;
    }
  };

  if (showSplash) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden font-calc"
        style={{ background: '#050505' }}>
        <div className="absolute inset-0">
          <img
            src={CTA_IMAGE}
            alt="Bold Electrical Group"
            className="w-full h-full object-cover"
            style={{ opacity: 0.85 }}
          />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(5,5,5,0.2) 0%, rgba(5,5,5,0.55) 100%)' }} />
        </div>
        <div className="relative z-10 flex flex-col items-center gap-6 px-6 text-center">
          <div className="flex items-center gap-3">
            <svg className="animate-spin" width="28" height="28" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="rgba(226,255,49,0.25)" strokeWidth="3" />
              <path d="M12 2a10 10 0 0 1 10 10" stroke="#e2ff31" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <span className="text-lg font-bold tracking-wide" style={{ color: '#e2ff31' }}>
              Calculating your solutions…
            </span>
          </div>
          <div className="flex gap-2">
            {[0, 1, 2, 3, 4].map(i => (
              <div
                key={i}
                className="w-2 h-2 rounded-full"
                style={{
                  background: '#e2ff31',
                  animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
                  opacity: 0.7,
                }}
              />
            ))}
          </div>
        </div>
        <style>{`
          @keyframes pulse {
            0%, 100% { transform: scale(0.7); opacity: 0.3; }
            50% { transform: scale(1.2); opacity: 1; }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-calc" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <StepHeader currentStep={step} />

      {/* Solution sub-page indicator */}
      {isOnSolutions && (
        <div className="border-b" style={{ borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.015)' }}>
          <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 sm:gap-3">
              {SOLUTION_PAGE_LABELS.map((label, i) => {
                const pg = i + 1;
                const isActive = solutionPage === pg;
                const isDone = solutionPage > pg;
                return (
                  <div key={pg} className="flex items-center gap-1.5 sm:gap-2">
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <div className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold transition-all"
                        style={{
                          background: isActive ? 'var(--c-cyan)' : isDone ? 'rgba(226,255,49,0.15)' : 'rgba(255,255,255,0.06)',
                          color: isActive ? '#050505' : isDone ? 'var(--c-yellow)' : 'rgba(255,255,255,0.25)',
                        }}>
                        {isDone ? '✓' : pg}
                      </div>
                      <span className="text-[11px] font-medium hidden sm:block transition-all"
                        style={{ color: isActive ? 'var(--c-cyan)' : isDone ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.25)' }}>
                        {label}
                      </span>
                    </div>
                    {i < SOLUTION_PAGE_LABELS.length - 1 && (
                      <div className="w-3 sm:w-4 h-px" style={{ background: isDone ? 'rgba(226,255,49,0.3)' : 'rgba(255,255,255,0.08)' }} />
                    )}
                  </div>
                );
              })}
            </div>
            <span className="text-[11px] font-medium" style={{ color: 'rgba(255,255,255,0.3)' }}>
              {solutionPage} of {TOTAL_SOLUTION_PAGES}
            </span>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8">
          {step === 1 && <WelcomeBanner />}
          {renderStep()}
        </div>
      </div>

      {/* Bottom navigation */}
      <div className="sticky bottom-0 border-t"
        style={{ background: 'rgba(5,5,5,0.96)', borderColor: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(16px)' }}>
        {/* Step 5 CTA - integrated into bottom bar */}
        {step === 5 && (
          <div className="px-4 pt-3 pb-1">
            <div className="max-w-2xl mx-auto">
              <button onClick={goNext}
                className="w-full flex items-center justify-center gap-3 py-3.5 rounded-2xl text-base font-bold transition-all duration-200"
                style={{
                  background: 'var(--c-yellow)',
                  color: '#050505',
                  boxShadow: '0 0 0 1px rgba(226,255,49,0.3), 0 8px 32px rgba(226,255,49,0.25)',
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 0 0 2px rgba(226,255,49,0.6), 0 12px 48px rgba(226,255,49,0.4)';
                  (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1.01)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 0 0 1px rgba(226,255,49,0.3), 0 8px 32px rgba(226,255,49,0.25)';
                  (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)';
                }}>
                View My Solar Solutions <ArrowRight size={18} />
              </button>
            </div>
          </div>
        )}

        <div className="max-w-2xl mx-auto px-4 py-3 sm:py-4 flex items-center justify-between">
          <button onClick={goBack} disabled={!canGoBack}
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 sm:py-3 rounded-full text-sm font-semibold transition-all disabled:opacity-30"
            style={{ background: canGoBack ? 'rgba(255,255,255,0.08)' : 'transparent', color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <ArrowLeft size={15} /> <span className="hidden sm:inline">Previous</span><span className="sm:hidden">Back</span>
          </button>

          <span className="text-xs sm:text-sm font-medium" style={{ color: 'var(--text-2)' }}>
            {isOnSolutions ? `${solutionPage}/${TOTAL_SOLUTION_PAGES}` : `${step}/6`}
          </span>

          {showContinue && (
            <button onClick={goNext}
              className="flex items-center gap-1.5 sm:gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-full text-sm font-bold transition-all"
              style={{ background: 'var(--c-yellow)', color: '#050505' }}>
              {isOnSolutions ? (
                <>Next <ArrowRight size={15} /></>
              ) : (
                <>Continue <ArrowRight size={15} /></>
              )}
            </button>
          )}

          {step === 5 && <div className="w-[80px] sm:w-[120px]" />}

          {showExport && (
            <button onClick={() => window.print()}
              className="flex items-center gap-1.5 sm:gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-full text-sm font-bold transition-all"
              style={{ background: 'var(--c-cyan)', color: '#050505' }}>
              <span className="hidden sm:inline">Export Report</span><span className="sm:hidden">Export</span> <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
