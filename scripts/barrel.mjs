// Writes src/index.ts from the exports of every component file: npm run barrel
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const FOLDERS = [["components", "Components"], ["motion", "Motion"], ["blocks", "Blocks"], ["illustrations", "Illustrations"], ["screens", "Screens"]];
// Names that were taken when a file came in; other clashes get the component's name in front
const RENAMES = JSON.parse(readFileSync(new URL("./renames.json", import.meta.url), "utf8"));
const pascal = (slug) => slug.split("-").map((s) => s[0].toUpperCase() + s.slice(1)).join("");

/** Names a file exports: { values, types } */
export function exportsOf(code) {
  const values = new Set(), types = new Set();
  for (const m of code.matchAll(/^export (?:declare )?(?:async )?(function|const|let|class|type|interface) (\w+)/gm)) (/type|interface/.test(m[1]) ? types : values).add(m[2]);
  for (const m of code.matchAll(/^export (type )?\{([^}]*)\}/gm)) for (const part of m[2].split(",").map((s) => s.trim()).filter(Boolean)) {
    const type = m[1] || part.startsWith("type ");
    (type ? types : values).add(part.replace(/^type /, "").split(" as ").pop());
  }
  return { values: [...values], types: [...types] };
}

// The same type in every original that takes an icon: exported once
const SHARED = new Set(["HugeIcon"]);
const seen = new Map();
let out = "// Written by scripts/barrel.mjs – run `npm run barrel` after adding a component.\n// Import single files (agent-ui/components/<name>) to keep bundles small.\n";
for (const [folder, title] of FOLDERS) {
  const files = readdirSync(new URL(`../src/${folder}`, import.meta.url)).filter((f) => f.endsWith(".tsx")).sort();
  if (files.length) out += `\n// ${title}\n`;
  for (const file of files) {
    const slug = file.slice(0, -4);
    const found = exportsOf(readFileSync(new URL(`../src/${folder}/${file}`, import.meta.url), "utf8"));
    const [values, types] = [found.values, found.types].map((all) => all.filter((n) => !(SHARED.has(n) && seen.has(n))));
    const name = (n) => {
      let as = RENAMES[slug]?.[n] ?? n;
      if (seen.has(as)) { console.warn(`${n} in ${slug} is already exported by ${seen.get(as)} – exported as ${pascal(slug)}${n}`); as = pascal(slug) + n; }
      if (seen.has(as)) throw new Error(`${as} is exported twice: ${seen.get(as)} and ${slug}`);
      seen.set(as, slug);
      return as === n ? n : `${n} as ${as}`;
    };
    if (values.length) out += `export { ${values.map(name).join(", ")} } from "./${folder}/${slug}";\n`;
    if (types.length) out += `export type { ${types.map(name).join(", ")} } from "./${folder}/${slug}";\n`;
  }
}
writeFileSync(new URL("../src/index.ts", import.meta.url), out);
console.log(`${seen.size} exports`);
