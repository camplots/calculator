import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { HourlyResult, TariffConfig, getTariffPeriod, formatHour } from '@/lib/energyCalc';
import { ConsumptionData } from './CalculatorTypes';

interface Props {
  hourData: HourlyResult;
  hour: number;
  tariff: TariffConfig;
  consumption: ConsumptionData;
}

function SunWithRays({ hour }: { hour: number }) {
  const sunVisible = hour >= 5 && hour <= 19;
  if (!sunVisible) return null;
  const intensity = hour >= 9 && hour <= 15 ? 1 : 0.6;
  return (
    <g>
      {/* Outer glow */}
      <motion.circle cx="470" cy="55" r="38" fill="#FDB813" opacity={0.15 * intensity}
        animate={{ r: [38, 44, 38] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }} />
      {/* Sun body */}
      <circle cx="470" cy="55" r="22" fill="#FDB813" />
      <circle cx="470" cy="55" r="18" fill="#FFD700" />
      <circle cx="465" cy="50" r="6" fill="#FFF3B0" opacity={0.6} />
      {/* Rays */}
      {Array.from({ length: 8 }, (_, i) => {
        const angle = (i * 45) * Math.PI / 180;
        const x1 = 470 + Math.cos(angle) * 28;
        const y1 = 55 + Math.sin(angle) * 28;
        const x2 = 470 + Math.cos(angle) * 40;
        const y2 = 55 + Math.sin(angle) * 40;
        return (
          <motion.line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
            stroke="#FDB813" strokeWidth={3} strokeLinecap="round"
            animate={{ opacity: [0.5 * intensity, 1 * intensity, 0.5 * intensity], x2: [x2, 470 + Math.cos(angle) * 44, x2], y2: [y2, 55 + Math.sin(angle) * 44, y2] }}
            transition={{ duration: 2.5, delay: i * 0.15, repeat: Infinity, ease: 'easeInOut' }} />
        );
      })}
    </g>
  );
}

function SolarPanel({ x, y, active }: { x: number; y: number; active: boolean }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x="0" y="0" width="32" height="22" rx="1.5" fill={active ? '#1a1a2e' : '#2a2a3a'} stroke="#333" strokeWidth="0.8" />
      <line x1="0" y1="11" x2="32" y2="11" stroke="#444" strokeWidth="0.5" />
      <line x1="10.5" y1="0" x2="10.5" y2="22" stroke="#444" strokeWidth="0.5" />
      <line x1="21.5" y1="0" x2="21.5" y2="22" stroke="#444" strokeWidth="0.5" />
      {active && <rect x="1" y="1" width="30" height="20" rx="1" fill="rgba(59,130,246,0.15)" />}
    </g>
  );
}

