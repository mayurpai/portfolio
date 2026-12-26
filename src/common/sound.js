"use client";

// Browsers only allow audio after a user gesture, so the context is created on the visitor's first
// key press or tap in the intro (or their first click on a page link) and reused afterwards.
let context = null;

export function unlockSound() {
    if (typeof window === "undefined") return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    try {
        context ??= new AudioContext();
        if (context.state === "suspended") context.resume().catch(() => {});
    } catch (error) {
        context = null;
    }
}

function envelope(param, start, peak, attack, release) {
    param.setValueAtTime(0.0001, start);
    param.exponentialRampToValueAtTime(peak, start + attack);
    param.exponentialRampToValueAtTime(0.0001, start + attack + release);
}

function master(ctx, volume) {
    const gain = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    gain.gain.value = volume;
    gain.connect(compressor).connect(ctx.destination);
    return gain;
}

function noiseBuffer(ctx, seconds) {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
}

function play(build) {
    const ctx = context;
    if (!ctx) return;
    if (ctx.state === "running") {
        build(ctx);
        return;
    }
    // Resuming can lag the gesture that unlocked it (e.g. "Skip intro" was the first tap).
    // If it doesn't come up promptly, stay silent rather than play out of sync later.
    let late = false;
    const timer = window.setTimeout(() => {
        late = true;
    }, 250);
    ctx.resume()
        .then(() => {
            window.clearTimeout(timer);
            if (!late && ctx.state === "running") build(ctx);
        })
        .catch(() => {});
}

// Arriving in Mayur's universe (the intro, and any page transition to home). ~1.6s, timed to the
// portal opening: an ignition thump, a hyperspace whoosh that peaks as the portal tears open,
// then a chime as the site appears.
export function playEntrance() {
    play(entrance);
}

// Entering the realm of words (page transition to poetry). ~1.8s, timed to the same portal:
// a breath of air, a harp run rising as it opens, then a warm chord and a glass bell.
export function playPoetry() {
    play(poetry);
}

// Loading 0 → 100 in the intro terminal: accelerating into a new universe. A deep-space rumble,
// rushing air that sweeps faster and faster between the ears, an engine spooling up, and stars
// streaking past ever closer together. `ease` is the counter's cubic-bezier, so the build follows
// the numbers; it peaks at 100 and ducks just before the entrance sound takes over.
export function playCharge({ seconds, ease }) {
    play((ctx) => charge(ctx, seconds, ease));
}

// Cuts the charge short (Skip/Esc mid-load) without a click.
export function stopCharge() {
    if (!charging || !context) return;
    const now = context.currentTime;
    charging.gain.cancelScheduledValues(now);
    charging.gain.setValueAtTime(charging.gain.value, now);
    charging.gain.linearRampToValueAtTime(0, now + 0.08);
    charging = null;
}

let charging = null;

// Samples a CSS-style cubic-bezier(x1, y1, x2, y2) easing at `count` evenly spaced points in time.
function easeCurve([x1, y1, x2, y2], count, from, to) {
    const bezier = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
    const values = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
        const x = i / (count - 1);
        // Find the bezier parameter whose x matches this moment, then read its progress.
        let lo = 0;
        let hi = 1;
        for (let step = 0; step < 24; step += 1) {
            const mid = (lo + hi) / 2;
            if (bezier(mid, x1, x2) < x) lo = mid;
            else hi = mid;
        }
        values[i] = from * (to / from) ** bezier((lo + hi) / 2, y1, y2);
    }
    return values;
}

// Left/right placement; older browsers without StereoPannerNode just play it centred.
function panner(ctx, destination) {
    if (!ctx.createStereoPanner) return { input: destination, pan: null };
    const node = ctx.createStereoPanner();
    node.connect(destination);
    return { input: node, pan: node.pan };
}

