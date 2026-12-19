/**
 * End of rest signal: a vibration and two short beeps. iOS has no `navigator.vibrate`, so the
 * sound is what the athlete notices there. Browsers start sound only after a tap, so the tap that
 * starts the rest unlocks the audio (`unlockRestSound`), and the beeps at the end reuse it.
 */

let audio: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (audio) return audio;
  const Context =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  audio = new Context();
  return audio;
}

/** Called from the tap that starts a rest. */
export function unlockRestSound() {
  try {
    const context = audioContext();
    if (context?.state === "suspended") void context.resume();
  } catch {
    // No sound on this device: the vibration and the "KONIEC PRZERWY" panel remain.
  }
}

function beep(context: AudioContext, at: number) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + 0.3);
}

export async function playRestEnd() {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    // Some browsers throw when vibration is not allowed; the sound still plays.
  }
  try {
    const context = audioContext();
    if (!context) return;
    // Suspended after the app was in the background; resuming may need a tap on some phones.
    if (context.state !== "running") await context.resume();
    beep(context, context.currentTime);
    beep(context, context.currentTime + 0.35);
  } catch {
    // No sound: the panel still shows "KONIEC PRZERWY".
  }
}
