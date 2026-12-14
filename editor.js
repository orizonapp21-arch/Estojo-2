// Editor de imagem: posicionar (arrastar), ampliar (pinça, roda, controle) e recortar na proporção do display.

export class ImageEditor extends EventTarget {
  constructor(canvas, width = 480) {
    super();
    this.c = canvas;
    this.ctx = canvas.getContext("2d");
    this.W = width;
    this.img = null;
    this.zoom = 1;
    this.cx = 0;
    this.cy = 0;
    this.pointers = new Map();
    this.setAspect(3, 4);
    this.bind();
  }

  get H() { return this.c.height; }

  setAspect(w, h) {
    this.c.width = this.W;
    this.c.height = Math.round((this.W * h) / w);
    this.c.style.aspectRatio = `${w} / ${h}`;
    this.reset();
  }

  async load(src) {
    const blob = typeof src === "string" ? await (await fetch(src)).blob() : src;
    this.img = await createImageBitmap(blob);
    this.reset();
    this.emit("load");
  }

  clear() {
    this.img = null;
    this.reset();
  }

  reset() {
    this.zoom = 1;
    this.cx = this.W / 2;
    this.cy = this.H / 2;
    this.draw();
    this.emit("zoom");
  }

  get scale() {
    if (!this.img) return 1;
    return Math.max(this.W / this.img.width, this.H / this.img.height) * this.zoom;
  }

  clamp() {
    if (!this.img) return;
    const hw = (this.img.width * this.scale) / 2;
    const hh = (this.img.height * this.scale) / 2;
    this.cx = Math.min(hw, Math.max(this.W - hw, this.cx));
    this.cy = Math.min(hh, Math.max(this.H - hh, this.cy));
  }

  setZoom(z, fx = this.W / 2, fy = this.H / 2) {
    const next = Math.min(5, Math.max(1, z));
    const k = next / this.zoom;
    this.cx = fx + (this.cx - fx) * k;
    this.cy = fy + (this.cy - fy) * k;
    this.zoom = next;
    this.clamp();
    this.draw();
    this.emit("zoom");
  }

  draw() {
    const { ctx, W, H } = this;
    ctx.fillStyle = "#05080f";
    ctx.fillRect(0, 0, W, H);
    if (!this.img) {
      ctx.fillStyle = "#4b5d80";
      ctx.font = "600 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Escolha uma foto ou tema", W / 2, H / 2);
      return;
    }
    this.clamp();
    const s = this.scale;
    const w = this.img.width * s;
    const h = this.img.height * s;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.img, this.cx - w / 2, this.cy - h / 2, w, h);
  }

  export(quality = 0.9) {
    return this.c.toDataURL("image/jpeg", quality);
  }

  emit(type) {
    this.dispatchEvent(new CustomEvent(type));
  }

  toCanvasPoint(e) {
    const r = this.c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * this.W) / r.width, y: ((e.clientY - r.top) * this.H) / r.height };
  }

  bind() {
    const c = this.c;
    c.addEventListener("pointerdown", (e) => {
      if (!this.img) return;
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, this.toCanvasPoint(e));
      this.pinch = null;
    });
    c.addEventListener("pointermove", (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const cur = this.toCanvasPoint(e);
      this.pointers.set(e.pointerId, cur);
      if (this.pointers.size === 1) {
        this.cx += cur.x - prev.x;
        this.cy += cur.y - prev.y;
        this.draw();
        this.emit("edit");
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (this.pinch) {
          this.cx += mid.x - this.pinch.mid.x;
          this.cy += mid.y - this.pinch.mid.y;
          this.setZoom(this.zoom * (dist / this.pinch.dist), mid.x, mid.y);
          this.emit("edit");
        }
        this.pinch = { dist, mid };
      }
    });
    const end = (e) => {
      this.pointers.delete(e.pointerId);
      this.pinch = null;
    };
    c.addEventListener("pointerup", end);
    c.addEventListener("pointercancel", end);
    c.addEventListener("wheel", (e) => {
      if (!this.img) return;
      e.preventDefault();
      const p = this.toCanvasPoint(e);
      this.setZoom(this.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), p.x, p.y);
      this.emit("edit");
    }, { passive: false });
  }
}
