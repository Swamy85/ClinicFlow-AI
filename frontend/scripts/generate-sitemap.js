import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import process from "node:process";
import doctors from "../src/features/doctors/doctorData.js";

const sitemapPath = new URL("../public/sitemap.xml", import.meta.url);
const robotsPath = new URL("../public/robots.txt", import.meta.url);
const envFilePaths = ["../.env", "../.env.local"].map(
  (path) => new URL(path, import.meta.url),
);
const envFileValues = envFilePaths
  .filter((path) => existsSync(path))
  .map(
    (path) =>
      readFileSync(path, "utf8")
        .match(/^\s*VITE_SITE_URL\s*=\s*['"]?([^'"\r\n]*)/m)?.[1]
        ?.trim() || "",
  );
const configuredSiteUrl =
  process.env.VITE_SITE_URL?.trim() || envFileValues[1] || envFileValues[0];

if (!configuredSiteUrl) {
  if (existsSync(sitemapPath)) {
    unlinkSync(sitemapPath);
  }

  if (existsSync(robotsPath)) {
    const robotsContent = readFileSync(robotsPath, "utf8")
      .replace(/^Sitemap:.*\r?\n?/gm, "")
      .trimEnd();
    writeFileSync(robotsPath, `${robotsContent}\n`);
  }

  console.warn("VITE_SITE_URL is unset; sitemap generation is skipped.");
  process.exit(0);
}

const siteUrl = new URL(configuredSiteUrl);
const hostname = siteUrl.hostname.toLowerCase();
const isLocalHost =
  hostname === "localhost" ||
  hostname.endsWith(".localhost") ||
  hostname === "127.0.0.1" ||
  hostname === "[::1]";
const isReservedPlaceholder =
  hostname.endsWith(".example") ||
  hostname.endsWith(".invalid") ||
  hostname.endsWith(".test") ||
  ["example.com", "example.net", "example.org"].includes(hostname);
const hasOnlyTrailingSlashes = siteUrl.pathname.replace(/\/+$/, "") === "";

if (
  !["http:", "https:"].includes(siteUrl.protocol) ||
  isLocalHost ||
  isReservedPlaceholder ||
  siteUrl.username ||
  siteUrl.password ||
  !hasOnlyTrailingSlashes ||
  siteUrl.search ||
  siteUrl.hash
) {
  throw new Error(
    "VITE_SITE_URL must be a production http(s) origin without credentials, query, or fragment.",
  );
}

const siteOrigin = siteUrl.origin;

const publicPaths = [
  "/",
  "/about",
  "/services",
  "/specialties",
  "/doctors",
  ...doctors
    .filter(
      (doctor) =>
        doctor.isPublic === true &&
        doctor.isDemo !== true &&
        typeof doctor.id === "string" &&
        /^[a-z0-9-]+$/i.test(doctor.id),
    )
    .map((doctor) => `/doctors/${encodeURIComponent(doctor.id)}`),
  "/contact",
  "/faq",
  "/privacy-policy",
  "/terms",
];

const sitemapEntries = publicPaths
  .map((path) => `  <url><loc>${new URL(path, `${siteOrigin}/`).href}</loc></url>`)
  .join("\n");

writeFileSync(
  sitemapPath,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`,
);

const robotsContent = readFileSync(robotsPath, "utf8")
  .replace(/^Sitemap:.*\r?\n?/gm, "")
  .trimEnd();

writeFileSync(
  robotsPath,
  `${robotsContent}\nSitemap: ${new URL("/sitemap.xml", `${siteOrigin}/`).href}\n`,
);

console.info(`Generated sitemap for ${siteOrigin}.`);
