export function resolveApiBaseUrl(
  value: string | undefined,
  development: boolean,
) {
  const configured =
    value ?? (development ? "http://localhost:3000/api/v1" : "");
  const url = URL.parse(configured);

  if (
    !url ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/\/api\/v1\/?$/.test(url.pathname)
  ) {
    throw new Error(
      "VITE_API_BASE_URL must be an HTTP or HTTPS URL ending in /api/v1.",
    );
  }

  return url.href.replace(/\/$/, "");
}
