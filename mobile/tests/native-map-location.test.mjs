import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { inspectProject, mobileRoot } from "../scripts/check-ios.mjs";

// Source/JS-contract tests only. Native compilation, system permission dialogs
// and actual device positions require the separate Mac/iPhone verification.
const scene = fs.readFileSync(path.join(mobileRoot, "ios/App/App/SceneDelegate.swift"), "utf8");
const script = scene.match(/let mapLocationSource = """\r?\n([\s\S]*?)\r?\n\s*"""/)?.[1];
const production = ["https://jagdlatein.de", "https://www.jagdlatein.de"];
const sandbox = ["https://jagdlatein-sandbox.vercel.app"];
function run(origins, origin, main = true) {
  const window = { location: { origin } }; window.top = main ? window : {};
  vm.runInNewContext(script.replace("\\(originsJSON)", JSON.stringify(origins)), { window }); return window;
}

test("One-shot map location declares a specific foreground purpose without background or Always access", async () => {
  const { info } = await inspectProject();
  assert.match(info.NSLocationWhenInUseUsageDescription, /Revierkarte/);
  assert.match(info.NSLocationWhenInUseUsageDescription, /Mein Standort/);
  assert.match(info.NSLocationWhenInUseUsageDescription, /GPS/);
  assert.match(info.NSLocationWhenInUseUsageDescription, /bereits erteilter Freigabe auch beim Öffnen/);
  assert.match(info.NSLocationWhenInUseUsageDescription, /Genauigkeit/);
  assert.match(info.NSLocationWhenInUseUsageDescription, /einmalig/);
  assert.match(info.NSLocationWhenInUseUsageDescription, /ausdrückliche Übernahme/);
  assert.match(info.NSLocationWhenInUseUsageDescription, /Im Konto speichern/);
  assert.equal(info.NSLocationAlwaysAndWhenInUseUsageDescription, undefined);
  assert.equal(info.NSLocationAlwaysUsageDescription, undefined);
  assert.equal(info.UIBackgroundModes?.includes("location") ?? false, false);
  assert.doesNotMatch(scene, /CLLocationManager|requestAlwaysAuthorization|startUpdatingLocation|watchPosition\(|requestGeolocationPermissionFor/);
});

test("The versioned map capability is injected with the existing environment policy, without requesting anything", () => {
  assert.ok(script);
  assert.match(scene, /\.filter \{ WebsitePolicy\.isWebsiteURL\(\$0\) \}/);
  assert.match(scene, /source: mapLocationSource, injectionTime: \.atDocumentStart, forMainFrameOnly: true/);
  assert.doesNotMatch(script, /fetch\(|postMessage|geolocation|getCurrentPosition|cookie|localStorage|sessionStorage/);
  assert.deepEqual(Object.keys(run(production, production[0])), ["location", "top"]);
});

test("The actual script exposes only an immutable own-origin main-frame capability", () => {
  for (const origin of production) {
    const window = run(production, origin);
    assert.deepEqual(Object.getOwnPropertyDescriptor(window, "jagdlateinMapLocationV1"), {
      value: true, writable: false, configurable: false, enumerable: false,
    });
    assert.equal(Reflect.set(window, "jagdlateinMapLocationV1", false), false);
    assert.equal(Reflect.deleteProperty(window, "jagdlateinMapLocationV1"), false);
    assert.equal(run(production, origin, false).jagdlateinMapLocationV1, undefined);
    assert.equal(run(sandbox, origin).jagdlateinMapLocationV1, undefined);
  }
  assert.equal(run(sandbox, sandbox[0]).jagdlateinMapLocationV1, true);
  for (const origin of [sandbox[0], "http://jagdlatein.de", "https://jagdlatein.de.evil.test", "https://evil.test", "null"]) {
    assert.equal(run(production, origin).jagdlateinMapLocationV1, undefined, origin);
  }
});
