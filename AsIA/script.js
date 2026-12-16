const WEBHOOK_URL = "[https://n8n.incluc0de.com.br/webhook/e016cd76-6d17-42e2-856b-e54911d36482](https://n8n.incluc0de.com.br/webhook/e016cd76-6d17-42e2-856b-e54911d36482)";
const TIMEOUT_MS = 35000;
const PLACEHOLDER_PADRAO = "Descreva a situação ou sua dúvida...";

const mensagens = document.getElementById("mensagens");
const atalhos = document.getElementById("atalhos");
const form = document.getElementById("form");
const texto = document.getElementById("texto");
const enviar = document.getElementById("enviar");
const btnMic = document.getElementById("btn-mic");
const btnLoc = document.getElementById("btn-loc");
const botoesAtalho = document.querySelectorAll("#atalhos button");
const botoesTeste = document.querySelectorAll("#testes-lista button");

// Simple Memory do n8n na aba aberta agr
function obterSessao(nova) {
  let id = null;
  try { if (!nova) id = sessionStorage.getItem("session_id"); } catch (e) {}
  if (!id) {
    id = "sessao-" + Date.now();
    try { sessionStorage.setItem("session_id", id); } catch (e) {}
  }
  return id;
}

let sessionId = obterSessao(false);
let localizacaoAtual = "Não informada";
let requisicaoAtual = 0;
let controladorAtual = null;

// Text-to-Speech
const suportaTTS = "speechSynthesis" in window;
let botaoTtsAtivo = null;

function pararAudio() {
  if (suportaTTS) window.speechSynthesis.cancel();
  if (botaoTtsAtivo) {
    botaoTtsAtivo.textContent = "🔊 Ouvir orientações";
    botaoTtsAtivo.classList.remove("falando");
    botaoTtsAtivo = null;
  }
}

function limparTextoParaFala(txt) {
  return String(txt ?? "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/[#*_`>-]/g, " ")
    .replace(/\n+/g, ". ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function anexarBotaoAudio(divMsg, textoBruto) {
  if (!suportaTTS) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-tts";
  btn.textContent = "🔊 Ouvir orientações";
  btn.setAttribute("aria-label", "Ouvir orientações em áudio");

  btn.addEventListener("click", () => {
    const mesmoBotao = botaoTtsAtivo === btn;
    pararAudio();
    if (mesmoBotao) return;

    const fala = new SpeechSynthesisUtterance(limparTextoParaFala(textoBruto));
    fala.lang = "pt-BR";
    fala.rate = 1.05;

    botaoTtsAtivo = btn;
    btn.textContent = "⏹️ Parar áudio";
    btn.classList.add("falando");

    fala.onend = () => { if (botaoTtsAtivo === btn) pararAudio(); };
    fala.onerror = () => { if (botaoTtsAtivo === btn) pararAudio(); };

    window.speechSynthesis.speak(fala);
  });

  divMsg.appendChild(btn);
}

// Entrada por Voz (Web Speech API)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let reconhecimento = null;
let ouvindo = false;

function finalizarEstadoMic(msgPlaceholder) {
  ouvindo = false;
  if (btnMic) {
    btnMic.classList.remove("ouvindo");
    btnMic.setAttribute("aria-pressed", "false");
    btnMic.title = "Falar situação por voz";
  }
  texto.placeholder = msgPlaceholder || PLACEHOLDER_PADRAO;
  if (msgPlaceholder) {
    setTimeout(() => {
      if (!ouvindo) texto.placeholder = PLACEHOLDER_PADRAO;
    }, 3000);
  }
}

if (btnMic) {
  if (!SpeechRecognition) {
    btnMic.classList.add("oculto");
  } else {
    reconhecimento = new SpeechRecognition();
    reconhecimento.lang = "pt-BR";
    reconhecimento.continuous = false;
    reconhecimento.interimResults = true;
    reconhecimento.maxAlternatives = 1;

    let transcricaoFinal = "";

    reconhecimento.onstart = () => {
      pararAudio();
      ouvindo = true;
      transcricaoFinal = "";
      btnMic.classList.add("ouvindo");
      btnMic.setAttribute("aria-pressed", "true");
      btnMic.title = "Parar gravação";
      texto.placeholder = "Ouvindo... descreva a situação...";
    };

    reconhecimento.onresult = (ev) => {
      let parcial = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const trecho = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) transcricaoFinal += trecho;
        else parcial += trecho;
      }
      texto.value = (transcricaoFinal || parcial).trim();
    };

    reconhecimento.onerror = (ev) => {
      const aviso = ev.error === "not-allowed"
        ? "Permissão de microfone negada"
        : "Não foi possível captar o áudio";
      finalizarEstadoMic(aviso);
    };

    reconhecimento.onend = () => {
      const pronta = transcricaoFinal.trim();
      finalizarEstadoMic();
      if (pronta && !enviar.disabled) {
        texto.value = "";
        perguntar(pronta);
      } else if (texto.value.trim()) {
        texto.focus();
      }
    };

    btnMic.addEventListener("click", () => {
      if (enviar.disabled) return;
      if (ouvindo) {
        reconhecimento.stop();
      } else {
        try { reconhecimento.start(); } catch (e) {}
      }
    });
  }
}

