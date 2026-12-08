export default function Footer() {
  return (
    <footer
      className="flex flex-col sm:flex-row items-center justify-between gap-2 px-5 sm:px-10 py-6 border-t text-xs"
      style={{ borderColor: "var(--bdr)", color: "var(--text-2)" }}
    >
      <span className="font-display text-sm" style={{ color: "var(--c-yellow)" }}>
        EnergyIQ
      </span>
      <span>Advanced Energy Modelling for Australian Homes</span>
      <span>© {new Date().getFullYear()} EnergyIQ</span>
    </footer>
  );
}
