// Steg 2 av 3: exporterar mallarna ur Photoshop: bakgrund (allt under skärmen), skärmens
// form (vit platshållare) och varje synligt lager ovanför skärmen för sig. Originalet
// stängs utan att sparas. Justeringslager (kurvor m.m.) hoppas över.
// Kör från repots rot:
//   osascript -e "tell application id \"com.adobe.Photoshop\" to do javascript file (POSIX file \"$PWD/scripts/case-mockups/export.jsx\")"
#target photoshop
app.displayDialogs = DialogModes.NO;
var OUT = Folder("~/.case-mockups").fsName;
var cf = new File(OUT + "/config.json"); cf.open("r"); var config = eval("(" + cf.read() + ")"); cf.close();
var log = [];

function q(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'; }

function flatten(container, ancestors, out) {
  for (var i = 0; i < container.layers.length; i++) {
    var l = container.layers[i];
    if (l.typename === "LayerSet") { flatten(l, ancestors.concat([l]), out); continue; }
    // Klippt lager (grouped): basen är närmaste oklippta lager under i samma grupp.
    var base = null;
    if (l.grouped) for (var j = i + 1; j < container.layers.length; j++) if (!container.layers[j].grouped) { base = container.layers[j]; break; }
    out.push({ layer: l, ancestors: ancestors, base: base });
  }
  return out;
}
function effVisible(e) { if (!e.layer.visible) return false; for (var i = 0; i < e.ancestors.length; i++) if (!e.ancestors[i].visible) return false; return true; }
function savePng(doc, path) { var o = new PNGSaveOptions(); o.compression = 6; doc.saveAs(new File(path), o, true, Extension.LOWERCASE); }
function saveJpg(doc, path) { var o = new JPEGSaveOptions(); o.quality = 10; o.embedColorProfile = true; doc.saveAs(new File(path), o, true, Extension.LOWERCASE); }
function only(flat, e) {
  for (var i = 0; i < flat.length; i++) flat[i].layer.visible = false;
  e.layer.visible = true;
  for (var j = 0; j < e.ancestors.length; j++) e.ancestors[j].visible = true;
  // Klippningen görs i webbläsaren mot clip.png (basens form), så lagret exporteras oklippt.
  if (e.base) e.layer.grouped = false;
}
function saveClip(flat, e, dir) {
  for (var i = 0; i < flat.length; i++) if (flat[i].layer === e.base) { only(flat, flat[i]); savePng(doc, dir + "/clip.png"); return; }
  throw new Error("Hittar inte klippbasen för " + e.layer.name);
}
function replaceContents(layer, file) {
  app.activeDocument.activeLayer = layer;
  var d = new ActionDescriptor();
  d.putPath(charIDToTypeID("null"), file);
  executeAction(stringIDToTypeID("placedLayerReplaceContents"), d, DialogModes.NO);
}

for (var c = 0; c < config.length; c++) {
  var t = config[c];
  var doc = app.open(new File(t.path));
  try {
    if (doc.mode !== DocumentMode.RGB) doc.changeMode(ChangeMode.RGB);
    if (doc.bitsPerChannel !== BitsPerChannelType.EIGHT) doc.bitsPerChannel = BitsPerChannelType.EIGHT;
    var flat = flatten(doc, [], []);
    var vis = []; for (var i = 0; i < flat.length; i++) vis.push(flat[i].layer.visible);
    var k = -1;
    for (var i = 0; i < flat.length; i++) if (effVisible(flat[i]) && flat[i].layer.kind === LayerKind.SMARTOBJECT && flat[i].layer.name === t.so) { k = i; break; }
    if (k < 0) throw new Error("Hittar inte " + t.so);
    var above = []; for (var i = 0; i < k; i++) if (effVisible(flat[i]) && flat[i].layer.opacity > 0) above.push(flat[i]);
    var so = flat[k];
    var soBlend = String(so.layer.blendMode), soOpacity = so.layer.opacity;

    // 1. Bakgrund: skärmen och allt ovanför dolt.
    so.layer.visible = false;
    for (var i = 0; i < above.length; i++) above[i].layer.visible = false;
    saveJpg(doc, t.dir + "/bg.jpg");

    // 2. Lagren ovanför, ett i taget, i normal blandning (blandningen görs i webbläsaren).
    var layers = [], skipped = [];
    for (var i = above.length - 1; i >= 0; i--) {
      var e = above[i];
      var kind = String(e.layer.kind), blend = String(e.layer.blendMode), op = e.layer.opacity;
      if (e.layer.kind !== LayerKind.NORMAL && e.layer.kind !== LayerKind.SMARTOBJECT) { skipped.push(q(e.layer.name + " (" + kind + ")")); continue; }
      only(flat, e);
      var fname = "layer-" + layers.length + ".png";
      try { e.layer.blendMode = BlendMode.NORMAL; e.layer.opacity = 100; } catch (err) {}
      savePng(doc, t.dir + "/" + fname);
      layers.push("{\"file\":" + q(fname) + ",\"name\":" + q(e.layer.name) + ",\"kind\":" + q(kind) + ",\"blend\":" + q(blend) + ",\"opacity\":" + op + ",\"clipped\":" + Boolean(e.base) + "}");
    }

    // 3. Skärmens form: smarta objektet med vit platshållare, ensamt.
    only(flat, so);
    so.layer.blendMode = BlendMode.NORMAL; so.layer.opacity = 100;
    replaceContents(so.layer, new File(t.dir + "/_white.png"));
    savePng(doc, t.dir + "/screen.png");
    var clipped = Boolean(so.base);
    if (clipped) saveClip(flat, so, t.dir);

    log.push("{\"id\":" + q(t.id) + ",\"ok\":true,\"soBlend\":" + q(soBlend) + ",\"soOpacity\":" + soOpacity + ",\"clipped\":" + clipped + ",\"skipped\":[" + skipped.join(",") + "],\"layers\":[" + layers.join(",") + "]}");
  } catch (err) {
    log.push("{\"id\":" + q(t.id) + ",\"ok\":false,\"error\":" + q(err.message + " line " + err.line) + "}");
  }
  doc.close(SaveOptions.DONOTSAVECHANGES);
}
var lf = new File(OUT + "/result.json"); lf.open("w"); lf.write("[" + log.join(",\n") + "]"); lf.close();
"done";
