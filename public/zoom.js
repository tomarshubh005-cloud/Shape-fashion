const viewer = document.querySelector('#zoom-dialog');
const stage = document.querySelector('#zoom-stage');
const frame = document.querySelector('#zoom-frame');
const image = document.querySelector('#zoom-image');
const reference = document.querySelector('#zoom-reference');
const enlarge = document.querySelector('#zoom-enlarge');
const closeups = new Set(['round-boat','square-heart','v-leaf','notch','keyhole','cutout',
  'back-basic','back-square','back-advanced','back-dori','back-statement','back-premium']);
let file = '', directImage = '', fullReference = false;
let width = 0, height = 0, scale = 1, x = 0, y = 0;
const pointers = new Map();
let pinchDistance = 0, moved = false, pinched = false;

function clamp(value, limit) {
  return Math.max(-limit, Math.min(limit, value));
}
function draw() {
  const limitX = Math.max(0, (width * scale - stage.clientWidth) / 2 + 12);
  const limitY = Math.max(0, (height * scale - stage.clientHeight) / 2 + 12);
  x = clamp(x, limitX);
  y = clamp(y, limitY);
  image.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + scale + ')';
  stage.classList.toggle('is-enlarged', scale > 1);
  enlarge.textContent = scale > 1 ? 'Enlarge more' : 'Enlarge';
  enlarge.disabled = scale >= 3;
  document.querySelector('#zoom-reset').disabled = scale === 1;
}
function reset() {
  scale = 1; x = 0; y = 0;
  stage.classList.remove('is-dragging');
  draw();
}
function sizeImage() {
  if (!viewer.open || !image.naturalWidth) return;
  const ratio = Math.min((stage.clientWidth - 32) / image.naturalWidth,
    (stage.clientHeight - 32) / image.naturalHeight);
  width = image.naturalWidth * ratio;
  height = image.naturalHeight * ratio;
  frame.style.width = width + 'px';
  frame.style.height = height + 'px';
  reset();
}
function point(clientX, clientY) {
  const rect = stage.getBoundingClientRect();
  return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
}
function zoomAt(next, p = {x:0,y:0}) {
  if (!width) return;
  next = Math.max(1, Math.min(3, next));
  x = p.x - (p.x - x) * next / scale;
  y = p.y - (p.y - y) * next / scale;
  scale = next;
  if (scale === 1) { x = 0; y = 0; }
  draw();
}
function loadView() {
  width = 0; height = 0;
  pointers.clear();
  reset();
  image.src = directImage || '/images/' + (fullReference ? 'enhanced/' : 'closeup/') + file + '.jpg';
  if (image.complete && image.naturalWidth) sizeImage();
}
export function openZoom(design) {
  if (!design) return;
  directImage = design.image.startsWith('/media/') ? design.image : '';
  file = design.image.replace(/\.png$/i, '');
  fullReference = !!directImage || !closeups.has(file);
  reference.hidden = fullReference;
  reference.textContent = 'Full reference';
  document.querySelector('#zoom-title').textContent = design.name;
  image.alt = design.name;
  if (!viewer.open) viewer.showModal();
  loadView();
  stage.focus({preventScroll:true});
}
image.addEventListener('load', sizeImage);
reference.addEventListener('click', () => {
  fullReference = !fullReference;
  reference.textContent = fullReference ? 'Design close-up' : 'Full reference';
  loadView();
});
enlarge.addEventListener('click', () => zoomAt(scale < 2 ? 2 : 3));
document.querySelector('#zoom-close').addEventListener('click', () => viewer.close());
document.querySelector('#zoom-reset').addEventListener('click', reset);
viewer.addEventListener('close', () => { pointers.clear(); reset(); });

function pinchInfo() {
  const [a,b] = [...pointers.values()];
  return { distance: Math.hypot(a.x-b.x,a.y-b.y), center: point((a.x+b.x)/2,(a.y+b.y)/2) };
}
stage.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (!pointers.size) { moved = false; pinched = false; }
  pointers.set(e.pointerId, {x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
  stage.setPointerCapture(e.pointerId);
  if (pointers.size === 2) {
    pinched = true;
    pinchDistance = pinchInfo().distance;
  }
});
stage.addEventListener('pointermove', e => {
  const previous = pointers.get(e.pointerId);
  if (!previous) return;
  if (Math.hypot(e.clientX-previous.startX,e.clientY-previous.startY) > 6) moved = true;
  pointers.set(e.pointerId,{...previous,x:e.clientX,y:e.clientY});
  if (pointers.size === 2) {
    const info = pinchInfo();
    if (pinchDistance > 0) zoomAt(scale * info.distance / pinchDistance, info.center);
    pinchDistance = info.distance;
  } else if (moved && scale > 1) {
    stage.classList.add('is-dragging');
    x += e.clientX-previous.x;
    y += e.clientY-previous.y;
    draw();
  }
});
stage.addEventListener('pointerup', e => {
  if (!pointers.has(e.pointerId)) return;
  const tap = pointers.size === 1 && !moved && !pinched;
  pointers.delete(e.pointerId);
  if (!pointers.size) stage.classList.remove('is-dragging');
  if (!tap) return;
  if (scale > 1) reset();
  else zoomAt(2,point(e.clientX,e.clientY));
});
function cancel(e) {
  pointers.delete(e.pointerId);
  if (!pointers.size) stage.classList.remove('is-dragging');
}
stage.addEventListener('pointercancel', cancel);
stage.addEventListener('lostpointercapture', cancel);
stage.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') {
    if (scale > 1) reset(); else zoomAt(2);
  } else if (e.key === '+' || e.key === '=') zoomAt(scale + 0.5);
  else if (e.key === '-') zoomAt(scale - 0.5);
  else if (e.key === '0') reset();
  else if (e.key.startsWith('Arrow') && scale > 1) {
    if (e.key === 'ArrowLeft') x += 50;
    if (e.key === 'ArrowRight') x -= 50;
    if (e.key === 'ArrowUp') y += 50;
    if (e.key === 'ArrowDown') y -= 50;
    draw();
  } else return;
  e.preventDefault();
});
window.addEventListener('resize', sizeImage);