function charge(ctx, seconds, ease) {
    const now = ctx.currentTime + 0.02;
    const end = now + seconds;
    const fade = end + 0.32;
    const out = master(ctx, 0.42);
    // Everything runs through one gain, so stopCharge can fade it all out at once.
    const bus = ctx.createGain();
    bus.connect(out);
    charging = bus;
    const steps = 64;
    const build = (from, to) => easeCurve(ease, steps, from, to);

    // Deep-space rumble: a sub hum that rises with the speed.
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueCurveAtTime(build(34, 62), now, seconds);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.exponentialRampToValueAtTime(0.05, now + 0.4);
    subGain.gain.setValueCurveAtTime(build(0.05, 0.26), now + 0.4, seconds - 0.4);
    subGain.gain.exponentialRampToValueAtTime(0.34, end + 0.12);
    subGain.gain.exponentialRampToValueAtTime(0.0001, fade);
    sub.connect(subGain).connect(bus);
    sub.start(now);
    sub.stop(fade + 0.05);

    // Rushing air: wind through a low-pass that opens as you accelerate, swinging between the ears
    // faster and faster.
    const wind = ctx.createBufferSource();
    const windTone = ctx.createBiquadFilter();
    const windGain = ctx.createGain();
    const windPan = panner(ctx, bus);
    wind.buffer = noiseBuffer(ctx, seconds + 0.5);
    windTone.type = "lowpass";
    windTone.Q.value = 0.8;
    windTone.frequency.setValueCurveAtTime(build(280, 7000), now, seconds);
    windGain.gain.setValueAtTime(0.0001, now);
    windGain.gain.exponentialRampToValueAtTime(0.03, now + 0.4);
    windGain.gain.setValueCurveAtTime(build(0.03, 0.34), now + 0.4, seconds - 0.4);
    windGain.gain.exponentialRampToValueAtTime(0.0001, fade);
    wind.connect(windTone).connect(windGain).connect(windPan.input);
    wind.start(now);
    wind.stop(fade + 0.05);
    if (windPan.pan) {
        const sway = ctx.createOscillator();
        const swayDepth = ctx.createGain();
        sway.frequency.setValueCurveAtTime(build(0.35, 7), now, seconds);
        swayDepth.gain.value = 0.55;
        sway.connect(swayDepth).connect(windPan.pan);
        sway.start(now);
        sway.stop(fade + 0.05);
    }

    // Engine spool-up: a faint, slightly beating whine climbing in pitch (the beat quickens too).
    const whine = ctx.createGain();
    const whineTone = ctx.createBiquadFilter();
    whineTone.type = "bandpass";
    whineTone.Q.value = 2;
    whineTone.frequency.setValueCurveAtTime(build(400, 2600), now, seconds);
    whine.gain.setValueAtTime(0.0001, now);
    whine.gain.exponentialRampToValueAtTime(0.004, now + 0.6);
    whine.gain.setValueCurveAtTime(build(0.004, 0.05), now + 0.6, seconds - 0.6);
    whine.gain.exponentialRampToValueAtTime(0.0001, fade);
    whineTone.connect(whine).connect(bus);
    [0, 9].forEach((detune) => {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.detune.value = detune;
        osc.frequency.setValueCurveAtTime(build(110, 880), now, seconds);
        osc.connect(whineTone);
        osc.start(now);
        osc.stop(fade + 0.05);
    });

    // Streaks: stars whooshing past, alternating sides, each closer than the last as speed builds.
    const streak = noiseBuffer(ctx, 0.5);
    let at = 0.35;
    let gap = 0.42;
    for (let index = 0; at < seconds - 0.05; index += 1) {
        const start = now + at;
        const progress = at / seconds;
        const length = 0.42 - progress * 0.2;
        const source = ctx.createBufferSource();
        const band = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const side = panner(ctx, bus);
        source.buffer = streak;
        band.type = "bandpass";
        band.Q.value = 1.6;
        // A small Doppler: pitch falls as each one passes.
        band.frequency.setValueAtTime(2200 + progress * 3000, start);
        band.frequency.exponentialRampToValueAtTime(700 + progress * 900, start + length);
        envelope(gain.gain, start, 0.05 + progress * 0.22, length * 0.45, length * 0.55);
        if (side.pan) {
            const from = index % 2 ? 0.9 : -0.9;
            side.pan.setValueAtTime(from, start);
            side.pan.linearRampToValueAtTime(-from, start + length);
        }
        source.connect(band).connect(gain).connect(side.input);
        source.start(start);
        source.stop(start + length + 0.02);
        at += gap;
        gap = Math.max(0.09, gap * 0.78);
    }
}

