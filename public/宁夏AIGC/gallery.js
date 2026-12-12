const cards = Array.from(document.querySelectorAll(".card"));
const byId = (id) => document.getElementById(id);
const dialog = document.querySelector("dialog");
const filters = document.querySelector(".filters");
const status = byId("status");
let featured = 0;
let toastTimer;

function showFeature(index) {
  featured = (index + cards.length) % cards.length;
  const card = cards[featured];
  const shot = card.querySelector(".thumb img");
  byId("hero-image").src = shot.src;
  byId("hero-image").alt = shot.alt;
  byId("feature-name").textContent = card.dataset.name;
  byId("feature-cat").textContent = card.dataset.category;
  byId("count").textContent =
    String(featured + 1).padStart(2, "0") +
    " / " +
    String(cards.length).padStart(2, "0");
  byId("feature-link").href = card.querySelector(".demo-link").href;
  byId("feature-link").setAttribute(
    "aria-label",
    "打开" + card.dataset.name + "演示",
  );
}

byId("prev").addEventListener("click", () => showFeature(featured - 1));
byId("next").addEventListener("click", () => showFeature(featured + 1));
document.querySelector(".steppers").hidden = false;

for (const button of filters.querySelectorAll("button")) {
  button.addEventListener("click", () => {
    const category = button.textContent;
    for (const other of filters.querySelectorAll("button")) {
      other.setAttribute("aria-pressed", String(button === other));
    }
    for (const card of cards)
      card.hidden = category !== "全部" && card.dataset.category !== category;
    status.textContent =
      category +
      "，显示 " +
      cards.filter((card) => !card.hidden).length +
      " 个项目";
  });
}
filters.hidden = false;

function notify(message) {
  const toast = document.querySelector(".toast");
  status.textContent = message;
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 2200);
}

for (const card of cards) {
  const url = card.querySelector(".demo-link").href;
  card.querySelector("[data-preview]").addEventListener("click", () => {
    const shot = card.querySelector(".thumb img");
    if (!dialog.showModal) {
      window.open(shot.src, "_blank", "noopener");
      return;
    }
    byId("preview-name").textContent = card.dataset.name;
    byId("large-image").src = shot.src;
    byId("large-image").alt = shot.alt;
    byId("large-link").href = url;
    dialog.showModal();
  });
  const copy = card.querySelector(".copy");
  if (navigator.clipboard?.writeText) {
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url);
        notify("已复制" + card.dataset.name + "的网址");
      } catch {
        notify("请长按或右键网址以复制链接");
      }
    });
  }
}
dialog.querySelector(".close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  )
    dialog.close();
});
