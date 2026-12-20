// src/core/ignitionHold.js
export function bindHoldStart(button, {
  holdMs = 1100,
  momentary = false,
  canStart = () => true,
  onPressStart = () => {},
  onProgress = () => {},
  onEngaged = () => {},
  onRelease = () => {},
  onReleaseEarly = () => {},
} = {}) {
  let holding = false;
  let engaged = false;
  let startTime = 0;
  let rafId = 0;

  const stopLoop = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  };

  const step = (now) => {
    if (!holding) return;
    const elapsed = now - startTime;
    const ratio = Math.min(1, elapsed / holdMs);
    onProgress(ratio);
    if (!momentary && ratio >= 1 && !engaged) {
      engaged = true;
      holding = false;
      button.classList.remove('is-cranking');
      button.setAttribute('aria-pressed', 'false');
      stopLoop();
      onEngaged();
      return;
    }
    rafId = requestAnimationFrame(step);
  };

  const begin = (e) => {
    if (button.disabled || holding || !canStart()) return;
    if (e.type === 'keydown' && e.repeat) return;
    if (e.type === 'pointerdown' && e.button !== 0) return;
    e.preventDefault();
    holding = true;
    engaged = false;
    startTime = performance.now();
    button.classList.add('is-cranking');
    button.setAttribute('aria-pressed', 'true');
    if (e.pointerId !== undefined && button.setPointerCapture) {
      try { button.setPointerCapture(e.pointerId); } catch {}
    }
    onPressStart();
    onProgress(0);
    if (!momentary) rafId = requestAnimationFrame(step);
  };

  const end = () => {
    if (!holding) return;
    holding = false;
    stopLoop();
    button.classList.remove('is-cranking');
    button.setAttribute('aria-pressed', 'false');
    onProgress(0);
    if (momentary) {
      onRelease();
    } else if (!engaged) {
      onReleaseEarly();
    }
  };

  const onKeyDown = (e) => {
    if (e.code === 'Space' || e.code === 'Enter') begin(e);
  };
  const onKeyUp = (e) => {
    if (e.code === 'Space' || e.code === 'Enter') end();
  };

  button.addEventListener('pointerdown', begin);
  button.addEventListener('pointerup', end);
  button.addEventListener('pointercancel', end);
  button.addEventListener('lostpointercapture', end);
  button.addEventListener('keydown', onKeyDown);
  button.addEventListener('keyup', onKeyUp);
  button.addEventListener('blur', end);

  return () => {
    stopLoop();
    button.removeEventListener('pointerdown', begin);
    button.removeEventListener('pointerup', end);
    button.removeEventListener('pointercancel', end);
    button.removeEventListener('lostpointercapture', end);
    button.removeEventListener('keydown', onKeyDown);
    button.removeEventListener('keyup', onKeyUp);
    button.removeEventListener('blur', end);
  };
}
