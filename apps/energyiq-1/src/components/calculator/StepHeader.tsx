import { Check } from 'lucide-react';
import { STEP_LABELS } from './CalculatorTypes';
import { Link } from 'react-router-dom';

interface StepHeaderProps {
  currentStep: number;
}

export default function StepHeader({ currentStep }: StepHeaderProps) {
  return (
    <div className="w-full border-b border-border">
      {/* Logo bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/40">
        <Link to="/" className="flex items-center">
          <img
            src="https://images.fillout.com/orgid-875502/flowpublicid-dkgbvv8e9n/widgetid-default/3sNKfRtjMsUpKHZYB72N4X/pasted-image-1778965657665-zsyobecf.png"
            alt="EnergyIQ"
            className="h-7 w-auto"
          />
        </Link>
        <span className="text-xs text-muted-foreground">
          Step {currentStep} of 6
        </span>
      </div>

      {/* Mobile: compact step indicator */}
      <div className="sm:hidden px-4 py-3">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold text-white">{STEP_LABELS[currentStep - 1]}</p>
          <span className="text-xs font-mono" style={{ color: 'var(--c-cyan)' }}>
            {currentStep}/6
          </span>
        </div>
        <div className="flex gap-1.5">
          {STEP_LABELS.map((_, idx) => {
            const step = idx + 1;
            const isComplete = currentStep > step;
            const isActive = currentStep === step;
            return (
              <div
                key={step}
                className="h-1.5 flex-1 rounded-full transition-all"
                style={{
                  background: isActive
                    ? 'var(--c-cyan)'
                    : isComplete
                    ? 'var(--c-yellow)'
                    : 'rgba(255,255,255,0.1)',
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Desktop: full step indicator */}
      <div className="hidden sm:block px-4 py-4">
        <div className="flex items-center max-w-2xl mx-auto">
          {STEP_LABELS.map((label, idx) => {
            const step = idx + 1;
            const isComplete = currentStep > step;
            const isActive = currentStep === step;
            return (
              <div key={step} className="flex items-center flex-1">
                <div className="flex flex-col items-center gap-1.5 flex-shrink-0">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all"
                    style={{
                      borderColor: isActive
                        ? 'var(--c-cyan)'
                        : isComplete
                        ? 'var(--c-yellow)'
                        : 'rgba(255,255,255,0.12)',
                      background: isActive
                        ? 'rgba(0,240,255,0.12)'
                        : isComplete
                        ? 'rgba(226,255,49,0.08)'
                        : 'transparent',
                      color: isActive
                        ? 'var(--c-cyan)'
                        : isComplete
                        ? 'var(--c-yellow)'
                        : 'rgba(255,255,255,0.25)',
                    }}
                  >
                    {isComplete ? <Check size={13} /> : step}
                  </div>
                  <span
                    className="text-[10px] font-medium whitespace-nowrap"
                    style={{
                      color: isActive
                        ? 'var(--c-cyan)'
                        : isComplete
                        ? 'rgba(255,255,255,0.6)'
                        : 'rgba(255,255,255,0.25)',
                    }}
                  >
                    {label}
                  </span>
                </div>
                {idx < STEP_LABELS.length - 1 && (
                  <div
                    className="flex-1 h-px mx-2"
                    style={{
                      background: isComplete
                        ? 'rgba(226,255,49,0.3)'
                        : 'rgba(255,255,255,0.08)',
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
