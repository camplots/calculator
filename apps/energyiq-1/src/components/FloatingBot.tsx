import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Zap } from "lucide-react";

export default function FloatingBot() {
  const navigate = useNavigate();

  return (
    <motion.button
      onClick={() => navigate("/calculator")}
      className="fixed right-0 top-1/2 -translate-y-1/2 z-50 cursor-pointer border-0 outline-none hidden sm:block"
      initial={{ x: 20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ delay: 0.5, duration: 0.4, ease: "easeOut" }}
      whileHover={{ x: -4 }}
      whileTap={{ scale: 0.96 }}
    >
      <div
        className="flex items-center gap-2 px-3 py-3 rounded-l-xl font-semibold text-xs"
        style={{
          background: "linear-gradient(135deg, rgba(200,241,53,0.95), rgba(46,245,196,0.9))",
          color: "#0a0e0a",
          boxShadow: "0 0 24px rgba(200,241,53,0.3), 0 4px 20px rgba(0,0,0,0.4)",
          writingMode: "vertical-rl",
          textOrientation: "mixed",
          letterSpacing: "0.05em",
        }}
      >
        <Zap className="w-3.5 h-3.5 rotate-90" />
        <span>Analyse My Usage</span>
      </div>
    </motion.button>
  );
}
