// Steg 1 av 3: läser mallarna med ag-psd, skriver vita PNG:er i smarta objektets storlek och config.json för Photoshop-skriptet.
// Kör: node scripts/case-mockups/prep.cjs  (lägg till nya mallar i T nedan)
const { readPsd, initializeCanvas } = require("ag-psd");
const fs = require("fs");
const zlib = require("zlib");
initializeCanvas(() => { throw 0; }, (w, h) => ({ width: w, height: h, data: { length: 0 } }));

const OUT = require("os").homedir() + "/.case-mockups";
const M = process.env.HOME + "/Milou Dropbox/Internal assets/Designer resources/Mockup templates/";
const T = [
  { id: "macbook-silver", label: "MacBook", category: "Dator", file: "Laptops/Macbook-Mockup-PIXEDEN/001-MacBook-Silver.psd", so: "PUT YOUR SCREEN HERE" },
  { id: "imac-pro", label: "iMac", category: "Dator", file: "Desktops/iMac-Pro-Mockup-PIXEDEN/iMac-Pro-Mockup.psd", so: "PUT YOUR SCREEN HERE" },
  { id: "ipad-landscape", label: "iPad liggande", category: "Surfplatta", file: "Plattor/iPad-2-Air-Gravity-Mockup-PIXEDEN/002-iPad-Landscape.psd", so: "PUT YOUR DESIGN HERE" },
  { id: "iphone-x", label: "iPhone", category: "Mobil", file: "Mobile/iPhone-X-Mockup-PIXEDEN/iPhone-X-Mockup.psd", so: "PUT YOUR SCREEN HERE" },
  { id: "flagga", label: "Beachflagga", category: "Print", file: "Print/MD142_Flag_Rounded_Corner/Flag_Mockup_1.psd", so: "Project" },
];

function png(w, h) {
  const row = Buffer.alloc(w * 3 + 1, 255); row[0] = 0;
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const tbl = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tbl[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = tbl[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cc = Buffer.alloc(4); cc.writeUInt32BE(crc(td)); return Buffer.concat([l, td, cc]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const config = [];
for (const t of T) {
  const p = readPsd(fs.readFileSync(M + t.file), { skipLayerImageData: true, skipCompositeImageData: true, skipThumbnail: true, skipLinkedFilesData: true });
  const flat = [];
  (function w(ls, vis) { for (const l of ls || []) { const v = vis && !l.hidden; if (l.children) w(l.children, v); else flat.push({ l, v }); } })(p.children, true);
  const so = flat.filter((x) => x.v && x.l.placedLayer && x.l.name === t.so).pop().l;
  const dir = `${OUT}/${t.id}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/_white.png`, png(Math.round(so.placedLayer.width), Math.round(so.placedLayer.height)));
  config.push({ ...t, path: M + t.file, dir, width: p.width, height: p.height, quad: so.placedLayer.nonAffineTransform ?? so.placedLayer.transform, aspect: so.placedLayer.width / so.placedLayer.height });
  console.log(t.id, p.width, p.height, so.placedLayer.width, so.placedLayer.height);
}
fs.writeFileSync(`${OUT}/config.json`, JSON.stringify(config, null, 1));