// The back-to-top rocket. ~1.2s, timed to its animation (a 0.2s crouch, then a 0.7s climb out of
// view): an ignition crackle and thump, a roaring burn whose air rushes upward in pitch as it climbs,
// and a soft tail as it disappears into space.
export function playLiftoff() {
    play(liftoff);
}

function liftoff(ctx) {
    const now = ctx.currentTime + 0.02;
    const burn = now + 0.2;
    const gone = now + 1.15;
    const out = master(ctx, 0.36);

    // Ignition: a short crackle and a low thump as the engine lights.
    const spark = ctx.createBufferSource();
    const sparkTone = ctx.createBiquadFilter();
    const sparkGain = ctx.createGain();
    spark.buffer = noiseBuffer(ctx, 0.25);
    sparkTone.type = "highpass";
    sparkTone.frequency.value = 2500;
    envelope(sparkGain.gain, now, 0.22, 0.004, 0.16);
    spark.connect(sparkTone).connect(sparkGain).connect(out);
    spark.start(now);
    spark.stop(now + 0.25);

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(95, burn);
    thump.frequency.exponentialRampToValueAtTime(42, burn + 0.35);
    envelope(thumpGain.gain, burn, 0.6, 0.01, 0.4);
    thump.connect(thumpGain).connect(out);
    thump.start(burn);
    thump.stop(burn + 0.45);

    // The burn: a roar of filtered noise; the filter sweeps up as the rocket climbs away.
    const roar = ctx.createBufferSource();
    const roarTone = ctx.createBiquadFilter();
    const roarGain = ctx.createGain();
    roar.buffer = noiseBuffer(ctx, gone - now + 0.1);
    roarTone.type = "bandpass";
    roarTone.Q.value = 0.9;
    roarTone.frequency.setValueAtTime(300, burn);
    roarTone.frequency.exponentialRampToValueAtTime(4200, gone);
    roarGain.gain.setValueAtTime(0.0001, now);
    roarGain.gain.exponentialRampToValueAtTime(0.06, burn);
    roarGain.gain.exponentialRampToValueAtTime(0.5, burn + 0.18);
    roarGain.gain.exponentialRampToValueAtTime(0.0001, gone);
    roar.connect(roarTone).connect(roarGain).connect(out);
    roar.start(now);
    roar.stop(gone + 0.05);

    // Engine whine rising with the climb.
    const whine = ctx.createOscillator();
    const whineGain = ctx.createGain();
    whine.type = "triangle";
    whine.frequency.setValueAtTime(180, burn);
    whine.frequency.exponentialRampToValueAtTime(1500, gone);
    whineGain.gain.setValueAtTime(0.0001, burn);
    whineGain.gain.exponentialRampToValueAtTime(0.05, burn + 0.25);
    whineGain.gain.exponentialRampToValueAtTime(0.0001, gone);
    whine.connect(whineGain).connect(out);
    whine.start(burn);
    whine.stop(gone + 0.05);
}

function entrance(ctx) {
    const now = ctx.currentTime + 0.02;
    const out = master(ctx, 0.38);

    // Ignition: a sub drop as the stars streak to warp speed.
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(120, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.4);
    envelope(thumpGain.gain, now, 0.7, 0.008, 0.45);
    thump.connect(thumpGain).connect(out);
    thump.start(now);
    thump.stop(now + 0.5);

    // Warp: band-passed noise sweeping up and back down, with a rising tone underneath.
    const length = 1.6;
    const noise = ctx.createBufferSource();
    const band = ctx.createBiquadFilter();
    const whoosh = ctx.createGain();
    noise.buffer = noiseBuffer(ctx, length);
    band.type = "bandpass";
    band.Q.value = 1.1;
    band.frequency.setValueAtTime(260, now);
    band.frequency.exponentialRampToValueAtTime(3600, now + 0.7);
    band.frequency.exponentialRampToValueAtTime(700, now + length);
    envelope(whoosh.gain, now, 0.55, 0.7, 0.85);
    noise.connect(band).connect(whoosh).connect(out);
    noise.start(now);
    noise.stop(now + length);

    const riser = ctx.createOscillator();
    const riserGain = ctx.createGain();
    riser.type = "triangle";
    riser.frequency.setValueAtTime(160, now);
    riser.frequency.exponentialRampToValueAtTime(880, now + 0.7);
    envelope(riserGain.gain, now, 0.07, 0.6, 0.25);
    riser.connect(riserGain).connect(out);
    riser.start(now);
    riser.stop(now + 0.9);

    // Arrival: a bright E-major arpeggio, one note for each star colour (cyan, pink, gold).
    [659.25, 987.77, 1318.51].forEach((frequency, index) => {
        const start = now + 0.62 + index * 0.07;
        [
            [frequency, 0.22],
            [frequency * 2.76, 0.04],
        ].forEach(([pitch, level]) => {
            const bell = ctx.createOscillator();
            const bellGain = ctx.createGain();
            bell.type = "sine";
            bell.frequency.value = pitch;
            envelope(bellGain.gain, start, level, 0.01, 0.9);
            bell.connect(bellGain).connect(out);
            bell.start(start);
            bell.stop(start + 1);
        });
    });
}