function HouseScene({ isDay, solarActive, hasSolar }: { isDay: boolean; solarActive: boolean; hasSolar: boolean }) {
  return (
    <g transform="translate(115, 48)">
      {/* House shadow */}
      <ellipse cx="145" cy="245" rx="120" ry="14" fill="rgba(0,0,0,0.12)" />

      {/* Front porch - left side */}
      <g>
        {/* Porch roof */}
        <polygon points="10,98 65,62 120,98" fill="#6B7B8D" stroke="#5A6A7C" strokeWidth="1" />
        {/* Porch pillars */}
        <rect x="22" y="98" width="5" height="76" fill="#E8DDD0" stroke="#C4B5A0" strokeWidth="0.5" />
        <rect x="98" y="98" width="5" height="76" fill="#E8DDD0" stroke="#C4B5A0" strokeWidth="0.5" />
        {/* Porch floor */}
        <rect x="15" y="170" width="95" height="10" fill="#D4C4B0" stroke="#C4B5A0" strokeWidth="0.5" />
        {/* Steps */}
        <rect x="35" y="180" width="55" height="8" fill="#D4C4B0" stroke="#C4B5A0" strokeWidth="0.5" />
        <rect x="40" y="188" width="45" height="8" fill="#D4C4B0" stroke="#C4B5A0" strokeWidth="0.5" />
        <rect x="45" y="196" width="35" height="8" fill="#D4C4B0" stroke="#C4B5A0" strokeWidth="0.5" />
        {/* Porch railing */}
        <rect x="15" y="140" width="95" height="3" fill="#E8DDD0" stroke="#C4B5A0" strokeWidth="0.5" />
        {/* Front door under porch */}
        <rect x="42" y="108" width="38" height="62" rx="2" fill="#8B2500" stroke="#6B1500" strokeWidth="1" />
        <circle cx="72" cy="140" r="2.5" fill="#D4AF37" />
        {/* Door window */}
        <rect x="50" y="115" width="22" height="18" rx="2" fill={isDay ? 'rgba(255,220,120,0.5)' : 'rgba(255,200,80,0.35)'} stroke="#6B1500" strokeWidth="0.5" />
      </g>

      {/* Main house body - right/back */}
      <rect x="60" y="70" width="170" height="118" fill="#B5D4E8" stroke="#8FB8D4" strokeWidth="1.5" rx="2" />
      {/* Siding lines */}
      {[0,1,2,3,4,5,6,7].map(i => (
        <line key={i} x1="62" y1={82 + i * 13} x2="228" y2={82 + i * 13} stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" />
      ))}

      {/* Main roof */}
      <polygon points="50,72 160,10 270,72" fill="#6B7B8D" stroke="#5A6A7C" strokeWidth="1.5" />
      {/* Roof shading */}
      <polygon points="50,72 160,10 160,72" fill="rgba(0,0,0,0.06)" />

      {/* Chimney */}
      <rect x="205" y="22" width="18" height="40" fill="#8B7D72" stroke="#6B5D52" strokeWidth="1" />
      <rect x="202" y="20" width="24" height="6" rx="1" fill="#9B8D82" stroke="#6B5D52" strokeWidth="0.5" />
      {/* Chimney top (red) */}
      <rect x="204" y="16" width="20" height="6" rx="1" fill="#C0392B" />

      {/* Solar panels on roof */}
      {hasSolar && (
        <g>
          <SolarPanel x={100} y={30} active={solarActive} />
          <SolarPanel x={135} y={30} active={solarActive} />
          <SolarPanel x={170} y={30} active={solarActive} />
          <SolarPanel x={117} y={54} active={solarActive} />
          <SolarPanel x={152} y={54} active={solarActive} />
          {/* Solar shimmer */}
          {solarActive && (
            <motion.rect x="100" y="30" width="102" height="46" rx="2" fill="rgba(59,130,246,0.08)"
              animate={{ opacity: [0.04, 0.12, 0.04] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }} />
          )}
        </g>
      )}

      {/* Windows */}
      {/* Left window */}
      <g>
        <rect x="80" y="100" width="34" height="30" rx="2" fill={isDay ? 'rgba(255,220,120,0.45)' : 'rgba(255,200,80,0.3)'} stroke="#7BA3C4" strokeWidth="1.2" />
        <line x1="97" y1="100" x2="97" y2="130" stroke="#7BA3C4" strokeWidth="0.8" />
        <line x1="80" y1="115" x2="114" y2="115" stroke="#7BA3C4" strokeWidth="0.8" />
        {/* Window frame */}
        <rect x="78" y="98" width="38" height="3" rx="1" fill="#7BA3C4" />
      </g>
      {/* Right window */}
      <g>
        <rect x="170" y="100" width="34" height="30" rx="2" fill={isDay ? 'rgba(255,220,120,0.45)' : 'rgba(255,200,80,0.3)'} stroke="#7BA3C4" strokeWidth="1.2" />
        <line x1="187" y1="100" x2="187" y2="130" stroke="#7BA3C4" strokeWidth="0.8" />
        <line x1="170" y1="115" x2="204" y2="115" stroke="#7BA3C4" strokeWidth="0.8" />
        <rect x="168" y="98" width="38" height="3" rx="1" fill="#7BA3C4" />
      </g>

      {/* Lower section / foundation */}
      <rect x="60" y="188" width="170" height="16" fill="#A0B8C8" stroke="#8FB8D4" strokeWidth="0.5" />
    </g>
  );
}

function BatteryCharacter({ hasBattery, soc, maxKwh }: { hasBattery: boolean; soc: number; maxKwh: number }) {
  if (!hasBattery) return null;
  const fillPct = Math.min(1, Math.max(0.05, soc / Math.max(0.1, maxKwh * 0.9)));
  return (
    <motion.g transform="translate(330, 170)"
      animate={{ y: [0, -3, 0] }}
      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}>
      {/* Body */}
      <rect x="0" y="0" width="48" height="60" rx="8" fill="#F5F5F5" stroke="#D4D4D8" strokeWidth="1.5" />
      {/* Screen area */}
      <rect x="6" y="6" width="36" height="30" rx="4" fill="#E8F5E9" stroke="#C8E6C9" strokeWidth="0.8" />
      {/* Eyes */}
      <motion.g animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 4, repeat: Infinity, times: [0, 0.9, 0.92, 0.95] }}>
        <circle cx="17" cy="18" r="4" fill="#333" />
        <circle cx="31" cy="18" r="4" fill="#333" />
        <circle cx="15.5" cy="16.5" r="1.5" fill="white" />
        <circle cx="29.5" cy="16.5" r="1.5" fill="white" />
      </motion.g>
      {/* Smile */}
      <path d="M16,26 Q24,32 32,26" fill="none" stroke="#333" strokeWidth="1.5" strokeLinecap="round" />
      {/* Status indicator strip */}
      <rect x="10" y="40" width="28" height="10" rx="3" fill="#E0E0E0" stroke="#BDBDBD" strokeWidth="0.5" />
      {/* Fill bar */}
      <rect x="11" y="41" width={Math.max(2, 26 * fillPct)} height="8" rx="2.5" fill={fillPct > 0.5 ? '#4CAF50' : fillPct > 0.2 ? '#FFC107' : '#F44336'} />
      {/* Charge label */}
      <text x="24" y="65" textAnchor="middle" fontSize="8" fill="rgba(255,255,255,0.5)" fontWeight="600">
        {soc.toFixed(1)}kWh
      </text>
    </motion.g>
  );
}

