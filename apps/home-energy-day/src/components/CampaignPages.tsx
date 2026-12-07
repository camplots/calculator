import { useEffect } from 'react';
import { ArrowRight, BatteryCharging, Check, Clock3, FileText, LineChart, ShieldCheck, Sun, Zap } from 'lucide-react';

type CampaignKey = 'core' | 'battery' | 'brisbane';
type Campaign = {
  path: string;
  nav: string;
  description: string;
  eyebrow: string;
  title: string;
  intro: string;
  audience: string;
  promise: string;
  features: { icon: typeof Sun; title: string; copy: string }[];
  steps: { title: string; copy: string }[];
  truth: string;
};

const campaigns: Record<CampaignKey, Campaign> = {
  core: {
    path: '/solar-battery-calculator', nav: 'Solar + battery', description: 'Compare solar and battery options using the rates and usage on your electricity bill. Explore a modelled day and a tailored system shortlist.', eyebrow: 'A clearer way to choose',
    title: 'Stop guessing your solar & battery size. Let your electricity bill do the math.',
    intro: 'Upload a recent bill and compare solar and battery combinations against your real usage and tariff rates—not a rough postcode average.',
    audience: 'For homeowners who want a practical recommendation, not another page of solar jargon.',
    promise: 'One bill in. A clear shortlist out.',
    features: [
      { icon: FileText, title: 'Your actual bill', copy: 'Use the usage, time-of-use prices, supply charge and feed-in rate shown on your bill.' },
      { icon: Clock3, title: 'A 24-hour view', copy: 'See how a system is modelled across the day, including solar charging and evening use.' },
      { icon: LineChart, title: 'A useful shortlist', copy: 'Compare leading system combinations with estimated savings, payback and return.' },
    ],
    steps: [
      { title: 'Upload your bill', copy: 'Add a recent electricity bill, or enter the figures yourself.' },
      { title: 'Review your energy profile', copy: 'Check the figures and see the household profile built from your bill.' },
      { title: 'Compare your options', copy: 'Explore the systems that best fit your usage and tariff.' },
    ],
    truth: 'The model uses the figures you provide; results are estimates, not a quote or a guarantee. Weather, roof conditions, equipment, tariffs and household behaviour affect real-world results.',
  },
  battery: {
    path: '/add-a-battery', nav: 'Add a battery', description: 'Already have solar? Compare battery sizes, evening coverage and estimated payback using your current bill, solar exports and tariff details.', eyebrow: 'Already have solar?',
    title: 'Feed-in tariffs are dropping. Find out if a battery could pay off for your home.',
    intro: 'See what adding storage may change using your existing solar, current electricity rates and evening usage—not a generic battery payback calculator.',
    audience: 'For solar owners weighing up whether storing more of their own energy makes sense.',
    promise: 'Measure the battery’s extra value—not your solar system all over again.',
    features: [
      { icon: BatteryCharging, title: 'Right-size the battery', copy: 'Compare battery sizes against your household’s modelled evening demand and available solar.' },
      { icon: Zap, title: 'See peak-period coverage', copy: 'Explore how much evening grid use a battery may replace under the bill rates you enter.' },
      { icon: LineChart, title: 'Focus on marginal payback', copy: 'Separate estimated battery savings from the value of the solar you already own.' },
    ],
    steps: [
      { title: 'Add your current bill', copy: 'Upload a recent bill or enter your usage, solar exports and tariff details.' },
      { title: 'Model the day', copy: 'Compare how candidate batteries may charge and support your evening use.' },
      { title: 'Compare battery matches', copy: 'Review estimated coverage, payback and system options side by side.' },
    ],
    truth: 'Battery value depends on your actual rates, usage, solar exports, equipment and installation cost. The results are estimates to help you compare—not a quote or a guarantee.',
  },
  brisbane: {
    path: '/brisbane-solar-battery', nav: 'Brisbane guide', description: 'Explore solar and battery options for Brisbane using your bill details, seasonal solar assumptions and a transparent daily energy model.', eyebrow: 'Made for Brisbane bills',
    title: 'Compare solar and battery options using your Brisbane home’s real energy picture.',
    intro: 'Your tariff, solar exports and evening use matter. Start with your bill, then explore a Brisbane-focused daily energy model and a shortlist built around your inputs.',
    audience: 'For South East Queensland households looking beyond broad postcode-average estimates.',
    promise: 'Local context. Your numbers. A transparent estimate.',
    features: [
      { icon: FileText, title: 'Use the rates on your bill', copy: 'Bring in the import prices, supply charge and feed-in tariff that apply to your home.' },
      { icon: Sun, title: 'Account for seasonal solar', copy: 'Compare options with Brisbane seasonal solar assumptions and your household profile.' },
      { icon: ShieldCheck, title: 'Understand the estimate', copy: 'See what the model assumes and where real weather, roofs and habits can change results.' },
    ],
    steps: [
      { title: 'Start with your bill', copy: 'Upload a recent electricity bill or enter the figures manually.' },
      { title: 'Check the profile', copy: 'Review the household use and tariff details used in the comparison.' },
      { title: 'Explore your shortlist', copy: 'Compare candidate solar and battery combinations, then inspect a modelled day.' },
    ],
    truth: 'The day view is a model, not measured smart-meter data. Generation and savings vary with weather, roof conditions, equipment, tariffs and household behaviour.',
  },
};

