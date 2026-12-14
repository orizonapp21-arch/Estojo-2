// Câmera do celular via getUserMedia (exige HTTPS ou localhost).

export class CameraError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export class Camera {
  constructor(video) {
    this.video = video;
    this.stream = null;
    this.facing = "environment"; // câmera traseira por padrão
  }

  get active() {
    return !!this.stream;
  }

  async start() {
    if (!window.isSecureContext) throw new CameraError("insecure", "A câmera só funciona em HTTPS ou localhost.");
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("unsupported", "Este navegador não oferece acesso à câmera.");
    this.stop();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: this.facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
    } catch (e) {
      const embedded = window.self !== window.top;
      if (embedded && (e.name === "NotAllowedError" || e.name === "SecurityError")) throw new CameraError("embedded", "Esta janela de visualização não libera a câmera. Abra o app direto pelo endereço HTTPS, no Chrome do celular.");
      if (e.name === "NotAllowedError" || e.name === "SecurityError") throw new CameraError("denied", "Permissão da câmera negada. Libere em Configurações do site no Chrome.");
      if (e.name === "NotFoundError" || e.name === "OverconstrainedError") throw new CameraError("nodevice", "Nenhuma câmera encontrada.");
      throw new CameraError("error", "Não foi possível abrir a câmera (" + (e.name || "erro") + ").");
    }
    this.video.srcObject = this.stream;
    await this.video.play().catch(() => {});
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  async flip() {
    this.facing = this.facing === "environment" ? "user" : "environment";
    await this.start();
  }

  capture() {
    const v = this.video;
    if (!this.active || !v.videoWidth) return Promise.resolve(null);
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    return new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.92));
  }
}
