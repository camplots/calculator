import { Upload, FlaskConical, Trophy } from "lucide-react";

const steps = [
  {
    icon: <Upload size={22} />,
    number: "01",
    title: "Upload Your Bill",
    desc: "Upload your electricity bill (PDF or image).",
    color: "var(--c-yellow)",
    bg: "rgba(200,241,53,0.1)",
    border: "rgba(200,241,53,0.2)",
  },
  {
    icon: <FlaskConical size={22} />,
    number: "02",
    title: "Analysis",
    desc: "We replicate and model your usage (ideally using Time of Use insight into energy consumption patterns and best avenues to maximise savings).",
    color: "var(--c-cyan)",
    bg: "rgba(46,245,196,0.1)",
    border: "rgba(46,245,196,0.2)",
  },
  {
    icon: <Trophy size={22} />,
    number: "03",
    title: "Solutions Ranking",
    desc: "System combinations are analysed and then ranked from the perspective of max savings/best ROI/fastest break-even etc.",
    color: "var(--c-orange)",
    bg: "rgba(240,114,48,0.1)",
    border: "rgba(240,114,48,0.2)",
  },
];

export default function HowItWorks() {
  return (
    <section
      id="how"
      className="pt-6 pb-10 sm:pt-8 sm:pb-14 px-4 sm:px-10"
      style={{ background: "linear-gradient(180deg, var(--bg) 0%, #0c110c 100%)" }}
    >
      <div className="max-w-[1020px] mx-auto">
        <span className="sec-label">How It Works</span>

        <div className="relative">
          {/* Connector line (desktop only) */}
          <div
            className="hidden md:block absolute pointer-events-none"
            style={{
              top: 26,
              left: "calc(16.66% + 14px)",
              right: "calc(16.66% + 14px)",
              height: 2,
              background: "linear-gradient(90deg, var(--c-yellow), var(--c-cyan), var(--c-orange))",
            }}
          />

          <div className="grid md:grid-cols-3 gap-6 md:gap-10">
            {steps.map((s, i) => (
              <div key={s.number} className="flex gap-4 md:flex-col md:gap-0">
                {/* Mobile vertical line connector */}
                <div className="flex flex-col items-center md:hidden">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 relative z-[1]"
                    style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.color }}
                  >
                    {s.icon}
                  </div>
                  {i < steps.length - 1 && (
                    <div className="w-px flex-1 mt-2" style={{ background: s.border, minHeight: 24 }} />
                  )}
                </div>

                {/* Desktop icon */}
                <div
                  className="hidden md:flex w-12 h-12 rounded-xl items-center justify-center mb-5 relative z-[1]"
                  style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.color }}
                >
                  {s.icon}
                </div>

                <div className="flex-1 pb-5 md:pb-0">
                  <div
                    className="text-xs font-bold tracking-[0.12em] uppercase mb-1"
                    style={{ color: s.color }}
                  >
                    Step {s.number}
                  </div>
                  <h3 className="font-display text-lg sm:text-xl md:text-2xl mb-2" style={{ color: s.color }}>
                    {s.title}
                  </h3>
                  <p className="text-sm sm:text-[0.95rem] leading-relaxed" style={{ color: "var(--text-2)" }}>
                    {s.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