function Flowers() {
  const flowers = [
    { x: 50, color1: '#E91E63', color2: '#F48FB1' },
    { x: 68, color1: '#FFC107', color2: '#FFE082' },
    { x: 82, color1: '#9C27B0', color2: '#CE93D8' },
    { x: 96, color1: '#E91E63', color2: '#F48FB1' },
    { x: 112, color1: '#FF5722', color2: '#FFAB91' },
  ];
  return (
    <g>
      {flowers.map((f, i) => (
        <motion.g key={i} animate={{ rotate: [-2, 2, -2] }}
          transition={{ duration: 3 + i * 0.4, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: `${f.x}px 248px` }}>
          {/* Stem */}
          <line x1={f.x} y1="230" x2={f.x} y2="248" stroke="#4CAF50" strokeWidth="1.5" />
          {/* Leaves */}
          <ellipse cx={f.x - 4} cy="240" rx="4" ry="2.5" fill="#66BB6A" transform={`rotate(-30 ${f.x - 4} 240)`} />
          {/* Petals */}
          {[0, 72, 144, 216, 288].map((angle, pi) => (
            <circle key={pi} cx={f.x + Math.cos(angle * Math.PI / 180) * 4} cy={230 + Math.sin(angle * Math.PI / 180) * 4}
              r="3" fill={pi % 2 === 0 ? f.color1 : f.color2} opacity={0.9} />
          ))}
          {/* Center */}
          <circle cx={f.x} cy="230" r="2.5" fill="#FFF176" />
        </motion.g>
      ))}
    </g>
  );
}

function Bushes() {
  return (
    <g>
      {/* Left bush */}
      <motion.g animate={{ scaleX: [1, 1.02, 1], scaleY: [1, 0.98, 1] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '420px 240px' }}>
        <ellipse cx="418" cy="238" rx="28" ry="22" fill="#388E3C" />
        <ellipse cx="432" cy="232" rx="22" ry="18" fill="#43A047" />
        <ellipse cx="425" cy="240" rx="25" ry="20" fill="#4CAF50" />
        <ellipse cx="420" cy="228" rx="15" ry="12" fill="#66BB6A" />
      </motion.g>
      {/* Right tree/bush */}
      <motion.g animate={{ scaleX: [1, 1.015, 1], scaleY: [1, 1.02, 1] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
        style={{ transformOrigin: '475px 235px' }}>
        <rect x="473" y="238" width="6" height="16" fill="#5D4037" rx="2" />
        <ellipse cx="476" cy="225" rx="22" ry="24" fill="#2E7D32" />
        <ellipse cx="480" cy="218" rx="16" ry="18" fill="#388E3C" />
        <ellipse cx="472" cy="222" rx="14" ry="16" fill="#43A047" />
      </motion.g>
    </g>
  );
}

function FlowParticle({ x1, y1, x2, y2, color, delay, size }: {
  x1: number; y1: number; x2: number; y2: number; color: string; delay: number; size: number;
}) {
  return (
    <motion.circle r={size} fill={color}
      initial={{ cx: x1, cy: y1, opacity: 0 }}
      animate={{ cx: [x1, x2], cy: [y1, y2], opacity: [0, 0.9, 0.9, 0] }}
      transition={{ duration: 1.8, delay, repeat: Infinity, ease: 'easeInOut' }} />
  );
}

function EnergyFlow({ x1, y1, x2, y2, color, active, label }: {
  x1: number; y1: number; x2: number; y2: number;
  color: string; active: boolean; label?: string;
}) {
  if (!active) return null;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return (
    <g>
      {/* Glow line */}
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2}
        stroke={color} strokeWidth="3" strokeLinecap="round" opacity={0.15}
        animate={{ opacity: [0.1, 0.25, 0.1] }}
        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }} />
      {/* Dashed line */}
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="1.5" strokeDasharray="6 4" opacity={0.4} />
      {/* Particles */}
      {[0, 0.5, 1.0].map((d, i) => (
        <FlowParticle key={i} x1={x1} y1={y1} x2={x2} y2={y2} color={color} delay={d} size={3.5} />
      ))}
      {/* Label */}
      {label && (
        <g>
          <rect x={mx - 22} y={my - 8} width="44" height="16" rx="4" fill="rgba(0,0,0,0.6)" />
          <text x={mx} y={my + 4} textAnchor="middle" fontSize="8" fill={color} fontWeight="700">{label}</text>
        </g>
      )}
    </g>
  );
}

