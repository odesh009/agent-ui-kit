"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Icon, Styles, cx, moveIndex, useControllable, useOutside, useWidth } from "../lib/core";
import { clamp } from "../lib/agent";

export type Continent = "north-america" | "south-america" | "europe" | "africa" | "asia" | "oceania";
export type WorldMapProps = {
  /** Highlighted continent (controlled) */
  continent?: Continent;
  /** Continent highlighted first when continent is not set */
  defaultContinent?: Continent;
  /** Called when the viewer picks a continent in the menu */
  onContinentChange?: (continent: Continent) => void;
  /** Show the continent menu in the top-left corner */
  showSwitcher?: boolean;
  /** Accessible description of the map; by default it follows the current continent */
  label?: string | ((continent: Continent) => string);
  className?: string;
};

/*
 * Hand-simplified outlines as "longitude,latitude" points; the first shape of a continent is its main landmass,
 * where the band travels. Shared borders (Urals, Caucasus, Panama) use the same points on both sides.
 */
const LAND: Record<Continent, { name: string; shapes: string[] }> = {
  "north-america": { name: "North America", shapes: [
    "-168,66 -162,70 -156,71 -145,70 -135,69 -125,70 -115,68 -108,68 -98,68 -94,72 -88,69 -82,69 -82,67 -87,64.5 -94,61 -94.5,58.5 -92,57 -85,55.3 -82,55 -80,51.5 -79,54.5 -77,56 -78,60 -77.5,62.5 -73,62 -70,61 -69.5,59 -67,58.5 -64.5,60.3 -62,57.5 -60,55 -56,52.5 -60,50 -66,50 -70,47.5 -65,49 -64.5,46.5 -61,45.8 -65,43.5 -67,44.8 -70.5,43 -70,41.7 -74,40.5 -76,37 -76,35 -81,31.5 -80,27 -80.7,25.2 -82.5,28 -84,30 -89.5,30 -91,29.2 -94.5,29.5 -97.3,27.5 -97.7,22.5 -96,19 -94,18.2 -91,18.7 -90.3,21 -87,21.4 -88,18 -88.7,15.8 -83.3,15 -83.7,11 -81,8.9 -79,9.5 -77.5,8.6 -78.3,7.6 -80.3,7.4 -83,8.4 -85.8,10.3 -87.6,13 -92,14.6 -94.5,16.2 -97,15.9 -102,18 -105.6,20.3 -106,22.8 -109.3,25.8 -112.5,29.5 -114.7,31.6 -112.5,27.5 -110,23.2 -112.2,25 -115,28 -117,32.5 -120.6,34.5 -122.5,37.5 -124.3,40.5 -124,46 -123,48.7 -128,51 -131,55 -135,58.5 -140,59.8 -146,60.8 -151.5,59.5 -154,58.5 -158,56.5 -163,54.8 -158,58.5 -162,59 -165,61.5 -161,64.3 -166,64.5",
    "-73,78 -62,82 -45,83 -32,83.4 -20,81.5 -19,76 -22,71 -27,68.5 -38,65.7 -43,60 -49,61.5 -53,66 -54,70 -58,75.3 -68,76", "-80,73.5 -73,71.5 -62,67 -65,63 -72,64.5 -73,68 -85,70 -89,73", "-88,76.5 -78,76.5 -63,82.5 -72,83 -90,81.5", "-117,70 -105,69 -101,71 -110,73 -118,72", "-124,74 -116,76 -100,76.5 -96,74.5 -110,75", "-59,48 -53,47 -55.5,51.3", "-84.8,22 -80,23 -74.3,20.2 -77.5,20", "-74,18.4 -72,19.9 -68.5,18.6 -71,18"] },
  "south-america": { name: "South America", shapes: ["-77.5,8.6 -75,10.8 -71.7,12.3 -68,10.7 -62,10.6 -57,6 -51.5,4.3 -50,0 -44,-2.5 -38.5,-3.7 -35,-6.5 -35.2,-9 -39,-13.5 -39.2,-18 -41,-22 -45,-23.5 -48.5,-26 -49,-28.7 -52.5,-33 -54.5,-34.8 -58,-34 -57,-36.5 -58,-38.3 -62,-39 -63.5,-42.5 -66.5,-45.5 -66,-48 -69,-51 -68.5,-53 -65.5,-55 -69,-55.3 -73.5,-52.5 -75.3,-48 -73.5,-41.5 -73.5,-37 -71.5,-32 -70.3,-25 -70.2,-18.5 -76,-14 -79,-8.3 -81.3,-5 -80,-2.5 -80,0.8 -77.3,4 -78.3,7.6"] },
  europe: { name: "Europe", shapes: [
    "-9.3,43 -8.8,37.2 -5.6,36 -2,36.8 0,38.7 0.5,40.5 3.2,42 4,43.5 8,44 10.3,43 12.5,41.5 15.7,40 16,38 17,39 18.4,40 15.8,42 12.4,44.5 13.7,45.6 15.5,43.5 19.3,42 19.5,40 21.3,37.7 22.8,36.6 24,38 23,40.3 26,40.8 28.9,41.2 27.8,43 30,45.7 33,46 33.6,44.5 36.5,45.3 35,46.3 39.2,47.1 37.5,44.8 41.5,41.6 48.5,41.8 47.5,45.5 51,47 55,51 59,51 59,55 60,60 65,67 68,69 60,69.5 54,68.5 46,68 44,66 40,66 40.5,64.5 35,64.3 33,66.7 41,67 35,69.3 28,71 20,70 14,66.5 10.5,64 5,62 5.5,59 8,58 10.7,59.3 12.8,55.5 14.3,55.5 16.5,57 18.8,60 17.2,61.5 21.5,64.5 24.5,65.8 25,64.8 21.3,62 22,60.3 28,60.5 23.5,59.2 23.7,58 21.7,57.5 21,55 19,54.4 14,54 11,54 10.6,57.6 8.2,57 8.5,54 4.5,52.5 1.6,50.6 -1.5,49 -4.7,48.4 -1.2,45.5 -1.6,43.4",
    "-5.5,50 1.4,51.2 1.7,52.7 0,53.5 -2,57.5 -5,58.6 -6,56.5 -3,54 -5,52", "-10,52 -6.3,52.2 -6,54.5 -8.3,55.2 -10,54", "-24,65.5 -22.5,64 -18.5,63.4 -13.6,65 -16,66.5", "12.5,38 15.6,38.2 15.1,36.7", "8.2,41 9.7,41 9.5,39.2 8.4,39", "11,79 20,80 27,80 17,76.7", "52,71 56,75 67,77 57,71"] },
  africa: { name: "Africa", shapes: ["-6,35.8 -1,35.2 10,37.2 11,35.5 10.2,34 15,32.4 20,31 20.5,32.8 25,31.7 32,31.3 32.5,29.9 35.5,24 37.3,21 39.2,15.5 43.2,12 44,10.5 51.2,11.8 48,5 44,1.3 39.5,-4.5 39.5,-9 40.7,-14.8 35,-19.8 35.5,-24 32.8,-26 32,-29 28,-33 20,-34.8 18.3,-33.5 15,-27 11.8,-17.8 13.7,-11.5 12,-5.5 9,-1 9.7,3.7 8.5,4.5 6,4.3 4,6.4 -2,4.8 -7.7,4.4 -13,8.8 -16.8,13 -17.4,14.8 -16.3,19.5 -17,21.5 -13,27.7 -9.7,30.5 -9,33", "49.3,-12 50.4,-15.8 47,-25 44,-25 43.3,-22 44.4,-16.2"] },
  asia: { name: "Asia", shapes: [
    "68,69 67,71 71,73 73,68 75,69 75,72.5 81,73.5 88,75.3 104,77.7 113,76 113,74 127,73.3 130,71 140,72.5 152,71 160,69.7 170,70 178,69 189,66 186,64.5 179,62.5 177,64.6 170,60 164,59.9 162.5,57.5 162,55 156.8,51 155.7,56 163,61.5 160,61.7 155,59.3 143,59.3 135.3,54.8 141,53 140,48.5 135,43.5 131,42.8 127.6,39.7 129.4,37 129,35.2 126.4,34.6 126.7,37 125,39.5 121.3,39 122,40.7 118,39 122.4,37.3 119.3,35 121.9,31.5 121.5,28.2 117,23.5 110.5,21 108,21.6 105.8,19 109.3,13 107,10.4 104.8,8.7 105,10.5 102.5,12.2 100.9,13.4 99.3,10 100.4,7 103.4,4 104.2,1.4 101.3,2.8 98.3,8 98.7,12 97.5,16.5 94.3,16 94.2,18.5 91.5,22.6 87,21.3 82,16.5 80.2,13.3 79.8,10.3 77.5,8.1 74.8,13 72.8,19 72.5,21.2 70,20.8 69,22.3 67,24.8 61.5,25.1 57,26 54,26.6 51,28 48.5,30 48,29.5 50.2,26.7 51.5,25 54,24.2 56.3,26.2 57,24 59.8,22.4 55.3,17.4 52,15.6 43.5,12.7 42.7,16.5 39,21.5 35,28 34.9,29.5 34,31 36,35 36,36.7 30.5,36.4 27.5,37 26.3,39.3 29,41 35,42 41.5,41.6 48.5,41.8 49.5,40 49,37.5 54,37 53.5,40 53,42 51,44.5 53,46.8 51,47 55,51 59,51 59,55 60,60 65,67",
    "130.5,31.5 135.5,33.7 140.5,35.3 142,39.5 140.5,41.3 139.5,38.5 136.5,37 131,34.2", "140.2,42 145,43.3 142,45.3", "142,46.5 143.5,49 142.8,54 141.9,51", "120.2,23 121,22 121.8,25", "120.3,16 120.5,18.4 122.2,18.3 121.6,15.8 124,13 120.8,13.8", "122.2,7 126.4,6.5 126,9.5 123.5,8.6", "123,10.5 125.3,12.3 125,10", "80,9.6 81.8,7.3 80.3,6", "95.4,5.6 98.7,3.8 103.7,-1 106,-5.7 104,-5.6 98.7,0", "109,1.5 111.5,2.5 117,7 119,5.2 117.7,0.8 116,-4 110.2,-3", "105.5,-6.5 110.8,-6.5 114.5,-7.8 114,-8.6 106.5,-7.4", "119,-5.4 119.4,0 121,1.2 125,1.5 120.6,0.4 123,-1 121.5,-2 122.5,-5 121,-3 120.3,-5.5", "123.5,-10.2 127,-8.4 125,-9.4", "96,80 104,79 99,78.2", "139,76 149,75.2 143,73.5"] },
  oceania: { name: "Oceania", shapes: ["113.7,-22.5 114,-26 115.7,-32 115,-34.2 118,-35 124,-33 131,-31.5 135.5,-34.8 138,-33 138.2,-35.5 140,-37.8 143.5,-38.8 146.4,-39 150,-37.3 153,-31.5 153.2,-25 149,-20.5 146,-18.8 145.3,-15 142.5,-10.8 141.6,-14 140.8,-17.5 137,-15.9 135.5,-14.8 136.8,-12.2 132.6,-11.4 130,-13.5 129,-15 126,-14 122.3,-17.5 121,-19.5 117,-20.8", "144.7,-40.8 148.3,-41 147,-43.6", "172.7,-34.5 175.5,-36.8 178.4,-37.8 176,-41.4 174,-39.3 174.8,-37", "172.7,-40.6 174,-41.8 170.7,-45.8 167,-46 168.5,-44", "131,-0.8 134,-0.9 135,-3.3 141,-2.6 146,-5.6 147.8,-8.5 150.5,-10.5 144,-7.8 138,-8.2 138,-5.6 132.8,-4", "164,-20.2 167,-22.3 165,-21.8"] },
};
const NAMES = Object.keys(LAND) as Continent[];
const path = (shape: string) => `M${shape.split(" ").map((p) => { const [lon, lat] = p.split(",").map(Number); return `${((lon + 170) * 1.5).toFixed(1)} ${((84 - lat) * 1.73).toFixed(1)}`; }).join("L")}Z`;
const PATHS = Object.fromEntries(NAMES.map((n) => [n, LAND[n].shapes.map(path)])) as Record<Continent, string[]>;

