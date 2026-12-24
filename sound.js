// The sounds of the game. The browser makes them from oscillators and noise, so there are no audio files.
const sound = (() => {
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // pentatonic, like many Vietnamese folk songs
  const note = (step, base = 392) => base * 2 ** (step / 12);

  function envelope(audio, out, points) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, points[0][0]);
    for (const [at, value] of points) gain.gain.linearRampToValueAtTime(Math.max(value, 0.0001), at);
    gain.connect(out);
    return gain;
  }

  function hiss(audio, seconds) {
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    return source;
  }

  function wobble(audio, target, rate, depth, from, to) {
    const slow = audio.createOscillator(), amount = audio.createGain();
    slow.frequency.value = rate; amount.gain.value = depth;
    slow.connect(amount).connect(target);
    slow.start(from); slow.stop(to);
  }

  const voices = {
    // A rough low voice through three filters that open and close like a mouth: m-oo-m.
    moo(audio, out, t) {
      const end = t + 1.5, gain = envelope(audio, out, [[t, 0], [t + 0.16, 0.36], [t + 0.5, 0.66], [t + 1, 0.54], [end, 0]]);
      const mouth = audio.createBiquadFilter();
      mouth.type = 'lowpass'; mouth.Q.value = 1;
      mouth.frequency.setValueAtTime(260, t);
      mouth.frequency.linearRampToValueAtTime(1500, t + 0.45);
      mouth.frequency.setValueAtTime(1500, t + 0.8);
      mouth.frequency.linearRampToValueAtTime(320, end);
      mouth.connect(gain);
      for (const [frequency, q, level] of [[290, 3, 1.5], [620, 5, 1.3], [1900, 6, 0.35]]) {
        const formant = audio.createBiquadFilter(), part = audio.createGain();
        formant.type = 'bandpass'; formant.frequency.value = frequency; formant.Q.value = q; part.gain.value = level;
        formant.connect(part).connect(mouth);
        for (const detune of [-3, 3]) {
          const cord = audio.createOscillator();
          cord.type = 'sawtooth'; cord.detune.value = detune;
          cord.frequency.setValueAtTime(118, t);
          cord.frequency.linearRampToValueAtTime(162, t + 0.4);
          cord.frequency.linearRampToValueAtTime(148, t + 1);
          cord.frequency.linearRampToValueAtTime(96, end);
          wobble(audio, cord.frequency, 5.5, 2.5, t, end);
          cord.connect(formant);
          cord.start(t); cord.stop(end);
        }
      }
    },
    // Two bites of grass and a soft plucked note.
    munch(audio, out, t, count = 0) {
      for (const [at, tone] of [[t, 2300], [t + 0.085, 1700]]) {
        const bite = hiss(audio, 0.07), filter = audio.createBiquadFilter();
        filter.type = 'bandpass'; filter.frequency.value = tone * (0.9 + Math.random() * 0.2); filter.Q.value = 1.2;
        bite.connect(filter).connect(envelope(audio, out, [[at, 0], [at + 0.006, 0.6], [at + 0.07, 0]]));
        bite.start(at);
      }
      const turn = 2 * (SCALE.length - 1), place = count % turn;
      const string = audio.createOscillator();
      string.type = 'triangle';
      string.frequency.value = note(SCALE[Math.min(place, turn - place)]);
      string.connect(envelope(audio, out, [[t, 0], [t + 0.008, 0.34], [t + 0.12, 0.12], [t + 0.4, 0]]));
      string.start(t); string.stop(t + 0.42);
    },
    // A short bamboo flute phrase, then the buffalo answers.
    win(audio, out, t) {
      let at = t + 0.12;
      for (const [step, length] of [[7, 0.16], [9, 0.16], [12, 0.3], [9, 0.16], [14, 0.16], [12, 0.62]]) {
        const end = at + length, flute = audio.createOscillator(), breath = hiss(audio, length), filter = audio.createBiquadFilter();
        flute.type = 'sine'; flute.frequency.value = note(step);
        if (length > 0.25) wobble(audio, flute.frequency, 5.2, 6, at + 0.1, end);
        const gain = envelope(audio, out, [[at, 0], [at + 0.03, 0.34], [end - 0.05, 0.26], [end, 0]]);
        flute.connect(gain); flute.start(at); flute.stop(end);
        filter.type = 'bandpass'; filter.frequency.value = note(step) * 2; filter.Q.value = 3;
        breath.connect(filter).connect(envelope(audio, out, [[at, 0], [at + 0.03, 0.05], [end, 0]]));
        breath.start(at);
        at = end;
      }
      voices.moo(audio, out, at + 0.1);
    },
  };

  let audio = null, volume = null, on = true;
  try { on = localStorage.getItem('graze-sound') !== 'off'; } catch { /* private mode */ }

  // Browsers allow sound only after a click or a key, so the player is made at the first sound.
  function play(name, detail) {
    if (!on || !window.AudioContext) return;
    if (!audio) {
      audio = new AudioContext();
      volume = audio.createGain();
      volume.gain.value = 0.5;
      volume.connect(audio.destination);
    }
    const start = () => voices[name](audio, volume, audio.currentTime + 0.02, detail);
    if (audio.state === 'running') start(); else audio.resume().then(start).catch(() => {});
  }

  return {
    voices, play,
    get on() { return on; },
    set on(value) {
      on = value;
      try { localStorage.setItem('graze-sound', on ? 'on' : 'off'); } catch { /* private mode */ }
      if (volume) volume.gain.setTargetAtTime(on ? 0.5 : 0, audio.currentTime, 0.02);
    },
  };
})();
