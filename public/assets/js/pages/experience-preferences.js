const key = 'learning-bridge-learner-experience';
const defaults = { bri:true, reduced:false, music:false, effects:false, musicVolume:18, effectsVolume:26, muted:false, invited:false };

export function readPreferences() {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(key)) ?? {}; } catch { /* Private mode or corrupt data. */ }
  return Object.fromEntries(Object.entries(defaults).map(([name, fallback]) => {
    const value = stored[name];
    if (typeof fallback === 'boolean') return [name, typeof value === 'boolean' ? value : fallback];
    return [name, Number.isInteger(value) && value >= 0 && value <= 100 ? value : fallback];
  }));
}

export function savePreferences(preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(Object.keys(defaults).map(name => [name, preferences[name]]))));
  } catch { /* Controls still work for the current visit. */ }
}
