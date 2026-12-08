import { Sparkles } from "lucide-react";

export default function Hero() {
  return (
    <>
      <section
        id="top"
        className="relative text-center pt-16 sm:pt-20 pb-4 sm:pb-6 px-4 sm:px-10 overflow-hidden"
      >
        {/* Background glows */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 50% 0%, rgba(200,241,53,0.07), transparent 70%), radial-gradient(ellipse 40% 30% at 80% 60%, rgba(46,245,196,0.05), transparent 60%), radial-gradient(ellipse 40% 30% at 20% 70%, rgba(240,114,48,0.05), transparent 60%)",
          }}
        />

        <div className="relative z-10">
          {/* Pill */}
          <div className="flex justify-center mb-5 reveal">
            <span
              className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[0.65rem] sm:text-xs font-semibold uppercase tracking-wider sm:tracking-widest text-center leading-snug"
              style={{
                background: "rgba(255,255,255,0.05)",
                border: "1px solid var(--bdr)",
                color: "var(--c-yellow)",
              }}
            >
              <Sparkles size={11} className="shrink-0" />
              <span>Consumption Modelling Solutions Quantifier</span>
            </span>
          </div>

          {/* Headline */}
          <h1 className="font-display text-[2rem] sm:text-[3.5rem] lg:text-[4.2rem] leading-[1.1] max-w-[900px] mx-auto mb-4 sm:mb-5 reveal reveal-d1">
            <span style={{ color: "var(--c-yellow)" }}>Solar.</span>
            <br />
            <span style={{ color: "var(--c-cyan)" }}>Is it worth</span>{" "}
            <span style={{ color: "var(--c-orange)" }}>it?</span>
          </h1>

          {/* Sub */}
          <p
            className="max-w-[600px] mx-auto text-base sm:text-xl leading-[1.7] mb-5 sm:mb-6 reveal reveal-d2 px-1"
            style={{ color: "#b8c8b8" }}
          >
            EnergyIQ models{" "}
            <em className="not-italic font-medium" style={{ color: "var(--c-cyan)" }}>
              140 solar system combinations
            </em>{" "}
            against your current household energy profile and applicable tariffs,
            taking into account any existing solar, in order to identify those
            solutions which will positively impact your bill to the greatest extent.
          </p>
        </div>
      </section>
    </>
  );
}