function GridPole({ importing, exporting }: { importing: boolean; exporting: boolean }) {
  return (
    <g transform="translate(490, 115)">
      {/* Pole */}
      <rect x="8" y="0" width="6" height="140" fill="#78909C" rx="1" />
      {/* Cross bar */}
      <rect x="-8" y="12" width="38" height="4" rx="1.5" fill="#607D8B" />
      {/* Insulators */}
      <circle cx="-4" cy="14" r="4" fill="#455A64" />
      <circle cx="26" cy="14" r="4" fill="#455A64" />
      {/* Wires */}
      <path d="M-4,14 Q-30,40 -80,80" stroke="#546E7A" strokeWidth="1.5" fill="none" />
      <path d="M26,14 Q45,30 60,25" stroke="#546E7A" strokeWidth="1.5" fill="none" />
      {/* Status */}
      {importing && (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <rect x="-6" y="55" width="34" height="16" rx="4" fill="#EF5350" />
          <text x="11" y="67" textAnchor="middle" fontSize="8" fill="white" fontWeight="700">IMPORT</text>
        </motion.g>
      )}
      {exporting && (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <rect x="-6" y="55" width="34" height="16" rx="4" fill="#66BB6A" />
          <text x="11" y="67" textAnchor="middle" fontSize="8" fill="white" fontWeight="700">EXPORT</text>
        </motion.g>
      )}
      <text x="11" y="155" textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.35)" fontWeight="500">Grid</text>
    </g>
  );
}

function Clouds({ isDay }: { isDay: boolean }) {
  if (!isDay) return null;
  return (
    <g>
      <motion.g animate={{ x: [0, 15, 0] }} transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}>
        <ellipse cx="100" cy="38" rx="28" ry="10" fill="white" opacity={0.15} />
        <ellipse cx="115" cy="34" rx="20" ry="8" fill="white" opacity={0.12} />
      </motion.g>
      <motion.g animate={{ x: [0, -10, 0] }} transition={{ duration: 25, repeat: Infinity, ease: 'easeInOut', delay: 3 }}>
        <ellipse cx="340" cy="28" rx="22" ry="8" fill="white" opacity={0.1} />
        <ellipse cx="355" cy="24" rx="16" ry="6" fill="white" opacity={0.08} />
      </motion.g>
    </g>
  );
}

