import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import HowItWorks from "@/components/HowItWorks";
import CTASection from "@/components/CTASection";
import Footer from "@/components/Footer";
import FloatingBot from "@/components/FloatingBot";

export default function LandingPage() {
  return (
    <div className="grain" style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <Navbar />
      <Hero />
      <HowItWorks />
      <CTASection />
      <Footer />
      <FloatingBot />
    </div>
  );
}
