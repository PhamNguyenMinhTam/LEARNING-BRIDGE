const melody = [48, 55, 60, 64, 45, 52, 57, 60, 41, 48, 53, 57, 43, 50, 55, 62];
const cues = { click:[64], open:[60,67], correct:[60,64,72], retry:[64,62], success:[60,67,72] };
const frequency = note => 440 * 2 ** ((note - 69) / 12);

export function createLearnerAudio(getPreferences) {
  let context, musicGain, effectGain, timer, note = 0, next = 0, lastCue = -Infinity;
  const music = new Set(), effects = new Set();

  function tone(channel, collection, pitch, start, duration, strength) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency(pitch);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(strength, start + Math.min(.04, duration / 3));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(channel);
    collection.add(oscillator);
    oscillator.onended = () => {
      collection.delete(oscillator);
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  function stopVoices(collection, delay = 0) {
    for (const voice of collection) {
      try { voice.stop(context.currentTime + delay); } catch { /* Already ended. */ }
    }
  }

  function schedule() {
    const now = context.currentTime;
    if (next < now) next = now + .03;
    while (next < now + .22) {
      tone(musicGain, music, melody[note], next, .9, .18);
      note = (note + 1) % melody.length;
      next += .58;
    }
  }

  function gain(node, level, seconds) {
    const now = context.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(level, now, seconds);
  }

  function sync() {
    if (!context) return;
    const prefs = getPreferences();
    const audible = !document.hidden && !prefs.muted && context.state === 'running';
    const playing = audible && prefs.music && prefs.musicVolume > 0;
    gain(musicGain, playing ? prefs.musicVolume / 100 : 0, .065);
    gain(effectGain, audible && prefs.effects ? prefs.effectsVolume / 100 : 0, .015);

    if (playing && !timer) {
      next = context.currentTime + .04;
      schedule();
      timer = window.setInterval(schedule, 160);
    } else if (!playing && timer) {
      clearInterval(timer);
      timer = undefined;
      stopVoices(music, document.hidden ? 0 : .24);
    }
    if (!audible || !prefs.effects || !prefs.effectsVolume) stopVoices(effects);
  }

  return {
    async activate() {
      if (!context) {
        const Audio = window.AudioContext ?? window.webkitAudioContext;
        if (!Audio) return false;
        try { context = new Audio(); } catch { return false; }
        musicGain = context.createGain();
        effectGain = context.createGain();
        musicGain.gain.value = effectGain.gain.value = 0;
        musicGain.connect(context.destination);
        effectGain.connect(context.destination);
      }
      const current = context;
      try { await current.resume(); } catch { return false; }
      if (context !== current) return false;
      sync();
      return context.state === 'running';
    },
    sync,
    cue(name) {
      const prefs = getPreferences();
      if (!context || document.hidden || prefs.muted || !prefs.effects || !prefs.effectsVolume ||
        context.state !== 'running' || context.currentTime - lastCue < .15 || effects.size > 2) return;
      lastCue = context.currentTime;
      const pitches = cues[name] ?? cues.click;
      pitches.slice(0, 4 - effects.size).forEach((pitch, i) =>
        tone(effectGain, effects, pitch, context.currentTime + .006 + i * .075, .23, .19));
    },
    pause() {
      if (!context) return;
      clearInterval(timer);
      timer = undefined;
      stopVoices(music);
      stopVoices(effects);
    },
    dispose() {
      this.pause();
      if (context) void context.close().catch(() => {});
      context = undefined;
    }
  };
}
