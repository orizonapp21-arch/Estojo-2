# A9 Smart Control (protótipo 0.4)

PWA em HTML, CSS e JavaScript puro (módulos ES). Sem build, sem dependências, sem serviço pago.

## Importante: onde o app é instalado

O app é instalado **no celular** (Redmi Note 11S, Chrome), não dentro do estojo A9 Pro.
O estojo é o aparelho que o app vai controlar no futuro. Hoje o app funciona sozinho,
sem o estojo, e a ligação real ainda depende de descobrir o protocolo do A9 Pro.

## O que funciona

- Conectar: o botão abre uma folha com duas opções. "Bluetooth real" usa o Chrome. "Modo demonstração"
  mostra o app como ficaria conectado (bateria do estojo e dos fones, apps), tudo marcado como SIMULADO.
- Apps do estojo: catálogo com Câmera remota. A instalação só existe como simulação, no modo demonstração.
  Com o app instalado, a aba Câmera mostra a imagem da câmera dentro de um estojo simulado.

- Início: estado de conexão, bateria (marcada como SIMULADA), identificação do dispositivo.
- Display: foto da galeria, recorte/zoom/posição, 4 proporções, 6 temas prontos, Meus temas, histórico.
  "Aplicar tema" muda só a prévia dentro do app.
- Câmera: câmera traseira ao vivo, temporizador 3/5/10 s, foto salva em Downloads, trocar câmera,
  simulação dos botões do estojo (identificada como simulação).
- Bluetooth: Web Bluetooth real do Chrome (BLE). Você escolhe o dispositivo na lista do Chrome.
  Se ele expuser o serviço padrão de bateria/informações, o app lê. Nada além disso.
- Configurações, temas salvos (IndexedDB), preferências (localStorage), instalável, abre offline.

## O que NÃO funciona (de propósito)

- Enviar imagem/tema ao estojo e controlar a câmera pelo estojo: protocolo desconhecido.
  `js/bluetooth.js` tem a classe `A9Protocol`, que hoje só lança erro explícito.
  É ali que o protocolo real entra quando for identificado.
- Muitos estojos de fone usam Bluetooth clássico, que o Chrome não enxerga via Web Bluetooth.
  Se o A9 Pro não aparecer na lista, esse é o motivo provável.

## Publicar em HTTPS (necessário para a câmera e o Bluetooth)

Qualquer hospedagem estática serve. A pasta inteira é o site (o `index.html` fica na raiz).

**Netlify Drop (mais rápido):** abra https://app.netlify.com/drop e arraste esta pasta.
**GitHub Pages:** crie um repositório, envie estes arquivos na raiz e ative em Settings > Pages (branch main, pasta root).
**Cloudflare Pages:** "Upload assets" e envie a pasta.

## Instalar no Redmi Note 11S

1. No Chrome do celular, abra o endereço https:// da hospedagem.
2. Toque no menu (três pontos) > "Instalar app" (ou "Adicionar à tela inicial").
3. Abra pelo ícone "A9 Control". Ele abre em tela cheia.
4. Na aba Câmera, toque em "Ligar câmera" e permita o acesso.

## Rodar no computador

    cd a9-smart-control
    python3 -m http.server 8080
    # abra http://localhost:8080

`localhost` conta como seguro, então câmera e instalação funcionam no computador.
No celular pela rede local (http://192.168...) a câmera NÃO funciona; use a hospedagem HTTPS.

## Atualizar uma versão já instalada

Troque `VERSION` em `sw.js` (ex.: v3 para v4) antes de publicar de novo.

## Checklist de teste no celular

- [ ] Abre em HTTPS e oferece "Instalar app"
- [ ] Escolher foto da galeria, arrastar, dar zoom com dois dedos
- [ ] Aplicar tema muda a prévia do estojo na tela Início
- [ ] Fecha e abre o app: o tema continua aplicado
- [ ] Câmera traseira liga; foto sem timer e com 3, 5 e 10 s
- [ ] Foto aparece em Downloads (e na Galeria, conforme o app de galeria)
- [ ] Bluetooth > Procurar dispositivos abre a lista do Chrome
- [ ] Modo muda de "Demonstração" para "Conectado" só com conexão real
- [ ] Modo avião: o app abre offline

## Estrutura

    index.html            telas
    css/styles.css        visual
    js/main.js            telas e fluxo
    js/store.js           preferências e temas (armazenamento local)
    js/editor.js          recorte, zoom e posição
    js/themes.js          galeria de temas
    js/camera.js          câmera
    js/bluetooth.js       camada Bluetooth (ponto de integração futura)
    sw.js, manifest.webmanifest, icons/
