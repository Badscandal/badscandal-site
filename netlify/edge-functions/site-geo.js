/* 19 Dec 2026: the visitor's country on the rest of the site, so js/i18n.js can open in Portuguese from Brazil
   and in Spanish from Spanish-speaking Latin America (Luke: "make this site wide"). The same function as the
   song pages' (song-geo.js): it writes <html data-geo="">, and any failure passes the page through untouched,
   in which case the device language decides as before. A new page that loads js/i18n.js: add data-geo="" to
   its <html> and its three URL shapes here (tests/site-language.test.mjs fails otherwise). */
export { default } from "./song-geo.js";

export const config = { path: [
  "/", "/index.html",
  "/plugin", "/plugin.html", "/plugin/",
  "/updatecleanslate", "/updatecleanslate.html", "/updatecleanslate/",
] };
