/**
 * FILE: scripts/store/manifest.mjs
 * PURPOSE: The rules of the Microsoft Store package, without doing anything: its version number, its manifest, its
 *          pictures, what of the studio goes inside, and the licence of every part.
 * OVERVIEW: storeVersion(v)  0.69.0 -> 1.69.0.0. The Store wants four numbers, the first not 0 and the last 0 (it keeps that one for
 *                            itself), so the first number is always one higher than the studio's own.
 *           manifestXml(id)  AppxManifest.xml. The app is an ordinary Windows program (packagedClassicApp, mediumIL), which needs the
 *                            restricted capability runFullTrust. It asks for nothing else.
 *           LOGOS            every picture's file name and size. staged(path) says whether a public file goes into the package.
 *           PARTS            what the package brings along, with its licence and where its source is (licences/PARTS.txt).
 * DEPENDENCIES: none
 * USAGE: import { ... } from "./manifest.mjs" (scripts/store/build.mjs, test/store.test.mjs)
 */

/** The Store's version of ours. Goes up whenever ours does. @param {string} version */
export function storeVersion(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`"${version}" is not a release version: the Store takes finished versions only, such as 0.69.0.`);
  const [major, minor, patch] = m.slice(1).map(Number);
  if (major + 1 > 65535 || minor > 65535 || patch > 65535) throw new Error(`"${version}": the Store allows no number above 65535.`);
  return `${major + 1}.${minor}.${patch}.0`;
}

