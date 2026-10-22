import fs from 'fs';
const file = 'apps/home-energy-day/src/components/EnergyFlow.tsx';
let t = fs.readFileSync(file, 'utf8');
const rd = (n) => fs.readFileSync('.edit/' + n, 'utf8');
const once = (s) => { if (t.split(s).length !== 2) throw new Error('marker not unique/missing: ' + s.slice(0, 70)); };
const cut = (startMarker, endMarker, replacement) => {
  once(startMarker);
  const a = t.indexOf(startMarker);
  const b = t.indexOf(endMarker, a + 1);
  if (b < 0) throw new Error('end marker missing: ' + endMarker.slice(0, 70));
  t = t.slice(0, a) + replacement + t.slice(b);
};

// helpers: the dot pile, placed right after FitText
const fitEnd = "  return <text ref={ref} x={x} y={y} fontSize={size} style={style}>{children}</text>;\n}\n";
once(fitEnd);
t = t.replace(fitEnd, fitEnd + rd('helpers2.txt'));

// counts for the piles, placed with the other values the picture needs
const legendLine = "  const legend = [{ label: 'Solar', color: SUN }, { label: 'Grid', color: GRID }, ...(hasBattery ? [{ label: 'Battery', color: BATT }] : [])];\n";
once(legendLine);
t = t.replace(legendLine, legendLine + rd('computed2.txt'));

// the label cards
cut('              {/* solar */}', '            </g>\n          </svg>', rd('cards2.txt'));

// the small-screen readout
cut('        <div className="sm:hidden mt-2 grid grid-cols-2 gap-2">', '\n        <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-3">', rd('chips2.txt'));

fs.writeFileSync(file, t);
console.log('ok', t.length);
