"use strict";

const form = document.querySelector("#question-form");
const input = document.querySelector("#question");
const send = document.querySelector("#send");
const feedback = document.querySelector("#feedback");
const result = document.querySelector("#result");
const status = document.querySelector("#service-status");
const documentList = document.querySelector("#document-list");
const suggestions = [...document.querySelectorAll(".suggestions button")];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) {
    const message = typeof data.detail === "string" ? data.detail : "ตรวจสอบคำถามแล้วลองอีกครั้ง";
    throw new Error(message);
  }
  return data;
}

async function checkStatus() {
  try {
    await request("/health");
    status.dataset.state = "ready";
    status.textContent = "พร้อมตอบคำถาม";
    status.removeAttribute("title");
  } catch (error) {
    status.dataset.state = "error";
    status.textContent = "Ollama ยังไม่พร้อม";
    status.title = error.message;
  }
}

async function loadDocuments() {
  try {
    const documents = await request("/documents");
    document.querySelector("#document-count").textContent = `${documents.length} เอกสาร`;
    for (const doc of documents) {
      const entry = element("details");
      entry.id = `doc-${doc.id}`;
      entry.append(element("summary", doc.title));
      for (const section of doc.sections) {
        const block = element("div", "", "document-section");
        block.append(element("h3", section.section), element("p", section.text, "excerpt"));
        entry.append(block);
      }
      documentList.append(entry);
    }
    revealDocument();
  } catch {
    documentList.textContent = "เปิดรายการเอกสารไม่สำเร็จ กรุณาโหลดหน้าใหม่";
  }
}

function revealDocument() {
  if (!location.hash.startsWith("#doc-")) return;
  const entry = document.getElementById(location.hash.slice(1));
  if (entry) {
    entry.open = true;
    entry.scrollIntoView({ block: "start" });
  }
}

function showAnswer(question, response) {
  document.querySelector("#asked-question").textContent = question;
  document.querySelector("#answer").textContent = response.answer;
  document.querySelector("#answer-meta").textContent =
    `${response.model} · ${(response.latency_ms / 1000).toLocaleString("th-TH", { maximumFractionDigits: 1 })} วินาที`;
  const sourceList = document.querySelector("#source-list");
  sourceList.replaceChildren();
  for (const source of response.sources) {
    const entry = element("details");
    const link = element("a", "เปิดเอกสารฉบับเต็ม", "source-link");
    link.href = `#doc-${source.document}`;
    link.addEventListener("click", () => {
      const fullDocument = document.getElementById(link.hash.slice(1));
      if (fullDocument) fullDocument.open = true;
    });
    entry.append(element("summary", `${source.title} · ${source.section}`),
      element("p", source.text, "excerpt"), link);
    sourceList.append(entry);
  }
  document.querySelector("#sources").hidden = !response.sources.length;
  result.hidden = false;
  document.querySelector("#result-title").focus();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  const question = input.value.trim();
  if (question.length < 2) {
    feedback.className = "error";
    feedback.textContent = "พิมพ์คำถามอย่างน้อย 2 ตัวอักษร";
    feedback.hidden = false;
    input.focus();
    return;
  }
  send.disabled = true;
  suggestions.forEach((button) => { button.disabled = true; });
  result.hidden = true;
  feedback.hidden = false;
  feedback.className = "";
  feedback.textContent = "กำลังค้นเอกสารและสร้างคำตอบ…";
  try {
    const answer = await request("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    feedback.hidden = true;
    showAnswer(question, answer);
  } catch (error) {
    feedback.className = "error";
    feedback.textContent = error.message;
  } finally {
    send.disabled = false;
    suggestions.forEach((button) => { button.disabled = false; });
    checkStatus();
  }
});

for (const button of suggestions) {
  button.addEventListener("click", () => {
    input.value = button.textContent;
    form.requestSubmit();
  });
}

window.addEventListener("hashchange", revealDocument);
checkStatus();
loadDocuments();
