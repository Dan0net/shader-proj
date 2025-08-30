// Simple WebGL2 context pool to limit total contexts and reuse them across previews

export type PooledItem = {
  id: number;
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  inUse: boolean;
  lastUsed: number;
  owner?: PooledOwner;
};

const POOL_SIZE = 3; // small number of contexts to keep alive

let pool: PooledItem[] | null = null;
let nextId = 1;

export type PooledOwner = {
  // Called when this context is being taken over by a newer hover.
  // Owner should immediately stop rendering and be ready for detach.
  onEvict: (item: PooledItem) => void;
};

function createPooledItem(): PooledItem | null {
  const canvas = document.createElement('canvas');
  // Style to allow attaching into any container
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';

  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const item: PooledItem = { id: nextId++, canvas, gl, inUse: false, lastUsed: 0 };

  // Replace dead contexts transparently
  const onLost = (e: Event) => {
    e.preventDefault();
    // Mark as not usable; try to recreate immediately
    const idx = pool?.findIndex((it) => it.id === item.id) ?? -1;
    if (idx >= 0 && pool) {
      pool.splice(idx, 1);
      const replacement = createPooledItem();
      if (replacement) pool.push(replacement);
    }
  };
  canvas.addEventListener('webglcontextlost', onLost, false);

  return item;
}

function ensurePool() {
  if (pool) return;
  pool = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    const item = createPooledItem();
    if (item) pool.push(item);
  }
}

export function acquire(): PooledItem | null {
  ensurePool();
  if (!pool) return null;
  const freeItem = pool.find((it) => !it.inUse);
  if (!freeItem) return null;
  freeItem.inUse = true;
  freeItem.lastUsed = Date.now();
  return freeItem;
}

export function release(item: PooledItem) {
  item.inUse = false;
  item.owner = undefined;
  // Detach from DOM if attached
  const parent = item.canvas.parentElement;
  if (parent) parent.removeChild(item.canvas);
}

export function withSize(item: PooledItem, width: number, height: number) {
  if (item.canvas.width !== width || item.canvas.height !== height) {
    item.canvas.width = width;
    item.canvas.height = height;
  }
}

export function touch(item: PooledItem) {
  item.lastUsed = Date.now();
}

// Acquire with eviction if none are free: evict the least-recently-used in-use item
export function acquireWithEvict(owner: PooledOwner): PooledItem | null {
  ensurePool();
  if (!pool) return null;
  const freeItem = pool.find((it) => !it.inUse);
  if (freeItem) {
    freeItem.inUse = true;
    freeItem.owner = owner;
    freeItem.lastUsed = Date.now();
    return freeItem;
  }
  // Find the oldest in-use item
  const victim = pool
    .filter((it) => it.inUse)
    .sort((a, b) => a.lastUsed - b.lastUsed)[0];
  if (!victim) return null;
  try {
    victim.owner?.onEvict(victim);
  } catch {
    /* ignore */
  }
  // Force detach and mark free
  const parent = victim.canvas.parentElement;
  if (parent) parent.removeChild(victim.canvas);
  victim.inUse = true; // immediately reassign
  victim.owner = owner;
  victim.lastUsed = Date.now();
  return victim;
}
