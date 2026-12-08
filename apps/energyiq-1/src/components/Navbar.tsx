import { useState, useEffect } from "react";
import { Menu, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

const links = [
  { label: "How It Works", href: "#how" },
  { label: "Modelling", href: "#modelling" },
  { label: "Compare", href: "#compare" },
  { label: "FAQ", href: "#faq" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      className="sticky top-0 z-50 flex items-center justify-between px-5 sm:px-10 py-3.5 transition-all duration-300"
      style={{
        background: scrolled ? "rgba(10,14,10,0.92)" : "rgba(10,14,10,0.9)",
        backdropFilter: "blur(16px)",
        borderBottom: "1px solid var(--bdr)",
      }}
    >
      {/* Logo */}
      <a href="#top" className="flex items-center no-underline -my-6">
        <div style={{ position: "relative", width: 320, height: 100 }}>
          <img
            src="https://images.fillout.com/orgid-875502/flowpublicid-dkgbvv8e9n/widgetid-default/7TdtPqdxvF7aB6kZ1DkjBA/pasted-image-1779005117970-a6ga5pqe.png"
            alt="EnergyIQ"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              maskImage: "radial-gradient(ellipse 75% 70% at 50% 50%, black 40%, transparent 100%)",
              WebkitMaskImage: "radial-gradient(ellipse 75% 70% at 50% 50%, black 40%, transparent 100%)",
            }}
          />
        </div>
      </a>

      {/* Desktop links */}
      <ul className="hidden md:flex items-center gap-8 list-none">
        {links.map((l) => (
          <li key={l.href}>
            <a
              href={l.href}
              className="text-sm no-underline transition-colors"
              style={{ color: "var(--text-2)" }}
              onMouseEnter={(e) => ((e.target as HTMLElement).style.color = "var(--text)")}
              onMouseLeave={(e) => ((e.target as HTMLElement).style.color = "var(--text-2)")}
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>

      {/* Spacer to balance layout */}
      <div className="hidden md:block w-[1px]" />

      {/* Mobile toggle */}
      <button
        className="md:hidden p-2 rounded-full"
        style={{ background: "rgba(255,255,255,0.06)", color: "var(--text)" }}
        onClick={() => setMenuOpen((v) => !v)}
      >
        {menuOpen ? <X size={18} /> : <Menu size={18} />}
      </button>

      {/* Mobile menu */}
      {menuOpen && (
        <div
          className="absolute top-full left-0 right-0 md:hidden p-5 flex flex-col gap-2 border-b"
          style={{
            background: "rgba(10,14,10,0.96)",
            backdropFilter: "blur(16px)",
            borderColor: "var(--bdr)",
          }}
        >
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-sm py-2 px-4 rounded-lg no-underline"
              style={{ color: "var(--text-2)" }}
              onClick={() => setMenuOpen(false)}
            >
              {l.label}
            </a>
          ))}
          <button
            onClick={() => { navigate("/calculator"); setMenuOpen(false); }}
            className="btn-primary text-sm text-center justify-center mt-2 w-full"
          >
            🤖 Analyse My Home
          </button>
        </div>
      )}
    </nav>
  );
}