export function WorldMap({ continent, defaultContinent = "europe", onContinentChange, showSwitcher = true, label, className }: WorldMapProps) {
  const id = `ax-world-map-${useId().replace(/\W/g, "")}`;
  const root = useRef<HTMLDivElement>(null), width = useWidth(root);
  const [value, setValue] = useControllable<Continent>(continent, defaultContinent, onContinentChange);
  const current = LAND[value] ? value : "europe";
  // The highlight that is fading out behind the new one
  const [layers, setLayers] = useState([{ key: 0, name: current }]);
  useEffect(() => {
    setLayers((all) => (all[all.length - 1].name === current ? all : [...all.slice(-1), { key: all[all.length - 1].key + 1, name: current }]));
    const timer = setTimeout(() => setLayers((all) => (all.length > 1 ? all.slice(-1) : all)), 480);
    return () => clearTimeout(timer);
  }, [current]);

  return (
    <div ref={root} className={cx("ax ax-world-map", className)} style={{ "--scale": width ? clamp(width / 540, 0.6, 1) : 1 } as CSSProperties}>
      <Styles id="world-map" css={css} />
      <div role="img" aria-label={typeof label === "function" ? label(current) : (label ?? `World map with ${LAND[current].name} highlighted`)}>
        <svg viewBox="0 0 540 242" aria-hidden="true">
          <defs>
            <linearGradient id={`${id}-shine`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="540" y2="200" spreadMethod="reflect"><stop stopColor="#ff93a1" /><stop offset=".16" stopColor="#ffb08f" /><stop offset=".33" stopColor="#c69bea" /><stop offset=".5" stopColor="#92a5ff" /><stop offset=".66" stopColor="#ff93a1" /><stop offset=".83" stopColor="#ffb08f" /><stop offset="1" stopColor="#c69bea" /></linearGradient>
            <filter id={`${id}-blur`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" /></filter>
          </defs>
          <g className="ax-world-map__world">{NAMES.map((n) => <path key={n} d={PATHS[n].join("")} />)}</g>
          {layers.map((l, i) => {
            const main = PATHS[l.name][0], band = { d: main, pathLength: 1000 };
            return (
              <g key={l.key} className="ax-world-map__layer" data-out={i < layers.length - 1 || undefined} data-first={l.key === 0 || undefined}>
                <mask id={`${id}-${l.key}`} maskUnits="userSpaceOnUse" x="-20" y="-20" width="580" height="282"><rect x="-20" y="-20" width="580" height="282" fill="#fff" /><path d={main} fill="#000" /></mask>
                <path className="ax-world-map__land" d={PATHS[l.name].join("")} />
                <g className="ax-world-map__bands" stroke={`url(#${id}-shine)`}>
                  <g mask={`url(#${id}-${l.key})`}><path {...band} strokeWidth="6" strokeDasharray="180 820" filter={`url(#${id}-blur)`} opacity=".6" /></g>
                  <path {...band} strokeDasharray="200 800" opacity=".35" />
                  <path {...band} strokeDasharray="140 860" opacity=".6" style={{ "--from": -30 } as CSSProperties} />
                  <path {...band} strokeDasharray="80 920" style={{ "--from": -60 } as CSSProperties} />
                </g>
              </g>
            );
          })}
        </svg>
      </div>
      {showSwitcher && <Menu id={id} value={current} onChange={(next) => next !== current && setValue(next)} />}
    </div>
  );
}

function Menu({ id, value, onChange }: { id: string; value: Continent; onChange: (next: Continent) => void }) {
  const box = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(false); // the fill shows once the pointer or an arrow key is on a row
  useOutside(open, box, () => setOpen(false));
  useEffect(() => { if (open) list.current?.focus({ preventScroll: true }); }, [open]);
  const show = () => { setActive(NAMES.indexOf(value)); setShown(false); setOpen(true); };
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const pick = (i: number) => { onChange(NAMES[i]); close(); };
  const keys = (event: KeyboardEvent) => {
    const next = moveIndex(event.key, active, NAMES.length);
    if (next !== null) { setActive(next); setShown(true); }
    else if (event.key === "Enter" || event.key === " ") pick(active);
    else if (event.key === "Escape") { event.stopPropagation(); close(); }
    else { if (event.key === "Tab") setOpen(false); return; }
    event.preventDefault();
  };
  return (
    <div ref={box} className="ax-world-map__menu" data-open={open || undefined}>
      <button ref={trigger} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-label={`Continent: ${LAND[value].name}`} onClick={() => (open ? setOpen(false) : show())} onKeyDown={(event) => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); show(); } }}>
        {LAND[value].name}<Icon name="chevron" size={13} />
      </button>
      <div ref={list} id={`${id}-list`} className="ax-world-map__list" role="listbox" tabIndex={-1} aria-label="Select a continent" aria-activedescendant={`${id}-${active}`} inert={!open} onKeyDown={keys} onPointerLeave={() => setShown(false)}>
        <span className="ax-world-map__fill" aria-hidden="true" style={{ transform: `translateY(${active * 30}px)`, opacity: shown ? 1 : 0 }} />
        {NAMES.map((n, i) => <div key={n} id={`${id}-${i}`} role="option" aria-selected={n === value} onPointerEnter={() => { setActive(i); setShown(true); }} onClick={() => pick(i)}>{LAND[n].name}{n === value && <Icon name="check" size={14} />}</div>)}
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-world-map { --world: #dfe1e5; --light: #fbfbfc; --edge: #cfd3d9; position: relative; width: 100%; } :where(.dark, [data-theme="dark"]) .ax-world-map { --world: #2b2c31; --light: #55575f; --edge: #6c6f78; }
.ax-world-map > [role="img"] > svg { display: block; width: 100%; height: auto; overflow: visible; } .ax-world-map__world { fill: var(--world); stroke: var(--world); stroke-width: 1.200; stroke-linejoin: round; }
.ax-world-map__land { fill: var(--light); stroke: var(--edge); stroke-width: .8; stroke-linejoin: round; filter: drop-shadow(0 2px 3px rgba(20, 24, 40, .16)); } .ax-world-map__layer { transform-box: fill-box; transform-origin: center; animation: ax-world-map-in .45s var(--x-ease); } .ax-world-map__layer[data-first] { animation: none; } .ax-world-map__layer[data-out] { animation: ax-world-map-out .4s ease both; }
.ax-world-map__bands path { fill: none; stroke-width: 1.500; stroke-linecap: round; stroke-linejoin: round; stroke-dashoffset: var(--from, 0); animation: ax-world-map-run 14s linear infinite; } .ax-world-map__bands g path { stroke-width: 6; }
.ax-world-map__menu { position: absolute; left: 0; top: 0; z-index: 2; transform: scale(var(--scale)); transform-origin: 0 0; } .ax-world-map__menu > button { display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 9px 0 12px; border: 0; border-radius: 15px; background: var(--x-surface); box-shadow: 0 0 0 .5px var(--x-border2), var(--x-shadow); color: var(--x-ink); font: inherit; font-weight: 500; cursor: pointer; } .ax-world-map__menu > button:focus-visible { outline: 2px solid var(--x-focus); outline-offset: 2px; } .ax-world-map__menu > button svg { color: var(--x-muted); }
.ax-world-map__list { position: absolute; left: 0; top: 0; width: 172px; padding: 4px; border-radius: 13px; outline: 0; background: var(--x-overlay); box-shadow: var(--x-pop); clip-path: inset(0 60px calc(100% - 30px) 0 round 15px); opacity: 0; visibility: hidden; transition: clip-path .28s var(--x-ease), opacity .16s, visibility 0s .28s; } .ax-world-map__menu[data-open] .ax-world-map__list { clip-path: inset(-40px round 13px); opacity: 1; visibility: visible; transition-delay: 0s; }
.ax-world-map__list > div { position: relative; display: flex; align-items: center; justify-content: space-between; height: 30px; padding: 0 9px; cursor: pointer; } .ax-world-map__list > div svg { color: var(--x-muted); } .ax-world-map__fill { position: absolute; left: 4px; right: 4px; top: 4px; height: 30px; border-radius: 9px; background: var(--x-subtle); transition: transform .18s var(--x-ease), opacity .15s; }
@keyframes ax-world-map-run { from { stroke-dashoffset: var(--from, 0); } to { stroke-dashoffset: calc(var(--from, 0) - 1000); } }
@keyframes ax-world-map-in { from { opacity: 0; transform: scale(.965); } }
@keyframes ax-world-map-out { to { opacity: 0; } }
`;
