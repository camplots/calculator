import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

export default function CTASection() {
  const navigate = useNavigate();
  return (
    <section
      className="py-10 sm:py-16 px-4 sm:px-10 text-center border-t overflow-hidden"
      style={{
        borderColor: "var(--bdr)",
        background: "radial-gradient(ellipse 70% 60% at 50% 60%, rgba(200,241,53,0.09), transparent 70%)",
      }}
    >
      <h2 className="font-display text-[1.7rem] sm:text-[2.8rem] lg:text-[3.4rem] leading-[1.1] max-w-[800px] mx-auto mb-6 px-2">
        Production vs. Storage —{" "}
        <span style={{ color: "var(--c-yellow)" }}>How do you</span>{" "}
        <span style={{ color: "var(--c-cyan)" }}>Optimise?</span>
      </h2>

      {/* Robot CTA */}
      <div className="flex justify-center relative">
        {/* Background spotlight behind robot */}
        <div
          className="absolute inset-x-0 bottom-0 h-2/3 pointer-events-none"
          style={{
            background: "radial-gradient(ellipse 50% 80% at 50% 100%, rgba(200,241,53,0.12), transparent 70%)",
          }}
        />

        <motion.button
          onClick={() => navigate("/calculator")}
          className="group relative cursor-pointer bg-transparent border-0 outline-none p-0 w-full"
          whileHover={{ scale: 1.05, y: -6 }}
          whileTap={{ scale: 0.97 }}
          transition={{ type: "spring", stiffness: 280, damping: 20 }}
        >
          <motion.img
            src="https://images.fillout.com/orgid-875502/flowpublicid-dkgbvv8e9n/widgetid-default/tz2dtRQTHuLs3gkSNpBjGX/pasted-image-1778985485761-rh6nz0uz.png"
            alt="EnergyIQ Robot - Start Analysis"
            className="w-full max-w-[360px] sm:max-w-[660px] lg:max-w-[940px] h-auto mx-auto"
            style={{
              filter: "drop-shadow(0 0 40px rgba(200,241,53,0.25)) drop-shadow(0 24px 48px rgba(0,0,0,0.6))",
            }}
            animate={{ y: [0, -10, 0], rotate: [0, 0.6, 0, -0.6, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            draggable={false}
          />

          {/* Ground glow */}
          <motion.div
            className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full blur-3xl"
            style={{
              width: "55%",
              height: 32,
              background: "var(--c-yellow)",
            }}
            animate={{ opacity: [0.35, 0.55, 0.35], scaleX: [1, 1.08, 1] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          />

          {/* Hover CTA label */}
          <motion.div
            className="absolute bottom-8 left-1/2 -translate-x-1/2 px-5 py-2 rounded-full font-semibold text-sm whitespace-nowrap pointer-events-none"
            style={{
              background: "var(--c-yellow)",
              color: "#0a0e0a",
              boxShadow: "0 0 24px rgba(200,241,53,0.5)",
            }}
            initial={{ opacity: 0, y: 8 }}
            whileHover={{ opacity: 1, y: 0 }}
            animate={{ opacity: 0 }}
          >
            ⚡ Start My Analysis
          </motion.div>
        </motion.button>
      </div>
    </section>
  );
}