export default function EnergyScene({ hourData: h, hour, tariff, consumption }: Props) {
  const hasSolar = consumption.hasSolar;
  const hasBattery = consumption.hasBattery;
  const isDay = hour >= 6 && hour <= 18;
  const isNight = hour < 5 || hour >= 20;
  const isDawn = hour >= 5 && hour < 7;
  const isDusk = hour >= 18 && hour < 20;

  const skyColors = useMemo(() => {
    if (isNight) return ['#0D1B2A', '#051020'];
    if (isDawn) return ['#FF9E80', '#1A237E'];
    if (isDusk) return ['#FF7043', '#311B92'];
    return ['#64B5F6', '#1E88E5'];
  }, [isNight, isDawn, isDusk]);

  const groundColor = isNight ? '#1B5E20' : '#4CAF50';
  const groundColor2 = isNight ? '#0D3B0D' : '#388E3C';

  const importing = h.gridImport > 0.05;
  const exporting = h.solarToGrid > 0.05;
  const batteryCharging = h.solarToBattery > 0.05;
  const batteryDischarging = h.batteryToHome > 0.05;
  const solarActive = h.solarGen > 0.05;

  const STARS = useMemo(() =>
    Array.from({ length: 40 }, (_, i) => ({
      id: i, x: Math.random() * 530, y: Math.random() * 160,
      r: Math.random() * 1.2 + 0.3, op: Math.random() * 0.5 + 0.2,
    })), []);

  return (
    <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
      <svg viewBox="0 0 540 310" className="w-full" style={{ display: 'block' }}>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyColors[0]} />
            <stop offset="100%" stopColor={skyColors[1]} />
          </linearGradient>
          <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={groundColor} />
            <stop offset="100%" stopColor={groundColor2} />
          </linearGradient>
        </defs>

        {/* Sky */}
        <rect width="540" height="252" fill="url(#sky)" />

        {/* Stars (night) */}
        {isNight && STARS.map(s => (
          <motion.circle key={s.id} cx={s.x} cy={s.y} r={s.r} fill="white"
            animate={{ opacity: [s.op, s.op * 0.3, s.op] }}
            transition={{ duration: 2 + Math.random() * 2, repeat: Infinity, ease: 'easeInOut', delay: Math.random() * 2 }} />
        ))}

        {/* Clouds */}
        <Clouds isDay={isDay} />

        {/* Sun */}
        <SunWithRays hour={hour} />

        {/* Ground */}
        <rect x="0" y="248" width="540" height="62" fill="url(#ground)" />
        {/* Grass texture lines */}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => (
          <motion.line key={i} x1={20 + i * 58} y1="252" x2={25 + i * 58} y2="248"
            stroke="rgba(102,187,106,0.4)" strokeWidth="1.5" strokeLinecap="round"
            animate={{ rotate: [-5, 5, -5] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut', delay: i * 0.2 }}
            style={{ transformOrigin: `${22 + i * 58}px 250px` }} />
        ))}

        {/* Flowers */}
        <Flowers />

        {/* House */}
        <HouseScene isDay={isDay} solarActive={solarActive} hasSolar={hasSolar} />

        {/* Battery character */}
        <BatteryCharacter hasBattery={hasBattery} soc={h.batterySoC} maxKwh={consumption.existingBatteryKwh} />

        {/* Grid pole */}
        <GridPole importing={importing} exporting={exporting} />

        {/* Bushes */}
        <Bushes />

        {/* Energy flows */}
        {hasSolar && solarActive && h.solarToHome > 0.05 && (
          <EnergyFlow x1={230} y1={110} x2={270} y2={175} color="#FFC107" active label={`${h.solarToHome.toFixed(1)}kW`} />
        )}
        {hasSolar && batteryCharging && (
          <EnergyFlow x1={255} y1={130} x2={340} y2={195} color="#4CAF50" active label={`${h.solarToBattery.toFixed(1)}kW`} />
        )}
        {importing && (
          <EnergyFlow x1={475} y1={195} x2={350} y2={175} color="#EF5350" active label={`${h.gridImport.toFixed(1)}kW`} />
        )}
        {hasSolar && exporting && (
          <EnergyFlow x1={310} y1={175} x2={475} y2={195} color="#66BB6A" active label={`${h.solarToGrid.toFixed(1)}kW`} />
        )}
        {hasBattery && batteryDischarging && (
          <EnergyFlow x1={345} y1={195} x2={295} y2={175} color="#66BB6A" active label={`${h.batteryToHome.toFixed(1)}kW`} />
        )}

        {/* Consumption overlay on house */}
        <g>
          <rect x="200" y="215" width="110" height="20" rx="6" fill="rgba(0,0,0,0.55)" />
          <text x="255" y="229" textAnchor="middle" fontSize="10" fill="white" fontWeight="600">
            ⚡ {h.consumption.toFixed(2)} kW
          </text>
        </g>

        {/* No solar text */}
        {!hasSolar && (
          <text x="250" y="95" textAnchor="middle" fontSize="11" fill="rgba(255,255,255,0.2)" fontWeight="500">
            No solar system
          </text>
        )}

        {/* Tariff period bar */}
        <g transform="translate(0, 283)">
          {Array.from({ length: 24 }, (_, hh) => {
            const p = getTariffPeriod(hh, tariff);
            const color = p === 'peak' ? '#EF5350' : p === 'shoulder' ? '#FFA726' : '#66BB6A';
            const isNow = hh === hour;
            return (
              <rect key={hh} x={hh * (540 / 24)} y={isNow ? -2 : 0}
                width={540 / 24 - 0.8} height={isNow ? 14 : 10}
                fill={color} opacity={isNow ? 1 : 0.35} rx={isNow ? 3 : 1.5} />
            );
          })}
        </g>

        {/* Time labels */}
        {[0, 6, 12, 18, 23].map(hh => (
          <text key={hh} x={hh * (540 / 24) + 8} y="306" fontSize="8" fill="rgba(255,255,255,0.35)" fontWeight="500">
            {formatHour(hh)}
          </text>
        ))}
      </svg>
    </div>
  );
}