function poetry(ctx) {
    const now = ctx.currentTime + 0.02;
    const out = master(ctx, 0.5);

    // A short shimmering echo, like light catching on gold dust; everything melodic runs through it.
    const delay = ctx.createDelay(1);
    const feedback = ctx.createGain();
    const wet = ctx.createGain();
    const warmth = ctx.createBiquadFilter();
    delay.delayTime.value = 0.13;
    feedback.gain.value = 0.32;
    wet.gain.value = 0.35;
    warmth.type = "lowpass";
    warmth.frequency.value = 4200;
    const voice = ctx.createGain();
    voice.connect(warmth).connect(out);
    warmth.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(out);

    // Breath: soft, airy noise that swells as the portal opens, like pages lifting.
    const length = 1.3;
    const air = ctx.createBufferSource();
    const airFilter = ctx.createBiquadFilter();
    const airGain = ctx.createGain();
    air.buffer = noiseBuffer(ctx, length);
    airFilter.type = "bandpass";
    airFilter.Q.value = 0.7;
    airFilter.frequency.setValueAtTime(900, now);
    airFilter.frequency.exponentialRampToValueAtTime(2600, now + 0.6);
    airFilter.frequency.exponentialRampToValueAtTime(1400, now + length);
    envelope(airGain.gain, now, 0.16, 0.55, 0.7);
    air.connect(airFilter).connect(airGain).connect(out);
    air.start(now);
    air.stop(now + length);

    // Harp run: D major pentatonic, rising and quickening into the moment the portal tears open.
    const run = [293.66, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77];
    let at = now + 0.04;
    run.forEach((frequency, index) => {
        [
            ["triangle", frequency, 0.16],
            ["sine", frequency * 2, 0.035],
        ].forEach(([type, pitch, level]) => {
            const string = ctx.createOscillator();
            const pluck = ctx.createGain();
            string.type = type;
            string.frequency.value = pitch;
            envelope(pluck.gain, at, level, 0.004, 0.55);
            string.connect(pluck).connect(voice);
            string.start(at);
            string.stop(at + 0.6);
        });
        at += 0.075 - index * 0.004;
    });

    // Arrival: a warm Dmaj9 swell under a high glass bell on D, as the poetry page appears.
    const land = now + 0.6;
    [146.83, 220, 277.18, 329.63, 369.99].forEach((frequency, index) => {
        const pad = ctx.createOscillator();
        const padGain = ctx.createGain();
        pad.type = "sine";
        pad.frequency.value = frequency;
        pad.detune.value = index % 2 ? 5 : -5;
        envelope(padGain.gain, land - 0.15, 0.07, 0.3, 1);
        pad.connect(padGain).connect(voice);
        pad.start(land - 0.15);
        pad.stop(land + 1.2);
    });
    [
        [1174.66, 0.12],
        [1174.66 * 2.76, 0.025],
        [1174.66 * 5.4, 0.01],
    ].forEach(([pitch, level]) => {
        const glass = ctx.createOscillator();
        const glassGain = ctx.createGain();
        glass.type = "sine";
        glass.frequency.value = pitch;
        envelope(glassGain.gain, land, level, 0.006, 1.1);
        glass.connect(glassGain).connect(voice);
        glass.start(land);
        glass.stop(land + 1.2);
    });
}