const xml = (/** @type {string} */ s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** What is still missing or wrong in identity.json, in words; [] when it is ready for the Store. @param {Record<string, any>} id */
export function identityProblems(id) {
  const out = [];
  if (!/^[A-Za-z0-9.-]{3,50}$/.test(id.name || "")) out.push("name: 3 to 50 letters, digits, dots and dashes (Package/Identity/Name)");
  if (!/^CN=./.test(id.publisher || "")) out.push("publisher: begins with CN= (Package/Identity/Publisher)");
  if (!id.publisherDisplayName) out.push("publisherDisplayName: empty (Package/Properties/PublisherDisplayName)");
  if (!id.displayName) out.push("displayName: empty (the name you reserved)");
  for (const k of ["name", "publisher", "publisherDisplayName"]) if (/PLACEHOLDER/.test(id[k] || "")) out.push(`${k}: still the placeholder`);
  return out;
}

/** The oldest Windows it installs on (10 version 2004: the first with packagedClassicApp) and the newest it was looked at on. */
export const WINDOWS = { min: "10.0.19041.0", tested: "10.0.26100.0" };

/** @param {{name: string, publisher: string, publisherDisplayName: string, displayName: string}} id @param {string} version the studio's own */
export function manifestXml(id, version) {
  return `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:uap10="http://schemas.microsoft.com/appx/manifest/uap/windows10/10"
  xmlns:desktop="http://schemas.microsoft.com/appx/manifest/desktop/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap uap10 desktop rescap">
  <Identity Name="${xml(id.name)}" Publisher="${xml(id.publisher)}" Version="${storeVersion(version)}" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>${xml(id.displayName)}</DisplayName>
    <PublisherDisplayName>${xml(id.publisherDisplayName)}</PublisherDisplayName>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="${WINDOWS.min}" MaxVersionTested="${WINDOWS.tested}" />
  </Dependencies>
  <Resources>
    <Resource Language="en-US" />
    <Resource Language="ja-JP" />
  </Resources>
  <Applications>
    <Application Id="LazycowStudio" Executable="${EXE}" uap10:RuntimeBehavior="packagedClassicApp" uap10:TrustLevel="mediumIL">
      <uap:VisualElements DisplayName="${xml(id.displayName)}" Description="ms-resource:Description" BackgroundColor="${YELLOW}"
        Square150x150Logo="Assets\\Square150x150Logo.png" Square44x44Logo="Assets\\Square44x44Logo.png">
        <uap:DefaultTile Wide310x150Logo="Assets\\Wide310x150Logo.png" Square71x71Logo="Assets\\Square71x71Logo.png" Square310x310Logo="Assets\\Square310x310Logo.png" />
      </uap:VisualElements>
      <Extensions>
        <desktop:Extension Category="windows.startupTask" Executable="${SIGN_IN_EXE}" uap10:RuntimeBehavior="packagedClassicApp" uap10:TrustLevel="mediumIL">
          <desktop:StartupTask TaskId="LazycowStudioAtSignIn" Enabled="false" DisplayName="${xml(id.displayName)}" />
        </desktop:Extension>
      </Extensions>
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
</Package>
`;
}
export const EXE = "Lazycow.exe";
export const SIGN_IN_EXE = "LazycowAtSignIn.exe";  // the same program: its name says that no page is opened
export const YELLOW = "#FFD23F";  // the brand's (scripts/brand-icons.mjs)

/** The app's one line in Windows, in both languages. */
export const DESCRIPTION = {
  "en-US": "Turn your own footage into short vertical videos, on your own computer.",
  "ja-JP": "撮りためた動画から、縦型のショート動画をこのパソコンで作ります。",
};

/** Every picture: { file, w, h, mark } where mark is the cow's share of the shorter side. */
export const LOGOS = (() => {
  const out = [], scales = [100, 125, 150, 200, 400];
  const tile = (/** @type {string} */ name, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ mark) => {
    for (const s of scales) out.push({ file: `${name}.scale-${s}.png`, w: Math.round((w * s) / 100), h: Math.round((h * s) / 100), mark });
  };
  tile("StoreLogo", 50, 50, 1);
  tile("Square44x44Logo", 44, 44, 1);
  tile("Square71x71Logo", 71, 71, 0.72);
  tile("Square150x150Logo", 150, 150, 0.6);
  tile("Wide310x150Logo", 310, 150, 0.68);
  tile("Square310x310Logo", 310, 310, 0.6);
  // The taskbar, the Start list and Alt+Tab; "unplated" stands on the bar itself, with no square behind it.
  for (const n of [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256]) {
    for (const form of ["", "_altform-unplated", "_altform-lightunplated"]) out.push({ file: `Square44x44Logo.targetsize-${n}${form}.png`, w: n, h: n, mark: 1 });
  }
  return out;
})();

/* What of the public repository is of no use to an installed app: tests, the README's pictures, what other ways of installing
   need, and the makers' tools. Everything else goes in, so a new file is never forgotten. */
const LEFT_OUT = [
  /^\.(?!env\.example$)/, /^(test|py\/tests|packages|docs\/(img|media)|scripts\/(bootstrap|howto|store))\//, /\.test\.mjs$/,
  /^(Dockerfile|compose\.yaml|glama\.json|CITATION\.cff|Start Lazycow\..*)$/,
  /^scripts\/(build-|docs-gifs|howto-|release|brand-icons|geo-|setup\.mjs|public-export)/,
  /(^|\/)(\.env(\.local)?|__pycache__|node_modules|\.remotion-public)(\/|$)/,
];
/** Whether a file of the public export goes into the package. @param {string} path with forward slashes */
export const staged = (path) => path === "scripts/store/start.mjs" || !LEFT_OUT.some((re) => re.test(path));

/** Everything the package brings: { folder, name, licence, source, note }. build.mjs writes it into licences/PARTS.txt. */
export const PARTS = [
  { folder: "app", name: "Lazycow Studio", licence: "Apache-2.0 (app/LICENSE, app/NOTICE)", source: "https://github.com/kensaurus/lazycow-studio" },
  { folder: "app/node_modules/@remotion, app/node_modules/remotion", name: "Remotion", licence: "Remotion License: free for people and for companies of up to three; a larger company needs its own licence (app/node_modules/remotion/LICENSE.md)",
    source: "https://github.com/remotion-dev/remotion", note: "Not open source. Its terms allow it inside an app like this one." },
  { folder: "app/node_modules/@remotion/compositor-win32-x64-msvc", name: "FFmpeg, as Remotion builds it", licence: "GPL-2.0-or-later", source: "https://github.com/remotion-dev/rust-ffmpeg" },
  { folder: "app/node_modules/.remotion", name: "Chrome Headless Shell, as Remotion builds it from Chromium", licence: "BSD-3-Clause and the licences in its own licence file", source: "https://github.com/remotion-dev/remotion/tree/main/packages/chrome-compile" },
  { folder: "app/node_modules", name: "The other Node packages", licence: "Mostly MIT, Apache-2.0, BSD and ISC: each has its own licence file in its folder", source: "https://www.npmjs.com" },
  { folder: "node", name: "Node.js", licence: "MIT and the licences in node/LICENSE", source: "https://github.com/nodejs/node" },
  { folder: "python", name: "Python, built by python-build-standalone", licence: "PSF-2.0 (python/LICENSE.txt)", source: "https://github.com/astral-sh/python-build-standalone" },
  { folder: "python/Lib/site-packages", name: "The Python packages", licence: "Listed in app/docs/THIRD_PARTY_NOTICES.md; each has its licence in its .dist-info folder", source: "https://pypi.org",
    note: "Under the LGPL, as separate files that can be replaced: soxr, libheif (pillow-heif) and LibRaw (rawpy)." },
  { folder: "ffmpeg", name: "FFmpeg", licence: "GPL-3.0 (ffmpeg/LICENSE)", source: "ffmpeg/SOURCE.txt" },
  { folder: "models", name: "CLIP ViT-B/32 by OpenAI, LAION's aesthetic head, YuNet by OpenCV Zoo", licence: "MIT, all three", source: "https://github.com/openai/CLIP, https://github.com/LAION-AI/aesthetic-predictor, https://github.com/opencv/opencv_zoo" },
  { folder: "app/public/fonts", name: "Fonts", licence: "SIL Open Font License 1.1", source: "https://fonts.google.com" },
];
export const partsText = () => ["What this package brings along, and under which licence.", "", ...PARTS.flatMap((p) => [p.name, `  folder:  ${p.folder}`, `  licence: ${p.licence}`, `  source:  ${p.source}`, ...(p.note ? [`  note:    ${p.note}`] : []), ""])].join("\r\n");
