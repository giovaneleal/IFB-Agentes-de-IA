const WEBHOOK_URL = "https://n8n.incluc0de.com.br/webhook/e016cd76-6d17-42e2-856b-e54911d36482";

const mensagens = document.getElementById("mensagens");
const form = document.getElementById("form");
const texto = document.getElementById("texto");
const enviar = document.getElementById("enviar");
const btnLoc = document.getElementById("btn-loc");
const botoesAtalho = document.querySelectorAll("#atalhos button");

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
        btnLoc.textContent = "📍 Permissão negada (opcional)";
        btnLoc.classList.remove("ativa");
      },
      { timeout: 8000 }
    );
  });
}

function definirCarregando(ativo) {
  enviar.disabled = ativo;
  botoesAtalho.forEach((b) => { b.disabled = ativo; });
}

function escapar(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Converte o texto do agente (markdown simples: **negrito**, listas) em HTML seguro
function formatar(txt) {
  const linhas = escapar(txt).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").split("\n");
  let html = "", lista = null;
  for (const l of linhas) {
    const num = l.match(/^\s*(\d+)[.)]\s+(.*)/), bul = l.match(/^\s*[-*•]\s+(.*)/);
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

function adicionar(classe, html) {
  const div = document.createElement("div");
  div.className = "msg " + classe;
  div.innerHTML = html;
  mensagens.appendChild(div);
  mensagens.scrollTop = mensagens.scrollHeight;
  return div;
}

function boasVindas() {
  mensagens.innerHTML = "";
  adicionar(
    "bot",
    "Olá! 👋 Sou o <strong>Consultor Virtual de Primeiros Socorros</strong> 🚑, e estou aqui para orientar você em <strong>primeiros socorros e Suporte Básico de Vida</strong>. " +
      "Descreva a situação (ex.: sangramento, engasgo, desmaio, queimadura) e eu oriento você passo a passo.<br><br>" +
      "<strong>Em caso de emergência, ligue imediatamente para 192 (SAMU) ou 193 (Bombeiros).</strong>"
  );
}

async function perguntar(msg) {
  adicionar("user", escapar(msg));
  const aguardando = adicionar("bot digitando", "Analisando a situação...");
  definirCarregando(true);
  try {
    const r = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_message: msg,
        session_id: sessionId,
        localizacao: localizacaoAtual
      })
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const dados = await r.json();
    if (dados.status !== "success" || !dados.response) throw new Error("resposta inválida");
    if (dados.session_id) sessionId = dados.session_id;
    aguardando.className = "msg bot";
    aguardando.innerHTML = formatar(dados.response);

    if (dados.despacho && dados.despacho.acionado) {
      adicionar(
        "despacho",
        `🚨 <strong>Alerta encaminhado automaticamente (Simulação)</strong><br>` +
          `<strong>Destino:</strong> ${escapar(dados.despacho.servico_destino)} · ` + `<strong>Gravidade:</strong> ${escapar(dados.despacho.gravidade)}<br>` +
          `<strong>Resumo:</strong> ${escapar(dados.despacho.resumo_tecnico)}<br>` + `<strong>Localização:</strong> ${escapar(dados.despacho.localizacao || localizacaoAtual)}`
      );
    }
  } catch (e) {
    aguardando.className = "msg erro";
    aguardando.innerHTML =
      "Não foi possível falar com o assistente agora (" +
      escapar(e.message) +
      "). <strong>Se for uma emergência, ligue 192 ou 193.</strong>";
  } finally {
    definirCarregando(false);
    mensagens.scrollTop = mensagens.scrollHeight;
    texto.focus();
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

document.getElementById("nova").addEventListener("click", () => {
  sessionId = obterSessao(true);
  boasVindas();
});

boasVindas();
