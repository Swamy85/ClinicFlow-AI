import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const defaultMetadata = {
  title: "ClinicFlow AI | Smarter Clinic Management",
  description:
    "Discover ClinicFlow AI, a clinic-management project designed to bring patient, doctor and clinic-team workflows together.",
};

function getValidSiteOrigin(value) {
  if (!value) return "";

  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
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
    const hasOnlyTrailingSlashes = url.pathname.replace(/\/+$/, "") === "";

    if (
      !["http:", "https:"].includes(url.protocol) ||
      isLocalHost ||
      isReservedPlaceholder ||
      url.username ||
      url.password ||
      !hasOnlyTrailingSlashes ||
      url.search ||
      url.hash
    ) {
      return "";
    }

    return url.origin;
  } catch {
    return "";
  }
}

function setMeta(attribute, key, value) {
  const elements = document.head.querySelectorAll(
    `meta[${attribute}="${key}"]`,
  );

  if (!value) {
    elements.forEach((element) => element.remove());
    return;
  }

  let element = elements[0];

  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }

  elements.forEach((duplicate) => {
    if (duplicate !== element) duplicate.remove();
  });

  element.setAttribute("content", value);
}

function setCanonical(url) {
  const elements = document.head.querySelectorAll('link[rel="canonical"]');

  if (!url) {
    elements.forEach((element) => element.remove());
    return;
  }

  let element = elements[0];

  if (!element) {
    element = document.createElement("link");
    element.setAttribute("rel", "canonical");
    document.head.appendChild(element);
  }

  elements.forEach((duplicate) => {
    if (duplicate !== element) duplicate.remove();
  });

  element.setAttribute("href", url);
}

function resolveImageUrl(image, siteOrigin) {
  if (!image) return "";

  try {
    const imageUrl = new URL(image, siteOrigin ? `${siteOrigin}/` : undefined);
    return ["http:", "https:"].includes(imageUrl.protocol)
      ? imageUrl.href
      : "";
  } catch {
    return "";
  }
}

function applyMetadata(
  { title, description, image, type = "website", robots },
  pathname,
  siteOrigin,
) {
  const pageTitle = title || defaultMetadata.title;
  const pageDescription = description || defaultMetadata.description;
  const canonicalUrl = siteOrigin
    ? new URL(pathname, `${siteOrigin}/`).href
    : "";
  const imageUrl = resolveImageUrl(image, siteOrigin);

  document.title = pageTitle;

  setMeta("name", "description", pageDescription);
  setMeta("name", "robots", robots);
  setMeta("property", "og:title", pageTitle);
  setMeta("property", "og:description", pageDescription);
  setMeta("property", "og:type", type);
  setMeta("property", "og:url", canonicalUrl);
  setMeta("property", "og:site_name", "ClinicFlow AI");
  setMeta("property", "og:image", imageUrl);
  setMeta("name", "twitter:card", imageUrl ? "summary_large_image" : "summary");
  setMeta("name", "twitter:title", pageTitle);
  setMeta("name", "twitter:description", pageDescription);
  setMeta("name", "twitter:image", imageUrl);
  setCanonical(canonicalUrl);
}

function SEO({ title, description, image, type, robots }) {
  const { pathname } = useLocation();
  const siteOrigin = getValidSiteOrigin(import.meta.env.VITE_SITE_URL?.trim());

  useEffect(() => {
    applyMetadata(
      { title, description, image, type, robots },
      pathname,
      siteOrigin,
    );
  }, [description, image, pathname, robots, siteOrigin, title, type]);

  return null;
}

export default SEO;