//  Geolocalização Opcional
if (btnLoc) {
  btnLoc.addEventListener("click", () => {
    if (!navigator.geolocation) {
      btnLoc.textContent = "📍 Geolocalização indisponível";
      return;
    }
    btnLoc.textContent = "📍 Obtendo coordenadas...";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        localizacaoAtual = `${lat},${lng}`;
        btnLoc.textContent = `📍 Localização ativa (${lat},${lng})`;
        btnLoc.classList.add("ativa");
      },
      () => {
        localizacaoAtual = "Não informada";
        btnLoc.textContent = "📍 Localização não autorizada (opcional)";
        btnLoc.classList.remove("ativa");
      },
      { timeout: 8000 }
    );
  });
}

function definirCarregando(ativo) {
  enviar.disabled = ativo;
  if (btnMic) btnMic.disabled = ativo;
  botoesAtalho.forEach((b) => { b.disabled = ativo; });
  botoesTeste.forEach((b) => { b.disabled = ativo; });
}

function escapar(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Converte o texto do agente (**negrito** do md, listas e telefones) em HTML seguro
function formatar(txt) {
  const linhas = escapar(txt)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\b(192|193)\b/g, '<a class="tel-link" href="tel:$1">$1</a>')
    .split("\n");

  let html = "", lista = null;
  for (const l of linhas) {
    const num = l.match(/^\s*(\d+)[.)]\s+(.*)/);
    const bul = l.match(/^\s*[-*•]\s+(.*)/);
    const tipo = num ? "ol" : bul ? "ul" : null;
    if (tipo !== lista) {
      if (lista) html += "</" + lista + ">";
      if (tipo) html += "<" + tipo + ">";
      lista = tipo;
    }
    // value preserva a numeração do agente quando sub-itens interrompem a lista
    if (num) html += '<li value="' + num[1] + '">' + num[2] + "</li>";
    else if (bul) html += "<li>" + bul[1] + "</li>";
    else if (l.trim()) html += "<p>" + l + "</p>";
  }
  if (lista) html += "</" + lista + ">";
  return html;
}

function criarElementoMsg(classe, html) {
  const div = document.createElement("div");
  div.className = "msg " + classe;
  div.innerHTML = html;
  return div;
}

function adicionar(classe, html) {
  const div = criarElementoMsg(classe, html);
  mensagens.appendChild(div);
  mensagens.scrollTop = mensagens.scrollHeight;
  return div;
}

function boasVindas() {
  pararAudio();
  mensagens.innerHTML = "";
  if (atalhos) atalhos.classList.remove("oculto");
  const msgInicial = adicionar(
    "bot",
    "Olá! 👋 Sou o <strong>Consultor Virtual de Primeiros Socorros</strong> 🚑, e estou aqui para orientar você em <strong>primeiros socorros e Suporte Básico de Vida</strong>. " +
      "Descreva ou dite a situação (ex.: sangramento, engasgo, desmaio, queimadura) ou escolha um atalho abaixo.<br><br>" +
      '<strong>Em caso de emergência, ligue imediatamente para <a class="tel-link" href="tel:192">192 (SAMU)</a> ou <a class="tel-link" href="tel:193">193 (Bombeiros)</a>.</strong>'
  );
  anexarBotaoAudio(
    msgInicial,
    "Olá! Sou o Consultor Virtual de Primeiros Socorros. Descreva ou dite a situação e eu oriento você passo a passo. Em caso de emergência, ligue imediatamente para 192 ou 193."
  );
}

