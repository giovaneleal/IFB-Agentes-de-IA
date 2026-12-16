const WEBHOOK_URL = "https://n8n.incluc0de.com.br/webhook/e016cd76-6d17-42e2-856b-e54911d36482";
const TIMEOUT_MS = 35000;

const mensagens = document.getElementById("mensagens");
const atalhos = document.getElementById("atalhos");
const form = document.getElementById("form");
const texto = document.getElementById("texto");
const enviar = document.getElementById("enviar");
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
  botoesAtalho.forEach((b) => { b.disabled = ativo; });
  botoesTeste.forEach((b) => { b.disabled = ativo; });
}

function escapar(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Coverte o texto do agente (**negrito** do md, listas e tel) em HTML seguro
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
  mensagens.innerHTML = "";
  if (atalhos) atalhos.classList.remove("oculto");
  adicionar(
    "bot",
    "Olá! 👋 Sou o <strong>Consultor Virtual de Primeiros Socorros</strong> 🚑, e estou aqui para orientar você em <strong>primeiros socorros e Suporte Básico de Vida</strong>. " +
      "Descreva a situação (ex.: sangramento, engasgo, desmaio, queimadura) ou escolha um atalho abaixo.<br><br>" +
      '<strong>Em caso de emergência, ligue imediatamente para <a class="tel-link" href="tel:192">192 (SAMU)</a> ou <a class="tel-link" href="tel:193">193 (Bombeiros)</a>.</strong>'
  );
}

function reiniciarConversa() {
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
