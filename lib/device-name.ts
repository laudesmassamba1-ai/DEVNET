/** « Firefox sur Linux » : ce que la chaîne du navigateur permet de dire, sans plus. */
export function deviceName(agent: string): string {
  const has = (one: RegExp) => one.test(agent);
  const system = has(/iPhone/) ? "iPhone" : has(/iPad/) ? "iPad" : has(/Android/) ? "Android" : has(/Windows/) ? "Windows"
    : has(/CrOS/) ? "ChromeOS" : has(/Mac OS X|Macintosh/) ? "Mac" : has(/Linux/) ? "Linux" : "";
  const app = has(/DevNet|Tauri/i) ? "Application DevNet" : has(/Edg\//) ? "Edge" : has(/OPR\//) ? "Opera" : has(/SamsungBrowser/) ? "Samsung Internet"
    : has(/Firefox|FxiOS/) ? "Firefox" : has(/Chrome|CriOS/) ? "Chrome" : has(/Safari/) ? "Safari" : "";
  return app && system ? `${app} sur ${system}` : app || system || "Appareil inconnu";
}