const plannerUrl = '/';
const manualUrl = '/?entry=manual';

function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b-[3px] border-[#13204b] bg-[#fff7d1]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <a href={plannerUrl} className="font-display text-2xl uppercase tracking-wide text-[#13204b]" aria-label="Watts Better home">Watts Better<span className="text-[#ff7a2f]">.</span></a>
        <nav aria-label="Campaign pages" className="flex max-w-[70vw] items-center gap-2 overflow-x-auto sm:max-w-none sm:gap-3">
          {Object.entries(campaigns).map(([key, item]) => <a key={key} href={item.path} className="whitespace-nowrap rounded-full border-2 border-[#13204b]/20 px-3 py-1.5 text-xs font-extrabold text-[#13204b] transition hover:border-[#13204b] hover:bg-white sm:text-sm">{item.nav}</a>)}
          <a href={plannerUrl} className="hidden whitespace-nowrap rounded-full border-2 border-[#13204b] bg-[#ffc93c] px-3 py-1.5 text-xs font-extrabold text-[#13204b] sm:inline-flex sm:text-sm">Open planner <ArrowRight className="ml-1 h-4 w-4" /></a>
        </nav>
      </div>
    </header>
  );
}

function PrimaryAction({ label = 'Upload your bill for a free report' }: { label?: string }) {
  return <a href={plannerUrl} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-[3px] border-[#13204b] bg-[#ff7a2f] px-6 py-3 text-center font-extrabold text-[#13204b] shadow-[4px_4px_0_#13204b] transition hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#13204b] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#13204b]">{label}<ArrowRight className="h-5 w-5 shrink-0" /></a>;
}

function DayIllustration({ title }: { title: string }) {
  const heights = [22, 28, 44, 68, 86, 74, 53, 33, 21, 16, 25, 47, 70, 84, 66, 42, 26, 18];
  return (
    <div className="relative overflow-hidden rounded-[2rem] border-[3px] border-[#13204b] bg-white p-5 shadow-[8px_8px_0_#b7a4f4] sm:p-7">
      <div className="flex items-center justify-between gap-3"><div><span className="font-mono text-[0.65rem] font-bold uppercase tracking-[0.18em] text-[#13204b]/65">A day in your home</span><h2 className="mt-1 font-display text-2xl uppercase text-[#13204b]">{title}</h2></div><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border-2 border-[#13204b] bg-[#ffc93c] text-[#13204b]"><Sun className="h-6 w-6" /></span></div>
      <div className="mt-8 flex h-36 items-end gap-1.5 border-b-2 border-l-2 border-[#13204b]/20 px-2">
        {heights.map((height, i) => <span key={i} className={`min-w-0 flex-1 rounded-t-md border border-[#13204b]/30 ${i > 4 && i < 12 ? 'bg-[#ffc93c]' : i > 11 ? 'bg-[#6fe0b0]' : 'bg-[#b7a4f4]'}`} style={{ height: `${height}%` }} />)}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[0.6rem] font-bold uppercase tracking-wider text-[#13204b]/60"><span>Morning</span><span>Solar hours</span><span>Evening peak</span></div>
      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        {[['01', 'Bill'], ['02', 'Model'], ['03', 'Compare']].map(([n, label]) => <div key={n} className="rounded-xl border-2 border-[#13204b]/15 bg-[#fff7d1] px-2 py-2"><span className="block font-mono text-xs font-bold text-[#ff7a2f]">{n}</span><span className="text-xs font-extrabold text-[#13204b]">{label}</span></div>)}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[#13204b]/65">Illustrative view only. Your estimate uses the bill details you provide.</p>
    </div>
  );
}

function FeatureGrid({ items }: { items: Campaign['features'] }) {
  return <div className="grid gap-4 md:grid-cols-3">{items.map(({ icon: Icon, title, copy }, i) => <article key={title} className={`nb-card bg-white p-5 sm:p-6 ${['sh-sun', 'sh-mint', 'sh-lav'][i]}`}><span className="grid h-12 w-12 place-items-center rounded-2xl border-[3px] border-[#13204b] bg-[#fff0a8] text-[#13204b]"><Icon className="h-6 w-6" /></span><h3 className="mt-4 font-display text-2xl uppercase text-[#13204b]">{title}</h3><p className="mt-2 leading-relaxed text-[#13204b]/80">{copy}</p></article>)}</div>;
}

function HowItWorks({ steps }: { steps: Campaign['steps'] }) {
  return <div className="grid gap-4 md:grid-cols-3">{steps.map((step, i) => <article key={step.title} className="rounded-2xl border-[3px] border-[#13204b] bg-white p-5"><span className="font-mono text-sm font-bold text-[#ff7a2f]">STEP 0{i + 1}</span><h3 className="mt-2 font-display text-2xl uppercase text-[#13204b]">{step.title}</h3><p className="mt-2 text-sm leading-relaxed text-[#13204b]/75">{step.copy}</p></article>)}</div>;
}

function MethodNote({ copy }: { copy: string }) {
  return <aside className="flex gap-3 rounded-2xl border-2 border-[#13204b]/20 bg-white/70 p-4 text-sm leading-relaxed text-[#13204b]/75"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#16805b]" /><p>{copy}</p></aside>;
}

export default function CampaignPage({ campaignKey }: { campaignKey: CampaignKey }) {
  const page = campaigns[campaignKey];
  useEffect(() => {
    document.title = `${page.nav} | Watts Better`;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'description';
      document.head.appendChild(meta);
    }
    meta.content = page.description;
  }, [page.description, page.nav]);
  return (
    <div className="min-h-screen bg-[#dff2ff] text-[#13204b]">
      <SiteHeader />
      <main>
        <section className="relative overflow-hidden border-b-[4px] border-[#13204b] bg-[#13204b] text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
            <div>
              <span className="nb-pill">{page.eyebrow}</span>
              <h1 className="mt-5 font-display text-4xl uppercase leading-[0.98] tracking-wide text-white sm:text-5xl lg:text-6xl">{page.title}</h1>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/85 sm:text-xl">{page.intro}</p>
              <p className="mt-4 flex items-center gap-2 text-sm font-bold text-[#6fe0b0]"><Check className="h-4 w-4 shrink-0" />{page.audience}</p>
              <div className="mt-7 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center"><PrimaryAction label={campaignKey === 'battery' ? 'Check my battery payback' : 'Upload your bill for a free report'} /><a href={manualUrl} className="text-center font-bold text-white underline decoration-[#ffc93c] decoration-2 underline-offset-4 hover:text-[#ffc93c] sm:text-left">No bill handy? Enter figures manually</a></div>
              <p className="mt-4 text-xs text-white/60">No installer call required to explore your estimate.</p>
            </div>
            <DayIllustration title={page.promise} />
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <div className="mb-7 max-w-3xl"><span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#16805b]">A better starting point</span><h2 className="mt-2 font-display text-3xl uppercase sm:text-4xl">More than a generic solar calculator</h2><p className="mt-3 text-base leading-relaxed text-[#13204b]/75">Make the decision from your household’s bill details. Compare the energy picture and system options in one place, before you decide whether to speak with an installer.</p></div>
          <FeatureGrid items={page.features} />
        </section>
        {campaignKey === 'core' && <ComparisonSection />}
        {campaignKey === 'battery' && <BatterySection />}
        {campaignKey === 'brisbane' && <BrisbaneSection />}
        <section className="bg-[#fff7d1] py-12 sm:py-16"><div className="mx-auto max-w-6xl px-4"><div className="mb-7 max-w-2xl"><span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#16805b]">Simple, bill-first steps</span><h2 className="mt-2 font-display text-3xl uppercase sm:text-4xl">How it works</h2></div><HowItWorks steps={page.steps} /></div></section>
        <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16"><div className="grid items-center gap-7 rounded-[2rem] border-[3px] border-[#13204b] bg-[#6fe0b0] p-6 shadow-[8px_8px_0_#13204b] sm:p-10 md:grid-cols-[1fr_auto]"><div><span className="font-mono text-xs font-bold uppercase tracking-[0.18em]">{page.eyebrow}</span><h2 className="mt-2 max-w-3xl font-display text-3xl uppercase sm:text-4xl">Ready to see what your bill says?</h2><p className="mt-3 max-w-2xl leading-relaxed">Start with your own rates and usage. Upload a recent bill or enter the figures manually.</p></div><PrimaryAction label="Build my personalised report" /></div><div className="mt-6"><MethodNote copy={page.truth} /></div></section>
      </main>
      <footer className="border-t-[3px] border-[#13204b] bg-[#13204b] px-4 py-7 text-center text-sm text-white/75"><p>© 2026 Watts Better · Start with your bill, compare with clarity.</p><nav aria-label="Footer" className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2">{Object.entries(campaigns).map(([key, item]) => <a key={key} href={item.path} className="underline underline-offset-4 hover:text-[#ffc93c]">{item.nav}</a>)}<a href={plannerUrl} className="underline underline-offset-4 hover:text-[#ffc93c]">Open the planner</a></nav></footer>
    </div>
  );
}

function ComparisonSection() {
  return <section className="border-y-[3px] border-[#13204b]/15 bg-white/60 py-12 sm:py-16"><div className="mx-auto max-w-6xl px-4"><div className="mb-7 max-w-2xl"><span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#16805b]">Compare with context</span><h2 className="mt-2 font-display text-3xl uppercase sm:text-4xl">Why generic calculators fall short</h2><p className="mt-3 leading-relaxed text-[#13204b]/75">A broad estimate can show a kW figure. A bill-based comparison helps connect the numbers to a decision.</p></div><div className="grid gap-3 md:grid-cols-3">{[['Generic estimate', 'Typical postcode averages', 'A broad starting point'], ['Watts Better', 'The rates and usage on your bill', 'A household-specific energy profile'], ['Next step', 'A modelled 24-hour day', 'A shortlist of system combinations']].map(([label, text, note], i) => <div key={label} className={`rounded-2xl border-[3px] border-[#13204b] p-5 ${i === 1 ? 'bg-[#fff0a8] shadow-[5px_5px_0_#13204b]' : 'bg-white'}`}><span className="font-mono text-xs font-bold uppercase tracking-wider text-[#13204b]/60">{label}</span><h3 className="mt-2 font-display text-2xl uppercase">{text}</h3><p className="mt-2 text-sm text-[#13204b]/75">{note}</p></div>)}</div></div></section>;
}

function BatterySection() {
  return <section className="border-y-[3px] border-[#13204b]/15 bg-white/60 py-12 sm:py-16"><div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-[0.8fr_1.2fr]"><div><span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#16805b]">The battery question</span><h2 className="mt-2 font-display text-3xl uppercase sm:text-4xl">What does a battery add to the solar you already have?</h2><p className="mt-4 leading-relaxed text-[#13204b]/75">A battery that is too large may sit under-used; one that is too small may leave evening demand on the grid. Compare candidate sizes against the profile and tariff details you enter.</p></div><div className="grid gap-3 sm:grid-cols-2">{[['Evening peak coverage', 'Explore how much evening grid use may be replaced.'], ['Marginal payback', 'Focus on estimated battery value beyond your existing solar.'], ['Battery matches', 'Compare modelled options rather than a one-size-fits-all guess.'], ['Bill-based rates', 'Use your import and feed-in figures as the comparison inputs.']].map(([title, copy]) => <div key={title} className="rounded-2xl border-[3px] border-[#13204b] bg-white p-5"><BatteryCharging className="h-6 w-6 text-[#16805b]" /><h3 className="mt-3 font-display text-xl uppercase">{title}</h3><p className="mt-1 text-sm leading-relaxed text-[#13204b]/75">{copy}</p></div>)}</div></div></section>;
}

function BrisbaneSection() {
  return <section className="border-y-[3px] border-[#13204b]/15 bg-white/60 py-12 sm:py-16"><div className="mx-auto max-w-6xl px-4"><div className="grid gap-8 md:grid-cols-[0.9fr_1.1fr] md:items-start"><div><span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#16805b]">Show your workings</span><h2 className="mt-2 font-display text-3xl uppercase sm:text-4xl">A clear method beats a black-box promise</h2><p className="mt-4 leading-relaxed text-[#13204b]/75">The comparison is built from the bill figures and household profile you provide, with seasonal solar assumptions for Brisbane. Inspect a modelled day and compare options before you make a buying decision.</p></div><div className="rounded-2xl border-[3px] border-[#13204b] bg-[#dff2ff] p-5 sm:p-6"><h3 className="font-display text-2xl uppercase">What the estimate can—and can’t—tell you</h3><ul className="mt-4 grid gap-3">{['Your bill rates and usage shape the comparison inputs.', 'The daily profile is modelled from the information you enter; it is not measured interval data.', 'Actual generation and savings can differ with weather, roof conditions, equipment, tariffs and household behaviour.'].map((line) => <li key={line} className="flex gap-2 text-sm leading-relaxed"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16805b]" />{line}</li>)}</ul><a href={plannerUrl} className="mt-5 inline-flex items-center gap-2 font-extrabold underline decoration-[#ff7a2f] decoration-2 underline-offset-4">Explore your bill-based estimate <ArrowRight className="h-4 w-4" /></a></div></div></div></section>;
}
