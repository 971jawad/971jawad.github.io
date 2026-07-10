/* touch controls for the flight deck */
(() => {
  'use strict';
  const hold = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    const set = (v) => (e) => { e.preventDefault(); SPACE.keys[key] = v; };
    el.addEventListener('touchstart', set(true), { passive: false });
    el.addEventListener('touchend', set(false));
    el.addEventListener('touchcancel', set(false));
    el.addEventListener('mousedown', set(true));
    el.addEventListener('mouseup', set(false));
    el.addEventListener('mouseleave', set(false));
  };
  hold('tp-left', 'left');
  hold('tp-right', 'right');
  hold('tp-thrust', 'up');
})();
