export function parseHttpUrl(value) {
  const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1];
  if (!authority || authority.includes('@') || /[\x00-\x20\x7f\\]/.test(value)) return null;
  try {
    const parsed = new URL(value);
    return parsed.username || parsed.password ? null : parsed;
  } catch {
    return null;
  }
}
