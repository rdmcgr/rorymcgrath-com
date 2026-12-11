import { setupMusic } from "./music/music.js?v=20261210.2";
import { setupQuiz } from "./quiz/quiz.js?v=20261201.9";
import { setupBookshelf } from "./bookshelf/bookshelf.js?v=20261119.2";

document.getElementById("copyright-year").textContent = new Date().getFullYear();

const contactDialog = document.getElementById("contact-dialog");
const contactOpen = document.getElementById("contact-open");
const contactForm = document.getElementById("contact-form");
const contactStatus = document.getElementById("contact-status");
const contactCopy = document.getElementById("contact-copy");
const contactHumanCheck = document.getElementById("contact-human-check");
const contactSubmit = contactForm.querySelector("button[type=submit]");
let contactReady = false;

contactOpen.addEventListener("click", () => {
  contactDialog.showModal();
  document.getElementById("contact-name").focus();
  if (contactReady) {
    contactStatus.textContent = "";
    return;
  }
  contactSubmit.disabled = true;
  contactStatus.textContent = "Preparing secure connection…";
  contactHumanCheck.addEventListener("load", () => {
    contactReady = true;
    contactSubmit.disabled = false;
    contactStatus.textContent = "";
  }, { once: true });
  contactHumanCheck.src = `${contactHumanCheck.dataset.src}?check=${Date.now()}`;
});

contactForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!contactReady) return;
  const fields = Object.fromEntries(new FormData(contactForm));
  contactSubmit.disabled = true;
  contactStatus.textContent = "Sending note…";

  try {
    const response = await fetch(contactForm.action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.message || "Unable to send your note. Please try again later.");
    contactForm.reset();
    contactStatus.textContent = "Note sent. Thanks for reaching out.";
  } catch (error) {
    contactStatus.textContent = error.message || "Unable to send your note. Please try again later.";
  } finally {
    contactSubmit.disabled = false;
  }
});

const sectionTabs = [...document.querySelectorAll(".section-tab")];
const sectionPanels = [...document.querySelectorAll(".section-panel")];
const travelTab = document.getElementById("travel-tab");
const booksTab = document.getElementById("books-tab");
const bookshelf = setupBookshelf(document.getElementById("books-panel"));
const musicTab = document.getElementById("music-tab");
const music = setupMusic(document.getElementById("music-panel"));
const quizTab = document.getElementById("quiz-tab");
const quiz = setupQuiz(document.getElementById("quiz-panel"));
const generalContactCopy = "Have an idea or a fun side quest? Send it my way. Or just send a friendly note to say hello.";
const travelContactCopy = "Have an idea for a trip? Send it my way. Or just send a friendly note to say hello.";
const booksContactCopy = "Have book recommendation? Send it my way. Or just send a friendly note to say hello.";
const musicContactCopy = "Have I missed something we used to listen to? Send it my way. Or just send a friendly note to say hello.";
const sectionLinks = new Map([
  ["#sidequests", document.getElementById("projects-tab")],
  ["#books", booksTab],
  ["#music", musicTab],
  ["#quiz", quizTab],
]);

function showSection(selectedTab, updateLocation = false) {
  const selectedPanelId = selectedTab.getAttribute("aria-controls");

  contactCopy.textContent = selectedTab === travelTab
    ? travelContactCopy
    : selectedTab === booksTab
      ? booksContactCopy
      : selectedTab === musicTab
        ? musicContactCopy
        : generalContactCopy;

  sectionTabs.forEach((tab) => {
    const active = tab === selectedTab;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  });

  sectionPanels.forEach((panel) => {
    panel.hidden = panel.id !== selectedPanelId;
  });

  if (updateLocation) {
    const directLink = [...sectionLinks].find(([, tab]) => tab === selectedTab)?.[0];
    if (directLink && window.location.hash !== directLink) {
      history.replaceState(null, "", directLink);
    } else if (!directLink && sectionLinks.has(window.location.hash)) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  if (selectedTab === musicTab) music.load();
  if (selectedTab === booksTab) bookshelf.load();
  if (selectedTab === quizTab) quiz.load();
}

sectionTabs.filter(tab => !tab.hidden).forEach((tab, index, visibleTabs) => {
  tab.addEventListener("click", () => showSection(tab, true));
  tab.addEventListener("keydown", (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === 'Home' ? 0
      : event.key === 'End' ? visibleTabs.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + visibleTabs.length) % visibleTabs.length;
    visibleTabs[nextIndex].focus();
    showSection(visibleTabs[nextIndex], true);
  });
});

function showLinkedSection() {
  showSection(sectionLinks.get(window.location.hash) ?? travelTab);
}

showLinkedSection();
window.addEventListener("hashchange", showLinkedSection);
