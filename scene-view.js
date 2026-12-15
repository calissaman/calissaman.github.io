// Reuse the live stage, including all its hit targets, in the top layer.
// Native scrolling handles touch inertia. Only mouse drags need translation.
(() => {
  const room = document.getElementById('living-room')?.shadowRoot;
  const root = room || document;
  const stage = root.querySelector(room ? '.hero-art' : '.scene-stage');
  const trigger = root.querySelector('.view-hd');
  if (!trigger || !stage || !window.HTMLDialogElement?.prototype.showModal || !('ResizeObserver' in window)) return;

  const parent = stage.parentElement;
  const aspect = room ? 1672 / 941 : 1.5;
  const startX = room ? .697 : .525;
  const labels = room ? 'AI Omakase dining room' : 'Singapore shophouses';
  const view = document.createElement('dialog');
  view.className = 'hd-view';
  view.setAttribute('aria-label', labels + ' in HD');
  view.innerHTML = `
    <button type="button" class="hd-exit" aria-label="Close HD view" title="Close HD view (Esc)" autofocus>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
    </button>
    <div class="hd-pan" tabindex="0" role="region" aria-label="Explore the scene. Swipe, drag or use the arrow keys to look around."></div>
    <div class="hd-tools" role="group" aria-label="View controls">
      <button type="button" data-out aria-label="Zoom out" title="Zoom out">−</button>
      <button type="button" data-home aria-label="Recenter and reset zoom" title="Recenter and reset zoom"></button>
      <button type="button" data-in aria-label="Zoom in" title="Zoom in">+</button>
      <button type="button" data-motion aria-label="Pause motion">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14m8-14v14"/><path d="m7 5 12 7-12 7Z"/></svg>
      </button>
      <button type="button" data-clock aria-label="Explore the time of day" title="Explore the time of day" aria-expanded="false" aria-controls="hd-clock">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6.7V12l3.8 2.1"/></svg>
      </button>
      <button type="button" data-quiet aria-label="Turn off sound" title="Turn off sound" hidden>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9h4l6-5v16l-6-5H2zM16 10l5 5m0-5-5 5"/></svg>
      </button>
    </div>
    <div id="hd-clock" role="group" aria-label="Light at this hour" hidden>
      <label for="hd-hour"></label>
      <button type="button" data-live>Live</button>
      <input type="range" min="0" max="1439" step="1" id="hd-hour">
    </div>
    <span class="hd-tip" aria-hidden="true"></span>`;
  parent.append(view);
  const get = selector => view.querySelector(selector);
  const pan = get('.hd-pan');
  const tip = get('.hd-tip');
  const zoomIn = get('[data-in]'), zoomOut = get('[data-out]'), home = get('[data-home]');
  const motion = get('[data-motion]'), exit = get('.hd-exit'), quiet = get('[data-quiet]');
  const still = root.querySelector('#still');
  const time = root.querySelector(room ? '#hour' : '#environment-time');
  const timeline = get('#hd-clock'), dial = get('#hd-hour'), clock = get('[data-clock]');
  const live = get('[data-live]');
  const selectedCity = () => root.querySelector('[data-city][aria-pressed="true"]');
  function syncClock() {
    if (timeline.hidden) return;
    const chosen = selectedCity();
    const label = room ? chosen.querySelector('span').textContent : root.querySelector('.clock-city').textContent;
    const reading = room ? chosen.querySelector('time').textContent : root.querySelector('.clock-value').textContent;
    dial.value = time.value;
    dial.setAttribute('aria-valuetext', reading);
    timeline.querySelector('label').textContent = label + ' · ' + reading;
    live.disabled = room ? pressed(root.querySelector('#live-' + chosen.dataset.city)) :
      root.querySelector('.time-mode').textContent.startsWith('Live');
  }
  function showTime(show) {
    clock.setAttribute('aria-expanded', String(show));
    timeline.hidden = !show;
    tip.hidden = true;
    syncClock();
  }
  clock.addEventListener('click', () => showTime(timeline.hidden));
  dial.addEventListener('input', () => {
    time.value = dial.value;
    time.dispatchEvent(new Event('input', {bubbles:true}));
    syncClock();
  });
  live.addEventListener('click', () => {
    const city = selectedCity();
    (room ? root.querySelector('#live-' + city.dataset.city) : city).click();
    syncClock();
    dial.focus({preventScroll:true});
  });
  const sound = [...root.querySelectorAll(room ? '#sound' : '.track-play, .ambient-toggle')];
  const pressed = button => button.getAttribute('aria-pressed') === 'true';
  const stops = [1, 1.25, 1.5, 2];
  let zoom = 0, w, h, scroll, parentLeft, parentTop, placeholder, drag, hideTip;
  let viewportWidth = 0, viewportHeight = 0;
  function sync() {
    const paused = still ? pressed(still) : parent.dataset.motion === 'reduced';
    motion.title = paused ? 'Resume motion' : 'Pause motion';
    motion.setAttribute('aria-label', motion.title);
    motion.dataset.paused = String(paused);
    quiet.hidden = !sound.some(pressed);
    motion.disabled = !room && !parent.dataset.motion;
    clock.disabled = motion.disabled || !time || (room && time.closest('.clock').hidden);
    syncClock();
  }
  const watch = new MutationObserver(sync);
  const resize = new ResizeObserver(() => {
    if (view.open && (viewportWidth !== pan.clientWidth || viewportHeight !== pan.clientHeight)) layout();
  });
  function layout(reset = false) {
    const x = reset ? startX : (pan.scrollLeft + viewportWidth / 2) / w;
    const y = reset ? .5 : (pan.scrollTop + viewportHeight / 2) / h;
    viewportWidth = pan.clientWidth;
    viewportHeight = pan.clientHeight;
    w = Math.ceil(Math.max(viewportWidth, viewportHeight * aspect) * stops[zoom]);
    h = Math.ceil(w / aspect);
    stage.style.setProperty('--view-width', w + 'px');
    stage.style.setProperty('--view-height', h + 'px');
    pan.scrollLeft = w * x - viewportWidth / 2;
    pan.scrollTop = h * y - viewportHeight / 2;
    home.textContent = stops[zoom] + '×';
    zoomOut.disabled = zoom === 0;
    zoomIn.disabled = zoom === stops.length - 1;
  }
  function change(step) {
    const center = !zoom && w <= viewportWidth + 1;
    zoom = Math.max(0, Math.min(stops.length - 1, zoom + step));
    layout(center);
    tip.hidden = true;
  }
  function close() {
    if (view.open) view.close();
  }
  function restore() {
    if (!placeholder) return;
    resize.disconnect();
    watch.disconnect();
    clearTimeout(hideTip);
    showTime(false);
    drag = null;
    pan.classList.remove('dragging');
    stage.style.removeProperty('--view-width');
    stage.style.removeProperty('--view-height');
    placeholder.replaceWith(stage);
    placeholder = null;
    document.documentElement.classList.remove('viewing-hd');
    trigger.focus({preventScroll:true});
    parent.scrollLeft = parentLeft;
    parent.scrollTop = parentTop;
    window.scrollTo({top:scroll,behavior:'instant'});
    stage.dispatchEvent(new Event('viewresize'));
  }
  trigger.addEventListener('click', () => {
    if (view.open || placeholder) return;
    scroll = window.scrollY;
    parentLeft = parent.scrollLeft;
    parentTop = parent.scrollTop;
    zoom = 0;
    placeholder = document.createElement('div');
    placeholder.style.gridArea = 'art';
    placeholder.style.height = stage.offsetHeight + 'px';
    if (getComputedStyle(stage).position === 'absolute') placeholder.hidden = true;
    stage.before(placeholder);
    document.documentElement.classList.add('viewing-hd');
    pan.append(stage);
    view.showModal();
    layout(true);
    resize.observe(pan);
    stage.dispatchEvent(new Event('viewresize'));
    watch.observe(still || parent, {attributes:true,attributeFilter:['aria-pressed','data-motion']});
    if (time) watch.observe(time, {attributes:true, attributeFilter:['aria-valuetext']});
    for (const button of sound) watch.observe(button, {attributes:true,attributeFilter:['aria-pressed']});
    sync();
    tip.textContent = w > viewportWidth + 30 || h > viewportHeight + 30
      ? (matchMedia('(pointer:coarse)').matches ? 'Swipe to look around' : 'Drag to look around')
      : 'Zoom in to explore';
    tip.hidden = false;
    hideTip = setTimeout(() => { tip.hidden = true; }, 3200);
  });
  exit.addEventListener('click', close);
  view.addEventListener('close', restore);
  zoomIn.addEventListener('click', () => change(1));
  zoomOut.addEventListener('click', () => change(-1));
  home.addEventListener('click', () => { zoom = 0; layout(true); });
  motion.addEventListener('click', () => {
    if (still) still.click();
    else stage.dispatchEvent(new Event('togglemotion'));
  });
  quiet.addEventListener('click', () => sound.filter(pressed).forEach(button => button.click()));
  view.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape' && !timeline.hidden) {
      event.preventDefault();
      showTime(false);
      clock.focus({preventScroll:true});
      return;
    }
    if (event.target.closest('input,.boat,.night-boat,.floating-flower')) return;
    const arrows = {ArrowLeft:[-80,0], ArrowRight:[80,0], ArrowDown:[0,80], ArrowUp:[0,-80]};
    if (arrows[event.key]) pan.scrollBy(...arrows[event.key]);
    else if ('=+-'.includes(event.key)) change(event.key === '-' ? -1 : 1);
    else if (event.key === '0') home.click();
    else return;
    event.preventDefault();
  });
  pan.addEventListener('dragstart', event => event.preventDefault());
  pan.addEventListener('pointerdown', event => {
    if (!timeline.hidden) showTime(false);
    tip.hidden = true;
    if (event.pointerType !== 'mouse' || event.button !== 0 ||
        event.target.closest('.boat,.night-boat,.floating-flower')) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, left:pan.scrollLeft, top:pan.scrollTop};
  });
  pan.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!event.buttons) return endDrag();
    const dx = drag.x - event.clientX, dy = drag.y - event.clientY;
    if (!drag.active && Math.hypot(dx,dy) < 7) return;
    if (!drag.active) {
      drag.active = true;
      pan.setPointerCapture(event.pointerId);
      pan.classList.add('dragging');
    }
    pan.scrollTo(drag.left + dx, drag.top + dy);
  });
  function endDrag() {
    drag = null;
    pan.classList.remove('dragging');
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) pan.addEventListener(type, endDrag);
  trigger.hidden = false;
})();