function reiniciarConversa() {
  pararAudio();
  if (ouvindo && reconhecimento) reconhecimento.stop();
  requisicaoAtual++;
  if (controladorAtual) {
    controladorAtual.abort();
    controladorAtual = null;
  }
  definirCarregando(false);
  sessionId = obterSessao(true);
  boasVindas();
}

async function perguntar(msg) {
  pararAudio();
  if (ouvindo && reconhecimento) reconhecimento.stop();

  const reqId = ++requisicaoAtual;
  if (controladorAtual) controladorAtual.abort();
  controladorAtual = new AbortController();
  const timeoutId = setTimeout(() => controladorAtual.abort(), TIMEOUT_MS);

  if (atalhos) atalhos.classList.add("oculto");
  adicionar("user", escapar(msg));
  const aguardando = adicionar("bot digitando", "Analisando a situação...");
  definirCarregando(true);

  try {
    const r = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controladorAtual.signal,
      body: JSON.stringify({
        user_message: msg,
        session_id: sessionId,
        localizacao: localizacaoAtual
      })
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const dados = await r.json();
    if (reqId !== requisicaoAtual) return;
    if (dados.status !== "success" || !dados.response) throw new Error("resposta inválida");

    if (dados.session_id) {
      sessionId = dados.session_id;
      try { sessionStorage.setItem("session_id", sessionId); } catch (e) {}
    }

    aguardando.className = "msg bot";
    aguardando.innerHTML = formatar(dados.response);
    anexarBotaoAudio(aguardando, dados.response);

    let alvoScroll = aguardando;
    if (dados.despacho && dados.despacho.acionado) {
      const cardDespacho = criarElementoMsg(
        "despacho",
        `🚨 <strong>Alerta encaminhado automaticamente (Simulação)</strong><br>` +
          `<strong>Destino:</strong> ${escapar(dados.despacho.servico_destino)} · ` +
          `<strong>Gravidade:</strong> ${escapar(dados.despacho.gravidade)}<br>` +
          `<strong>Resumo:</strong> ${escapar(dados.despacho.resumo_tecnico)}<br>` +
          `<strong>Localização:</strong> ${escapar(dados.despacho.localizacao || localizacaoAtual)}`
      );
      mensagens.insertBefore(cardDespacho, aguardando);
      alvoScroll = cardDespacho;
    }

    mensagens.scrollTo({
      top: Math.max(0, alvoScroll.offsetTop - 12),
      behavior: "smooth"
    });
  } catch (e) {
    if (reqId !== requisicaoAtual) return;
    const motivo = e.name === "AbortError" ? "tempo limite excedido" : e.message;
    aguardando.className = "msg erro";
    aguardando.innerHTML =
      "Não foi possível falar com o assistente agora (" +
      escapar(motivo) +
      '). <strong>Se for uma emergência, ligue <a class="tel-link" href="tel:192">192</a> ou <a class="tel-link" href="tel:193">193</a>.</strong>';
    mensagens.scrollTop = mensagens.scrollHeight;
  } finally {
    clearTimeout(timeoutId);
    if (reqId === requisicaoAtual) {
      controladorAtual = null;
      definirCarregando(false);
      texto.focus();
    }
  }
}

form.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const msg = texto.value.trim();
  if (!msg || enviar.disabled) return;
  texto.value = "";
  perguntar(msg);
});

botoesAtalho.forEach((b) =>
  b.addEventListener("click", () => {
    if (!enviar.disabled) perguntar(b.dataset.msg);
  })
);

botoesTeste.forEach((b) =>
  b.addEventListener("click", () => {
    if (enviar.disabled) return;
    reiniciarConversa();
    perguntar(b.dataset.msg);
  })
);

document.getElementById("nova").addEventListener("click", () => {
  reiniciarConversa();
  texto.focus();
});

boasVindas();