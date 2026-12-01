// ===== CONFIG: set this to your deployed Cloudflare Worker URL =====
const API = 'https://comment-wall.maxploeg2.workers.dev/comments';
// ==================================================================

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
let drawing = false, erasing = false, dirty = false, last = null;
const history = [];

function resetCanvas() {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  dirty = false;
}
resetCanvas();

function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * canvas.width / r.width,
           y: (e.clientY - r.top) * canvas.height / r.height };
}

canvas.addEventListener('pointerdown', (e) => {
  history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (history.length > 30) history.shift();
  drawing = true;
  last = pos(e);
  canvas.setPointerCapture(e.pointerId);
  stroke(last); // allow single-click dots
});
canvas.addEventListener('pointermove', (e) => { if (drawing) stroke(pos(e)); });
['pointerup', 'pointercancel'].forEach((t) => canvas.addEventListener(t, () => { drawing = false; }));

function stroke(p) {
  ctx.strokeStyle = erasing ? '#fff' : $('color').value;
  ctx.lineWidth = $('size').value * (erasing ? 3 : 1);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(last.x, last.y);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
  last = p;
  dirty = true;
}

$('eraser').onclick = () => { erasing = !erasing; $('eraser').classList.toggle('active', erasing); };
$('clear').onclick = () => { history.push(ctx.getImageData(0, 0, canvas.width, canvas.height)); resetCanvas(); };
$('undo').onclick = () => { if (history.length) { ctx.putImageData(history.pop(), 0, 0); dirty = true; } };

// ---------- comments ----------
function render(c, prepend = false) {
  const el = document.createElement('article');
  el.className = 'comment';
  const head = document.createElement('header');
  const who = document.createElement('strong');
  who.textContent = c.name || 'Anonymous';
  const when = document.createElement('time');
  when.textContent = new Date(c.date).toLocaleString();
  head.append(who, when);
  el.append(head);
  if (c.message) {
    const p = document.createElement('p');
    p.textContent = c.message; // textContent = no HTML injection
    el.append(p);
  }
  if (c.drawingUrl) {
    const img = document.createElement('img');
    img.src = c.drawingUrl;
    img.alt = `Drawing by ${c.name || 'Anonymous'}`;
    img.loading = 'lazy';
    el.append(img);
  }
  const list = $('comments');
  prepend ? list.prepend(el) : list.append(el);
}

async function load() {
  const list = $('comments');
  try {
    const res = await fetch(API);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    list.innerHTML = '';
    if (!data.length) list.innerHTML = '<p class="muted">No comments yet. Be the first!</p>';
    data.slice().reverse().forEach((c) => render(c));
  } catch {
    list.innerHTML = '<p class="muted">Could not load comments.</p>';
  }
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const message = $('message').value.trim();
  if (!message && !dirty) { $('status').textContent = 'Write something or draw something first.'; return; }

  const payload = {
    name: $('name').value.trim(),
    message,
    drawing: dirty ? canvas.toDataURL('image/png') : null,
    website: $('website').value,
  };

  $('submit').disabled = true;
  $('status').textContent = 'Posting…';
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    // show it immediately using the local image (raw GitHub URL can take a moment)
    document.querySelector('#comments .muted')?.remove();
    render({ ...data, drawingUrl: payload.drawing }, true);
    $('message').value = '';
    resetCanvas();
    history.length = 0;
    $('status').textContent = 'Posted!';
  } catch (err) {
    $('status').textContent = 'Error: ' + err.message;
  } finally {
    $('submit').disabled = false;
  }
});

load();
