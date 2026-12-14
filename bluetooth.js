// Camada de comunicação Bluetooth.
//
// Só usa o que existe de verdade: a Web Bluetooth API do Chrome (BLE/GATT) e os serviços
// padrão da especificação Bluetooth SIG (Battery Service e Device Information).
// NÃO existe aqui nenhum comando, UUID ou protocolo do A9 Pro: isso ainda precisa ser descoberto.
// O ponto de integração futuro é a classe `A9Protocol` abaixo.

export const SIG = {
  battery: "battery_service",
  batteryLevel: "battery_level",
  deviceInfo: "device_information",
  manufacturer: "manufacturer_name_string",
  model: "model_number_string",
  firmware: "firmware_revision_string",
};

export class ProtocolUnavailableError extends Error {
  constructor() {
    super("Protocolo do A9 Pro ainda não identificado. Nada é enviado ao estojo.");
    this.name = "ProtocolUnavailableError";
  }
}

// Ponto de extensão: quando o protocolo real for conhecido, implemente aqui.
// Enquanto isso, qualquer tentativa falha de forma explícita (nunca finge sucesso).
export class A9Protocol {
  constructor(/* server */) {}
  async sendImage(/* blob */) { throw new ProtocolUnavailableError(); }
  async sendTheme(/* theme */) { throw new ProtocolUnavailableError(); }
  async onCameraButton(/* handler */) { throw new ProtocolUnavailableError(); }
}

class BluetoothLayer extends EventTarget {
  constructor() {
    super();
    this.state = "idle"; // idle | scanning | connecting | connected | error
    this.device = null;
    this.server = null;
    this.info = {};
    this.battery = null; // só preenchido se o dispositivo expõe o serviço padrão de bateria
    this.protocol = null;
    this.demo = false; // modo demonstração: NÃO há dispositivo real
    this.simBattery = { case: 76, left: 82, right: 79 };
    this.log = [];
    this.lastError = "";
  }

  get supported() { return "bluetooth" in navigator; }
  get secure() { return window.isSecureContext; }
  get connected() { return this.state === "connected"; }
  get mode() { return !this.connected ? "off" : this.demo ? "sim" : "live"; }

  // Demonstração visual. Não abre Bluetooth, não fala com nenhum aparelho e todos os valores são fictícios.
  startDemo() {
    this.demo = true;
    this.device = { name: "A9 Pro (simulado)", id: "simulado" };
    this.info = { manufacturer: "simulado", model: "A9 Pro (simulado)", firmware: "simulado" };
    this.battery = null;
    this.protocol = null;
    this.note("Modo demonstração iniciado. Não existe dispositivo real conectado.");
    this.change("connected");
  }

  note(text) {
    this.log.unshift({ at: Date.now(), text });
    this.log.length = Math.min(this.log.length, 30);
    this.change();
  }

  change(state) {
    if (state) this.state = state;
    this.dispatchEvent(new Event("change"));
  }

  // O Chrome mostra o seletor de dispositivos; o app não tem acesso à lista antes da escolha.
  async scan() {
    if (!this.supported) throw new Error("Web Bluetooth não está disponível neste navegador. Use o Chrome no Android.");
    if (!this.secure) throw new Error("Bluetooth exige HTTPS.");
    this.lastError = "";
    this.change("scanning");
    this.note("Abrindo o seletor de dispositivos do Chrome…");
    let device;
    try {
      device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [SIG.battery, SIG.deviceInfo],
      });
    } catch (e) {
      this.change("idle");
      if (e.name === "NotFoundError") { this.note("Nenhum dispositivo escolhido."); return null; }
      this.lastError = e.message;
      this.note("Erro ao procurar: " + e.message);
      throw e;
    }
    this.note(`Dispositivo escolhido: ${device.name || "sem nome"}`);
    return this.connect(device);
  }

  async connect(device) {
    this.demo = false;
    this.device = device;
    this.info = {};
    this.battery = null;
    device.removeEventListener("gattserverdisconnected", this.onDrop);
    this.onDrop = () => {
      this.server = null;
      this.battery = null;
      this.protocol = null;
      this.note("Dispositivo desconectado.");
      this.change("idle");
    };
    device.addEventListener("gattserverdisconnected", this.onDrop);

    this.change("connecting");
    try {
      this.server = await device.gatt.connect();
    } catch (e) {
      this.lastError = e.message;
      this.note("Falha ao conectar: " + e.message);
      this.change("error");
      throw e;
    }
    this.note("Conexão GATT estabelecida.");
    await this.readStandardInfo();
    this.protocol = new A9Protocol(this.server);
    this.change("connected");
    return device;
  }

  // Leituras opcionais: só funcionam se o dispositivo expõe os serviços padrão.
  async readStandardInfo() {
    try {
      const svc = await this.server.getPrimaryService(SIG.battery);
      const ch = await svc.getCharacteristic(SIG.batteryLevel);
      this.battery = (await ch.readValue()).getUint8(0);
      this.note(`Bateria lida do dispositivo: ${this.battery}%`);
    } catch {
      this.note("O dispositivo não expõe o serviço padrão de bateria.");
    }
    try {
      const svc = await this.server.getPrimaryService(SIG.deviceInfo);
      const dec = new TextDecoder();
      for (const [key, uuid] of [["manufacturer", SIG.manufacturer], ["model", SIG.model], ["firmware", SIG.firmware]]) {
        try { this.info[key] = dec.decode(await (await svc.getCharacteristic(uuid)).readValue()); } catch { /* campo ausente */ }
      }
    } catch {
      this.note("O dispositivo não expõe o serviço padrão de informações.");
    }
  }

  disconnect() {
    if (this.demo) {
      this.demo = false;
      this.device = null;
      this.info = {};
      this.note("Demonstração encerrada.");
      this.change("idle");
      return;
    }
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
    else this.onDrop?.();
  }

  async sendTheme(theme) {
    if (!this.protocol) throw new ProtocolUnavailableError();
    return this.protocol.sendTheme(theme);
  }
}

export const bt = new BluetoothLayer();
