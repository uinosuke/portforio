// ===============================
// 設定
// ===============================
const API_BASE = "https://delicate-sunset-ea8a.d08084222816.workers.dev";
const APP_VERSION = "2026-07-17-mobile-sheet-drag-v3";
console.info(`[portfolio] ${APP_VERSION}`);

// ===============================
// DOM取得
// ===============================
const worksList = document.getElementById("works-list");
const recentWorksList = document.getElementById("recent-works-list");
const homeRecentList = document.getElementById("home-recent-list");
const homeDesignCount = document.getElementById("home-design-count");
const homeRecentCount = document.getElementById("home-recent-count");
const homeRecentRange = document.getElementById("home-recent-range");
const galleryCount = document.getElementById("gallery-count");
const recentCount = document.getElementById("recent-count");
const mobileGalleryCount = document.getElementById("mobile-gallery-count");
const mobileRecentCount = document.getElementById("mobile-recent-count");
const galleryTotalLabel = document.getElementById("gallery-total-label");
const recentTotalLabel = document.getElementById("recent-total-label");
const recentRange = document.getElementById("recent-range");
const recentSummaryRange = document.getElementById("recent-summary-range");
const filterChips = document.querySelectorAll(".filter-chip");
const viewer = document.getElementById("image-viewer");
const viewerImage = document.getElementById("viewer-image");
const viewerTitle = document.getElementById("viewer-title");
const viewerTags = document.getElementById("viewer-tags");
const viewerDate = document.getElementById("viewer-date");
const viewerDescription = document.getElementById("viewer-description");
const btnPrev = document.getElementById("viewer-prev");
const btnNext = document.getElementById("viewer-next");
const viewerCloseBtn = document.getElementById("viewer-close-btn");
const searchInput = document.getElementById("search-input");
const searchClear = document.getElementById("search-clear");
const mobileSearchInput = document.getElementById("mobile-search-input");
const mobileSearchBtn = document.getElementById("mobile-search-btn");
const mobileMenuBtn = document.querySelector(".mobile-menu-btn");
const mobileMenuPanel = document.querySelector(".mobile-menu-panel");
const viewerRight = document.querySelector(".viewer-right");
const viewerLeft = document.querySelector(".viewer-left");
const dragHandle = document.querySelector(".viewer-drag-handle");
const uploadStepBack = document.getElementById("upload-step-back");
const viewerEditWork = document.getElementById("viewer-edit-work");
const viewerDeleteWork = document.getElementById("viewer-delete-work");
const viewerDisplayFields = document.getElementById("viewer-display-fields");
const viewerEditForm = document.getElementById("viewer-edit-form");
const viewerEditTitle = document.getElementById("viewer-edit-title");
const viewerEditTags = document.getElementById("viewer-edit-tags");
const viewerEditDate = document.getElementById("viewer-edit-date");
const viewerEditDescription = document.getElementById("viewer-edit-description");
const viewerSaveWork = document.getElementById("viewer-save-work");
const viewerCancelEdit = document.getElementById("viewer-cancel-edit");
const uploadDropzone = document.getElementById("upload-dropzone");
const uploadStepModal = document.getElementById("upload-step-modal");
const uploadStepTitle = document.getElementById("upload-step-title");
const uploadStepInput = document.getElementById("upload-step-input");
const uploadStepMonth = document.getElementById("upload-step-month");
const uploadStepTextarea = document.getElementById("upload-step-textarea");
const uploadStepOk = document.getElementById("upload-step-ok");
const siteTitle = document.getElementById("site-title");
const editAboutBtn = document.getElementById("edit-about");
const editInfoBtn = document.getElementById("edit-info");

// ===============================
// 状態
// ===============================
let adminMode = false;
try { localStorage.removeItem("adminToken"); } catch {}
let sessionTimer, sessionVersion=0;
let isPcComposing=false, isMobileComposing=false;
let works = [];
let displayedWorks = [];
let currentIndex = 0;
let currentPage = 0;
let currentView = "home";
let activeCategory = "all";
let resizeTimer = null;

const PAGE_SIZE = 30;

let isLoading = false;
let allLoaded = false;
let uploadStep = 0;

let uploadData = {
  files: [],
  title: "",
  tags: "",
  date: "",
  description: "",
};

function requireAdminToken() {
  if (!adminMode) {
    adminLogin();
    return false;
  }

  return true;
}

function normalizeSearchText(value) {
  if (value === null || value === undefined) {
    return "";
  }

  if (Array.isArray(value)) {
    return value.map(normalizeSearchText).join(" ");
  }

  if (typeof value === "object") {
    return Object.values(value).map(normalizeSearchText).join(" ");
  }

  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[＃#]/g, "")
    .replace(/[、,，。．・／/|｜]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getTagsArray(tags) {
  if (tags === null || tags === undefined) {
    return [];
  }

  if (Array.isArray(tags)) {
    return tags.flatMap(getTagsArray).filter(Boolean);
  }

  if (typeof tags === "object") {
    return Object.values(tags).flatMap(getTagsArray).filter(Boolean);
  }

  const text = String(tags).trim();

  if (!text) {
    return [];
  }

  if (text.startsWith("[") && text.endsWith("]")) {
    try {
      const parsed = JSON.parse(text);

      if (Array.isArray(parsed)) {
        return parsed.flatMap(getTagsArray).filter(Boolean);
      }
    } catch (error) {
      console.warn("タグのJSON変換を省略", error);
    }
  }

  return text
    .split(/[\s、,，]+/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function getDescriptionText(item) {
  return [
    item?.description,
    item?.desc,
    item?.summary,
    item?.overview,
    item?.caption,
    item?.meta?.description,
    item?.metadata?.description,
  ]
    .filter((value) => value !== null && value !== undefined)
    .map((value) => String(value))
    .join(" ");
}

function getSearchTarget(item) {
  const titles = [
    item?.title,
    item?.name,
    item?.meta?.title,
    item?.metadata?.title,
  ];

  const tags = [
    item?.tags,
    item?.tag,
    item?.meta?.tags,
    item?.metadata?.tags,
  ];

  const descriptions = [
    item?.description,
    item?.desc,
    item?.summary,
    item?.overview,
    item?.caption,
    item?.meta?.description,
    item?.metadata?.description,
  ];

  return normalizeSearchText([
    titles,
    tags,
    descriptions,
  ]);
}

function getCurrentKeyword() {
  return searchInput.value || mobileSearchInput.value || "";
}

// ===============================
// 管理者ログイン
// ===============================
const loginBox=document.getElementById("manager-login"),loginForm=document.getElementById("manager-form");
const loginMessage=document.getElementById("manager-message");
function adminLogin(){
  loginMessage.textContent="";
  loginBox.showModal();
  loginForm.elements.password.focus();
}
function endSession(discard=false){
  sessionVersion++;
  clearTimeout(sessionTimer);
  adminMode=false;
  document.body.classList.remove("admin-mode");
  Analytics.clear();
  if(currentView==="analytics"){
    history.replaceState(null,"","#home");
    showView("home",false);
  }
  if(discard){closeViewer();uploadStepModal.classList.remove("open")}
  Journal.reset(discard);
}
function startSession(expires){
  if(!Number.isFinite(expires)||expires*1000<=Date.now())return false;
  clearTimeout(sessionTimer);
  adminMode=true;
  document.body.classList.add("admin-mode");
  if(location.hash==="#journal/manage")Journal.show();
  sessionTimer=setTimeout(()=>{if(!document.hidden)restoreSession()},86400000);
  return true;
}
async function manage(path,options={}){
  const result=await fetch("/manage"+path,{...options,redirect:"error",credentials:"same-origin",cache:"no-store",
    headers:{...options.headers,"X-Imalog":"manage"}});
  if(result.status===401&&path!=="/login"&&path!=="/session")endSession();
  return result;
}
loginBox.addEventListener("close",()=>loginForm.reset());
document.getElementById("manager-cancel").onclick=()=>loginBox.close();
loginBox.oncancel=e=>{if(loginForm.querySelector("button").disabled)e.preventDefault()};
loginForm.onsubmit=async e=>{
  e.preventDefault();
  if(loginForm.querySelector("button").disabled)return;
  sessionVersion++;
  const body=JSON.stringify(Object.fromEntries(new FormData(loginForm)));
  loginForm.reset();
  loginMessage.textContent="確認中…";
  for(const b of loginForm.elements)b.disabled=true;
  try{
    const res=await manage("/login",{method:"POST",headers:{"Content-Type":"application/json"},body});
    if(res.ok&&startSession((await res.json()).expires)){loginBox.close();return}
    loginMessage.textContent=res.status===429?"試行回数が多いため、5分待ってから試して":res.status===401?"パスワードと最新の認証コードを確認して":"ログインの設定を確認して";
  }catch{loginMessage.textContent="接続できなかった。もう一度試して"}
  finally{for(const b of loginForm.elements)b.disabled=false}
};
async function adminLogout(){
  if(currentView==="editor"&&!confirm("保存していない編集内容を破棄してログアウトする？"))return;
  try{
    if(!(await manage("/logout",{method:"POST"})).ok)throw Error();
    endSession(true);
    toggleMobile(false);
  }catch{alert("ログアウトを確認できなかった。通信が戻ったらもう一度試して")}
}
document.querySelectorAll(".sign-out").forEach(b=>b.onclick=adminLogout);
async function restoreSession(){
  const version=sessionVersion;
  try{
    const r=await manage("/session");
    const data=r.ok?await r.json():null;
    if(version===sessionVersion&&(!data||!startSession(data.expires)))endSession();
  }catch{if(version===sessionVersion)endSession()}
}
window.addEventListener("pagehide",()=>Analytics.clear());
window.addEventListener("pageshow",e=>{if(e.persisted)restoreSession().then(()=>{
  if(adminMode&&currentView==="analytics")Analytics.show();
})});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)Analytics.clear();
  else if(adminMode)restoreSession().then(()=>{
    if(adminMode&&currentView==="analytics")Analytics.show();
  });
});

// ロゴは通常クリックでHOMEへ戻り、短時間に4回クリックすると管理者モードを切り替える
siteTitle.removeAttribute("title");

let logoClickCount = 0;
let logoClickResetTimer = null;

siteTitle.addEventListener("click", () => {
  if (location.hash !== "#home" && currentView!=="editor") {
    location.hash = "#home";
  }

  logoClickCount += 1;

  clearTimeout(logoClickResetTimer);

  if (logoClickCount >= 4) {
    logoClickCount = 0;

    if (adminMode) {
      adminLogout();
    } else {
      adminLogin();
    }

    return;
  }

  logoClickResetTimer = setTimeout(() => {
    logoClickCount = 0;
  }, 1400);
});

// ===============================
// スマホメニュー
// ===============================
function toggleMobile(open) {
  mobileMenuPanel.classList.toggle("open",open);
  mobileMenuPanel.inert=!open;
  mobileMenuBtn.setAttribute("aria-expanded",String(open));
  mobileMenuBtn.setAttribute("aria-label",open?"メニューを閉じる":"メニューを開く");
}
mobileMenuBtn.addEventListener("click",()=>toggleMobile(!mobileMenuPanel.classList.contains("open")));
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&!mobileMenuPanel.inert){toggleMobile(false);mobileMenuBtn.focus()}
});
matchMedia("(max-width:768px)").addEventListener("change",ev=>{if(!ev.matches)toggleMobile(false)});

// ===============================
// ページ切り替え
// ===============================
function isWorksView(view) {
  return view === "gallery" || view === "recent";
}

function showView(view,track=true) {
  if(view==="analytics"&&!adminMode){
    history.replaceState(null,"","#home");
    view="home";
    track=false;
  }
  if(currentView==="analytics")Analytics.clear();
  Analytics.navigate(track?view:"");
  if (view.startsWith("journal/")) view="journal";
  if (view==="editor" && !document.getElementById("view-editor").hasChildNodes()) view="journal";
  const requestedTarget = document.getElementById(`view-${view}`);
  const safeView = requestedTarget ? view : "gallery";

  currentView = safeView;

  document.querySelectorAll(".view").forEach((element) => {
    element.classList.add("hidden");
  });

  const target = document.getElementById(`view-${safeView}`);

  if (target) {
    target.classList.remove("hidden");
  }
  if (safeView==="journal") Journal.show();
  if (safeView==="analytics") Analytics.show();

  document
    .querySelectorAll(".nav-item[data-view]")
    .forEach((item) => {
      item.classList.toggle(
        "active",
        item.dataset.view === safeView,
      );
    });

  toggleMobile(false);

  if (isWorksView(safeView)) {
    filterWorks(getCurrentKeyword());
  } else {
    closeViewer();

    if (safeView === "home") {
      renderHome();
    }
  }

  requestAnimationFrame(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "auto",
    });
  });
}

document
  .querySelectorAll(".nav-item[data-view]")
  .forEach((item) => {
    item.addEventListener("click", () => {
      if (
        location.hash === `#${item.dataset.view}`
      ) {
        showView(item.dataset.view);
      }
    });
  });

window.addEventListener("hashchange", () => {
  const view =
    location.hash.replace("#", "") ||
    "home";

  showView(view);
});

// ===============================
// 最近の制作
// 今月＋先月の2か月分
// ===============================
function getMonthKey(value) {
  const text = String(value || "").trim();

  const match = text.match(
    /^(\d{4})[-\/.年](\d{1,2})/,
  );

  if (!match) {
    return "";
  }

  return `${match[1]}-${String(
    Number(match[2]),
  ).padStart(2, "0")}`;
}

function getRecentMonthKeys() {
  const now = new Date();

  const currentMonth = new Date(
    now.getFullYear(),
    now.getMonth(),
    1,
  );

  const previousMonth = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1,
  );

  return [currentMonth, previousMonth].map(
    (date) =>
      `${date.getFullYear()}-${String(
        date.getMonth() + 1,
      ).padStart(2, "0")}`,
  );
}

function getRecentWorks() {
  const monthKeys = new Set(
    getRecentMonthKeys(),
  );

  return works
    .filter((item) =>
      monthKeys.has(getMonthKey(item.date)),
    )
    .sort((itemA, itemB) =>
      getMonthKey(itemB.date).localeCompare(
        getMonthKey(itemA.date),
      ),
    );
}

function getRecentRangeLabel() {
  const keys = getRecentMonthKeys();
  const older = keys[1].split("-");
  const newer = keys[0].split("-");

  if (older[0] === newer[0]) {
    return `${newer[0]}年${Number(
      older[1],
    )}月〜${Number(newer[1])}月`;
  }

  return `${older[0]}年${Number(
    older[1],
  )}月〜${newer[0]}年${Number(
    newer[1],
  )}月`;
}

function updatePortfolioStats() {
  const recentWorks = getRecentWorks();
  const rangeLabel = getRecentRangeLabel();

  [
    galleryCount,
    mobileGalleryCount,
  ].forEach((element) => {
    if (element) {
      element.textContent = works.length;
    }
  });

  [
    recentCount,
    mobileRecentCount,
  ].forEach((element) => {
    if (element) {
      element.textContent =
        recentWorks.length;
    }
  });

  if (galleryTotalLabel) {
    galleryTotalLabel.textContent =
      `${works.length} works`;
  }

  if (recentTotalLabel) {
    recentTotalLabel.textContent =
      recentWorks.length;
  }

  if (recentRange) {
    recentRange.textContent = rangeLabel;
  }

  if (recentSummaryRange) {
    recentSummaryRange.textContent =
      rangeLabel;
  }

  if (homeDesignCount) {
    homeDesignCount.textContent = works.length;
  }

  if (homeRecentCount) {
    homeRecentCount.textContent =
      recentWorks.length;
  }

  if (homeRecentRange) {
    homeRecentRange.textContent =
      rangeLabel.replace("年", ".").replace("月〜", "–").replace("月", "");
  }
}


function createHomeWorkCard(
  item,
  index,
  homeWorks,
) {
  const card =
    document.createElement("article");

  card.className =
    "work-card home-work-card";

  const image =
    document.createElement("img");

  image.className = "work-image";
  image.src = item.image || "";
  image.alt = item.title || "";
  image.loading = "lazy";

  const body =
    document.createElement("div");

  body.className = "work-body";

  const tags =
    document.createElement("div");

  tags.className = "work-tag-list";

  getTagsArray(item.tags)
    .slice(0, 2)
    .forEach((tag) => {
      const tagElement =
        document.createElement("span");

      tagElement.className = "work-tag";
      tagElement.textContent = tag;
      tags.appendChild(tagElement);
    });

  const title =
    document.createElement("p");

  title.className = "work-title";
  title.textContent =
    item.title || "無題";

  const meta =
    document.createElement("div");

  meta.className = "work-meta";

  const date =
    document.createElement("span");

  date.className = "work-date";
  date.textContent = item.date || "";

  meta.appendChild(date);

  if (tags.children.length > 0) {
    body.appendChild(tags);
  }

  body.appendChild(title);
  body.appendChild(meta);
  card.appendChild(image);
  card.appendChild(body);

  card.addEventListener("click", () => {
    displayedWorks = [...homeWorks];
    openViewer(index);
  });

  return card;
}

function renderHome() {
  if (!homeRecentList) {
    return;
  }

  const recentWorks =
    getRecentWorks().slice(0, 6);

  homeRecentList.innerHTML = "";

  if (recentWorks.length === 0) {
    const empty =
      document.createElement("div");

    empty.className =
      "empty-state home-empty-state";

    empty.innerHTML =
      "<strong>最近2か月の制作物はまだありません</strong><span>作品に今月または先月のDATEを設定すると、ここに自動表示されます。</span>";

    homeRecentList.appendChild(empty);
  } else {
    recentWorks.forEach((item, index) => {
      homeRecentList.appendChild(
        createHomeWorkCard(
          item,
          index,
          recentWorks,
        ),
      );
    });
  }

}

function getSourceWorks() {
  if (currentView === "recent") {
    return getRecentWorks();
  }

  return works;
}

function getActiveWorksList() {
  if (currentView === "recent") {
    return recentWorksList;
  }

  return worksList;
}

function ensureWorksViewForSearch() {
  if (currentView==="journal") return;
  if (isWorksView(currentView)) {
    return;
  }

  currentView = "gallery";
  location.hash = "#gallery";
  showView("gallery");
}

// ===============================
// 作品一覧取得
// ===============================
async function loadWorks() {
  try {
    const res = await fetch(`${API_BASE}/works`, {
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`作品一覧の取得失敗: ${res.status}`);
    }

    const data = await res.json();

    if (!Array.isArray(data)) {
      throw new Error("作品一覧が配列ではありません");
    }

    works = [...data].reverse();

    updatePortfolioStats();

    console.info("[portfolio] 作品数", works.length);

    if (works.length > 0) {
      console.info("[portfolio] 作品データ例", works[0]);
    }

    renderHome();

    if (isWorksView(currentView)) {
      filterWorks(getCurrentKeyword());
    }
  } catch (error) {
    console.error(error);

    works = [];
    displayedWorks = [];

    resetGallery();
  }
}

// ===============================
// ギャラリー
// ===============================
function getColumnCount() {
  const width = window.innerWidth;

  if (width <= 768) {
    return 2;
  }

  if (width <= 1100) {
    return 3;
  }

  if (width <= 1500) {
    return 4;
  }

  return 5;
}

function resetGallery() {
  if (worksList) {
    worksList.innerHTML = "";
  }

  if (recentWorksList) {
    recentWorksList.innerHTML = "";
  }

  currentPage = 0;
  isLoading = false;
  allLoaded = false;

  renderPage();
}

function createColumns(
  columnCount,
  targetList,
) {
  return Array.from(
    {
      length: columnCount,
    },
    () => {
      const column =
        document.createElement("div");

      column.className = "works-column";

      targetList.appendChild(column);

      return column;
    },
  );
}

function createEmptyState(targetList) {
  const empty =
    document.createElement("div");

  empty.className = "empty-state";

  empty.innerHTML =
    currentView === "recent"
      ? "<strong>最近2か月の制作物はまだありません</strong><span>作品のDATEが今月または先月になると、自動でここにも表示されます。</span>"
      : "<strong>該当する制作物がありません</strong><span>検索語やカテゴリを変えてみてください。</span>";

  targetList.appendChild(empty);
}

function renderPage() {
  if (
    isLoading ||
    allLoaded ||
    !isWorksView(currentView)
  ) {
    return;
  }

  const targetList =
    getActiveWorksList();

  if (!targetList) {
    return;
  }

  isLoading = true;

  if (
    displayedWorks.length === 0 &&
    currentPage === 0
  ) {
    createEmptyState(targetList);

    allLoaded = true;
    isLoading = false;

    return;
  }

  const columnCount = getColumnCount();

  let columns =
    Array.from(targetList.children).filter(
      (element) =>
        element.classList.contains(
          "works-column",
        ),
    );

  if (columns.length === 0) {
    columns = createColumns(
      columnCount,
      targetList,
    );
  }

  const start = currentPage * PAGE_SIZE;

  const end = Math.min(
    start + PAGE_SIZE,
    displayedWorks.length,
  );

  for (
    let index = start;
    index < end;
    index++
  ) {
    const item = displayedWorks[index];

    const card =
      document.createElement("article");

    card.className = "work-card";

    const image =
      document.createElement("img");

    image.className = "work-image";
    image.src = item.image || "";
    image.alt = item.title || "";
    image.loading = "lazy";

    const body =
      document.createElement("div");

    body.className = "work-body";

    const tags =
      document.createElement("div");

    tags.className = "work-tag-list";

    getTagsArray(item.tags)
      .slice(0, 2)
      .forEach((tag) => {
        const tagElement =
          document.createElement("span");

        tagElement.className =
          "work-tag";

        tagElement.textContent = tag;

        tags.appendChild(tagElement);
      });

    const title =
      document.createElement("p");

    title.className = "work-title";
    title.textContent =
      item.title || "無題";

    const meta =
      document.createElement("div");

    meta.className = "work-meta";

    const date =
      document.createElement("span");

    date.className = "work-date";
    date.textContent = item.date || "";

    meta.appendChild(date);

    if (tags.children.length > 0) {
      body.appendChild(tags);
    }

    body.appendChild(title);
    body.appendChild(meta);

    card.appendChild(image);
    card.appendChild(body);

    card.addEventListener("click", () => {
      openViewer(index);
    });

    columns[
      index % columnCount
    ].appendChild(card);
  }

  if (end >= displayedWorks.length) {
    allLoaded = true;
  }

  currentPage++;
  isLoading = false;
}

window.addEventListener("scroll", () => {
  const nearBottom =
    window.innerHeight + window.scrollY >=
    document.body.offsetHeight - 300;

  if (nearBottom) {
    renderPage();
  }
});

window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);

  resizeTimer = setTimeout(() => {
    if (isWorksView(currentView)) {
      filterWorks(getCurrentKeyword());
    }
  }, 180);
});

// ===============================
// 検索
//
// タイトル＋タグ＋概要
// 部分一致
// 全作品対象
// 複数語はOR検索
// 漢字変換中は検索しない
// ===============================
function filterWorks(keyword) {
  const normalizedKeyword =
    normalizeSearchText(keyword);

  const words = normalizedKeyword
    .split(" ")
    .map((word) => word.trim())
    .filter(Boolean);

  // カテゴリごとに検索対象となる文字列を設定
  const categoryKeywords = {
    高齢者: ["高齢者", "GH", "YH"],
  };

  const categories =
    activeCategory === "all"
      ? []
      : categoryKeywords[activeCategory] ||
        [activeCategory];

  const normalizedCategories =
    categories.map((category) =>
      normalizeSearchText(category),
    );

  const sourceWorks = getSourceWorks();

  displayedWorks = sourceWorks.filter(
    (item) => {
      const searchTarget =
        getSearchTarget(item);

      const matchesKeyword =
        words.length === 0 ||
        words.some((word) =>
          searchTarget.includes(word),
        );

      const matchesCategory =
        normalizedCategories.length === 0 ||
        normalizedCategories.some(
          (category) =>
            searchTarget.includes(category),
        );

      return (
        matchesKeyword &&
        matchesCategory
      );
    },
  );

  console.info("[portfolio] 検索", {
    view: currentView,
    keyword,
    normalizedKeyword,
    category: activeCategory,
    total: sourceWorks.length,
    matched: displayedWorks.length,
  });

  viewer.classList.remove("open");

  resetGallery();
}

filterChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    activeCategory =
      chip.dataset.filter || "all";

    filterChips.forEach((item) => {
      item.classList.toggle(
        "active",
        item.dataset.filter ===
          activeCategory,
      );
    });

    filterWorks(getCurrentKeyword());
  });
});

function runPcSearch() {
  ensureWorksViewForSearch();

  const keyword = searchInput.value;

  mobileSearchInput.value = keyword;

  searchClear.style.display =
    keyword.trim() ? "block" : "none";

  Journal.search(keyword);
}

searchInput.addEventListener("compositionstart", () => {
  isPcComposing = true;
});

searchInput.addEventListener("compositionend", () => {
  isPcComposing = false;

  runPcSearch();
});

searchInput.addEventListener("input", (event) => {
  if (isPcComposing || event.isComposing) {
    return;
  }

  runPcSearch();
});

searchClear.addEventListener("click", () => {
  searchInput.value = "";
  mobileSearchInput.value = "";

  searchClear.style.display = "none";

  Journal.search("");

  searchInput.focus();
});

mobileSearchInput.addEventListener("compositionstart", () => {
  isMobileComposing = true;
});

mobileSearchInput.addEventListener("compositionend", () => {
  isMobileComposing = false;
});

mobileSearchBtn.addEventListener("click", () => {
  ensureWorksViewForSearch();

  const keyword = mobileSearchInput.value;

  searchInput.value = keyword;

  searchClear.style.display =
    keyword.trim() ? "block" : "none";

  mobileSearchInput.blur();
  toggleMobile(false);
  window.scrollTo(0,0);
  Journal.search(keyword);
});

mobileSearchInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") {
    return;
  }

  if (
    event.isComposing ||
    isMobileComposing ||
    event.keyCode === 229
  ) {
    return;
  }

  event.preventDefault();

  mobileSearchBtn.click();
});

// ===============================
// 画像一覧・最近の制作へ移動したら
// 検索とカテゴリを初期化
// ===============================
document
  .querySelectorAll(
    ".nav-item[data-view='gallery'], .nav-item[data-view='recent']",
  )
  .forEach((button) => {
    button.addEventListener("click", () => {
      searchInput.value = "";
      mobileSearchInput.value = "";

      searchClear.style.display = "none";
      activeCategory = "all";

      filterChips.forEach((chip) => {
        chip.classList.toggle(
          "active",
          chip.dataset.filter === "all",
        );
      });
    });
  });

// ===============================
// Viewer
// ===============================
function getViewerSheetLimits() {
  const viewportHeight =
    window.visualViewport?.height ||
    window.innerHeight;

  const minHeight = Math.max(
    185,
    viewportHeight * 0.30,
  );

  const maxHeight = Math.max(
    minHeight,
    Math.min(
      viewportHeight * 0.46,
      minHeight + 120,
    ),
  );

  return {
    minHeight,
    maxHeight,
  };
}

function setViewerSheetHeight(
  height,
  animate = true,
) {
  if (!viewerRight ||
      window.innerWidth > 768) {
    return;
  }

  const {
    minHeight,
    maxHeight,
  } = getViewerSheetLimits();

  const nextHeight = Math.min(
    maxHeight,
    Math.max(minHeight, height),
  );

  viewerRight.classList.toggle(
    "is-dragging",
    !animate,
  );

  viewerRight.style.setProperty(
    "--viewer-sheet-height",
    `${nextHeight}px`,
  );

  viewerRight.classList.toggle(
    "active",
    nextHeight >
      minHeight + (maxHeight - minHeight) * 0.35,
  );
}

function collapseViewerSheet() {
  const { minHeight } =
    getViewerSheetLimits();

  setViewerSheetHeight(minHeight);
}

function expandViewerSheet() {
  const { maxHeight } =
    getViewerSheetLimits();

  setViewerSheetHeight(maxHeight);
}

function openViewer(index) {
  const item = displayedWorks[index];

  if (!item) {
    return;
  }

  currentIndex = index;

  viewerImage.src = item.image || "";
  viewerImage.alt = item.title || "";

  viewerTitle.textContent = item.title || "";
  viewerDate.textContent = item.date || "";

  viewerDescription.textContent =
    getDescriptionText(item);

  viewerTags.innerHTML = "";

  getTagsArray(item.tags).forEach((tag) => {
    const tagElement =
      document.createElement("span");

    tagElement.className = "tag";
    tagElement.textContent = tag;

    viewerTags.appendChild(tagElement);
  });

  closeViewerEditForm();

  viewer.classList.add("open");
  Analytics.record("work");

  if (window.innerWidth <= 768) {
    viewerLeft.style.display = "flex";
    collapseViewerSheet();
  }
}

function closeViewer() {
  viewer.classList.remove("open");

  closeViewerEditForm();
}

viewerCloseBtn.addEventListener(
  "click",
  closeViewer,
);

viewer.addEventListener("click", (event) => {
  const clickedInside =
    event.target === viewerImage ||
    event.target.closest(".viewer-right") ||
    event.target.closest(".viewer-arrow") ||
    event.target === viewerCloseBtn;

  if (!clickedInside) {
    closeViewer();
  }
});

btnPrev.addEventListener("click", (event) => {
  event.stopPropagation();

  if (displayedWorks.length === 0) {
    return;
  }

  currentIndex =
    (currentIndex - 1 + displayedWorks.length) %
    displayedWorks.length;

  openViewer(currentIndex);
});

btnNext.addEventListener("click", (event) => {
  event.stopPropagation();

  if (displayedWorks.length === 0) {
    return;
  }

  currentIndex =
    (currentIndex + 1) %
    displayedWorks.length;

  openViewer(currentIndex);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeViewer();
    return;
  }

  if (!viewer.classList.contains("open")) {
    return;
  }

  if (displayedWorks.length === 0) {
    return;
  }

  if (event.key === "ArrowLeft") {
    currentIndex =
      (currentIndex - 1 + displayedWorks.length) %
      displayedWorks.length;

    openViewer(currentIndex);
  }

  if (event.key === "ArrowRight") {
    currentIndex =
      (currentIndex + 1) %
      displayedWorks.length;

    openViewer(currentIndex);
  }
});

// ===============================
// Viewer編集
// ===============================
function openViewerEditForm() {
  const item = displayedWorks[currentIndex];

  if (!adminMode || !item) {
    return;
  }

  viewerEditTitle.value = item.title || "";

  viewerEditTags.value =
    getTagsArray(item.tags).join(" ");

  viewerEditDate.value = item.date || "";

  viewerEditDescription.value =
    getDescriptionText(item);

  viewerDisplayFields?.classList.add("hidden");
  viewerEditForm.classList.remove("hidden");

  if (window.innerWidth <= 768) {
    expandViewerSheet();
  }

  requestAnimationFrame(() => {
    viewerEditTitle.focus();
  });
}

function closeViewerEditForm() {
  viewerEditForm.classList.add("hidden");
  viewerDisplayFields?.classList.remove("hidden");
}

viewerEditWork.addEventListener(
  "click",
  (event) => {
    event.stopPropagation();

    openViewerEditForm();
  },
);

viewerCancelEdit.addEventListener(
  "click",
  (event) => {
    event.stopPropagation();

    closeViewerEditForm();
  },
);

viewerSaveWork.addEventListener(
  "click",
  async (event) => {
    event.stopPropagation();

    const item = displayedWorks[currentIndex];

    if (!requireAdminToken() || !item) {
      return;
    }

    const tags = viewerEditTags.value
      .split(/[\s、,，]+/)
      .map((tag) => tag.trim())
      .filter(Boolean);

    try {
      const res = await manage(
        `/works/${encodeURIComponent(item.id)}`,
        {
          method: "PUT",

          headers: {
            "Content-Type":
              "application/json",
          },

          body: JSON.stringify({
            title:
              viewerEditTitle.value.trim(),

            tags,

            date:
              viewerEditDate.value,

            description:
              viewerEditDescription.value.trim(),
          }),
        },
      );

      if (!res.ok) {
        alert("保存に失敗しました");
        return;
      }

      closeViewer();

      await loadWorks();
    } catch (error) {
      console.error(error);

      alert("保存に失敗しました");
    }
  },
);

// ===============================
// 削除
// ===============================
viewerDeleteWork.addEventListener(
  "click",
  async (event) => {
    event.stopPropagation();

    const item = displayedWorks[currentIndex];

    if (!adminMode || !item) {
      return;
    }

    await deleteWork(item.id);
  },
);

async function deleteWork(id) {
  if (!requireAdminToken()) {
    return;
  }

  const confirmed =
    confirm("本当に削除しますか？");

  if (!confirmed) {
    return;
  }

  try {
    const res = await manage(
      `/works/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
      },
    );

    if (!res.ok) {
      alert("削除に失敗しました");
      return;
    }

    closeViewer();

    await loadWorks();
  } catch (error) {
    console.error(error);

    alert("削除に失敗しました");
  }
}

// ===============================
// スマホViewer操作
// ===============================
function enableDragSheet() {
  if (!viewerRight ||
      !dragHandle ||
      viewerRight.dataset.dragReady === "true") {
    return;
  }

  viewerRight.dataset.dragReady = "true";

  let dragging = false;
  let activePointerId = null;
  let startY = 0;
  let lastY = 0;
  let startHeight = 0;

  const beginDrag = (event) => {
    if (window.innerWidth > 768) {
      return;
    }

    if (event.pointerType === "mouse" &&
        event.button !== 0) {
      return;
    }

    dragging = true;
    activePointerId = event.pointerId;
    startY = event.clientY;
    lastY = event.clientY;
    startHeight =
      viewerRight.getBoundingClientRect().height;

    viewerRight.classList.add(
      "is-dragging",
    );

    document.documentElement.classList.add(
      "viewer-sheet-dragging",
    );

    event.preventDefault();
  };

  const moveDrag = (event) => {
    if (!dragging ||
        event.pointerId !== activePointerId) {
      return;
    }

    lastY = event.clientY;

    const movedUp =
      startY - event.clientY;

    setViewerSheetHeight(
      startHeight + movedUp,
      false,
    );

    event.preventDefault();
  };

  const endDrag = (event) => {
    if (!dragging ||
        event.pointerId !== activePointerId) {
      return;
    }

    dragging = false;
    activePointerId = null;

    viewerRight.classList.remove(
      "is-dragging",
    );

    document.documentElement.classList.remove(
      "viewer-sheet-dragging",
    );

    const movedDistance =
      Math.abs(lastY - startY);

    // ハンドルを軽く押しただけなら最小・最大を切り替える
    if (movedDistance < 8) {
      const currentHeight =
        viewerRight.getBoundingClientRect().height;

      const {
        minHeight,
        maxHeight,
      } = getViewerSheetLimits();

      const middle =
        minHeight +
        (maxHeight - minHeight) / 2;

      setViewerSheetHeight(
        currentHeight < middle
          ? maxHeight
          : minHeight,
      );

      return;
    }

    // 指を離した位置をそのまま維持する
    setViewerSheetHeight(
      viewerRight.getBoundingClientRect().height,
    );
  };

  dragHandle.addEventListener(
    "pointerdown",
    beginDrag,
    { passive: false },
  );

  // 指が細いハンドルの外へ出ても追跡を続ける
  window.addEventListener(
    "pointermove",
    moveDrag,
    { passive: false },
  );

  window.addEventListener(
    "pointerup",
    endDrag,
  );

  window.addEventListener(
    "pointercancel",
    endDrag,
  );

  window.addEventListener("resize", () => {
    if (!viewer.classList.contains("open") ||
        window.innerWidth > 768) {
      viewerRight.style.removeProperty(
        "--viewer-sheet-height",
      );
      viewerRight.classList.remove(
        "active",
        "is-dragging",
      );

      document.documentElement.classList.remove(
        "viewer-sheet-dragging",
      );

      return;
    }

    const currentHeight =
      viewerRight.getBoundingClientRect().height;

    setViewerSheetHeight(currentHeight);
  });
}

function enableSwipeNavigation() {
  if (!viewerLeft) {
    return;
  }

  let startX = 0;

  viewerLeft.addEventListener(
    "touchstart",
    (event) => {
      startX =
        event.touches[0].clientX;
    },
  );

  viewerLeft.addEventListener(
    "touchend",
    (event) => {
      if (displayedWorks.length === 0) {
        return;
      }

      const endX =
        event.changedTouches[0].clientX;

      const diff =
        endX - startX;

      if (diff < -50) {
        currentIndex =
          (currentIndex + 1) %
          displayedWorks.length;

        openViewer(currentIndex);
      }

      if (diff > 50) {
        currentIndex =
          (currentIndex - 1 +
            displayedWorks.length) %
          displayedWorks.length;

        openViewer(currentIndex);
      }
    },
  );
}

// ===============================
// ABOUT
// ===============================
async function loadAbout() {
  try {
    const res = await fetch(
      `${API_BASE}/about`,
      {
        cache: "no-store",
      },
    );

    if (!res.ok) {
      throw new Error(
        `ABOUT取得失敗: ${res.status}`,
      );
    }

    const html = await res.text();

    const element =
      document.getElementById(
        "about-content",
      );

    if (element) {
      element.innerHTML = html;
      element.dataset.ready="1";
    }
  } catch (error) {
    console.error(error);
  }
}

// ===============================
// 制作について
// ===============================
async function loadInfo() {
  try {
    const res = await fetch(
      `${API_BASE}/works-info`,
      {
        cache: "no-store",
      },
    );

    if (!res.ok) {
      throw new Error(
        `制作情報取得失敗: ${res.status}`,
      );
    }

    const html = await res.text();

    const element =
      document.getElementById(
        "info-content",
      );

    if (element) {
      element.innerHTML = html;
      element.dataset.ready="1";
    }
  } catch (error) {
    console.error(error);
  }
}

// ===============================
// ABOUT・制作について編集
// ===============================
editAboutBtn.addEventListener("click",()=>Journal.editPage("about"));
editInfoBtn.addEventListener("click",()=>Journal.editPage("info"));
function saveCurrentUploadStepValue() {
  if (uploadStep === 0) {
    uploadData.title =
      uploadStepInput.value.trim();
  }

  if (uploadStep === 1) {
    uploadData.tags =
      uploadStepInput.value.trim();
  }

  if (uploadStep === 2) {
    uploadData.date =
      uploadStepMonth.value;
  }

  if (uploadStep === 3) {
    uploadData.description =
      uploadStepTextarea.value.trim();
  }
}

function openUploadStepModal() {
  if (!requireAdminToken()) {
    return;
  }

  uploadStepModal.classList.add("open");

  uploadStepInput.style.display = "none";
  uploadStepMonth.style.display = "none";
  uploadStepTextarea.style.display = "none";
  uploadStepOk.style.display = "block";

  uploadStepBack.style.display =
    uploadStep === 0 ||
    uploadStep === 4
      ? "none"
      : "block";

  if (uploadStep === 0) {
    uploadStepTitle.textContent =
      "タイトルを入力してください";

    uploadStepInput.style.display =
      "block";

    uploadStepInput.value =
      uploadData.title;
  }

  if (uploadStep === 1) {
    uploadStepTitle.textContent =
      "タグを入力してください（スペース区切り）";

    uploadStepInput.style.display =
      "block";

    uploadStepInput.value =
      uploadData.tags;
  }

  if (uploadStep === 2) {
    uploadStepTitle.textContent =
      "年月を選択してください";

    uploadStepMonth.style.display =
      "block";

    uploadStepMonth.value =
      uploadData.date;
  }

  if (uploadStep === 3) {
    uploadStepTitle.textContent =
      "概要を入力してください";

    uploadStepTextarea.style.display =
      "block";

    uploadStepTextarea.value =
      uploadData.description;
  }

  if (uploadStep === 4) {
    uploadStepTitle.textContent =
      "アップロード中...";

    uploadStepOk.style.display =
      "none";

    uploadAllFiles();
  }
}

uploadStepBack.addEventListener(
  "click",
  () => {
    if (uploadStep <= 0) {
      return;
    }

    saveCurrentUploadStepValue();

    uploadStep--;

    openUploadStepModal();
  },
);

uploadStepOk.addEventListener(
  "click",
  () => {
    saveCurrentUploadStepValue();

    if (uploadStep < 3) {
      uploadStep++;

      openUploadStepModal();

      return;
    }

    if (uploadStep === 3) {
      uploadStep++;

      openUploadStepModal();
    }
  },
);

uploadDropzone.addEventListener(
  "dragover",
  (event) => {
    event.preventDefault();

    uploadDropzone.classList.add("dragover");
  },
);

uploadDropzone.addEventListener(
  "dragleave",
  () => {
    uploadDropzone.classList.remove("dragover");
  },
);

uploadDropzone.addEventListener(
  "drop",
  (event) => {
    event.preventDefault();

    uploadDropzone.classList.remove("dragover");

    if (!requireAdminToken()) {
      return;
    }

    const files =
      Array.from(event.dataTransfer.files);

    if (files.length === 0) {
      return;
    }

    uploadData.files = files;
    uploadStep = 0;

    openUploadStepModal();
  },
);

async function uploadAllFiles() {
  if (!requireAdminToken()) {
    return;
  }

  for (const file of uploadData.files) {
    if (
      file.size >
      10 * 1024 * 1024
    ) {
      alert(
        `10MBを超える画像はアップロードできません: ${file.name}`,
      );

      return;
    }

    const formData = new FormData();

    formData.append("file", file);

    formData.append(
      "meta",
      JSON.stringify({
        title: uploadData.title,
        tags: uploadData.tags,
        date: uploadData.date,
        description:
          uploadData.description,
      }),
    );

    try {
      const res = await manage(
        "/upload",
        {
          method: "POST",
          body: formData,
        },
      );

      if (!res.ok) {
        alert(
          `アップロード失敗: ${res.status}`,
        );

        return;
      }
    } catch (error) {
      console.error(error);

      alert("通信エラー");

      return;
    }
  }

  uploadStepModal.classList.remove("open");

  uploadData = {
    files: [],
    title: "",
    tags: "",
    date: "",
    description: "",
  };

  uploadStep = 0;

  await loadWorks();
}

// ===============================
// 初期処理
// ===============================
window.addEventListener("load", () => {
  const overlay =
    document.getElementById(
      "loading-overlay",
    );

  setTimeout(() => {
    if (overlay) {
      overlay.classList.add("hidden");
    }
  }, 500);

  const view =
    location.hash.replace("#", "") ||
    "gallery";

  const session=restoreSession();
  if(view==="analytics"){
    session.then(()=>{if(location.hash==="#analytics")showView("analytics")});
  }else showView(view);

  if (window.innerWidth <= 768) {
    enableDragSheet();
    enableSwipeNavigation();
  }

  loadWorks();
  loadAbout();
  loadInfo();
});

// Public views are counted on navigation, never on filtering or layout changes.
const Analytics=(()=>{
  const root=document.getElementById("view-analytics");
  const pages={home:"HOME",gallery:"デザイン一覧",recent:"最近の制作",journal:"福トピ一覧",article:"福トピの記事",about:"ABOUT",info:"制作について"};
  const number=n=>n.toLocaleString("ja-JP");
  const dateLabel=d=>Number(d.slice(5,7))+"/"+Number(d.slice(-2));
  let lastRoute="",articleCounted=false,version=0,period=7;
  function record(path){
    if(adminMode)return;
    fetch("/journal-api/view/"+path,{method:"POST",headers:{"X-Imalog":"view"},
      credentials:"same-origin",keepalive:true,redirect:"error"}).catch(()=>{});
  }
  function navigate(route){
    if(lastRoute===route)return;
    lastRoute=route;
    articleCounted=false;
    if(Object.hasOwn(pages,route)&&route!=="article")record(route);
  }
  function article(id){
    if(lastRoute!=="journal/"+id||articleCounted)return;
    articleCounted=true;
    record("article/"+encodeURIComponent(id));
  }
  function clear(){
    version++;
    root.replaceChildren();
  }
  function node(parent,tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    parent.append(el);
    return el;
  }
  function ranking(parent,title,items){
    const box=node(parent,"section","stats-panel");
    node(box,"h2","",title);
    const list=items.filter(i=>i.count).sort((a,b)=>b.count-a.count).slice(0,5);
    if(!list.length)node(box,"p","stats-note","この期間の閲覧はまだありません");
    for(const item of list){
      const row=node(box,"div","stats-row");
      node(row,"span","",item.label);
      node(row,"strong","",number(item.count)+"回");
      node(row,"i","").style.width=(item.count/list[0].count*100)+"%";
    }
  }
  function draw(body,{today,rows}){
    const daily=new Map(),totals=new Map(),posts=new Map();
    for(let i=period-1;i>=0;i--){
      const d=new Date(Date.parse(today)-86400000*i).toISOString().slice(0,10);
      daily.set(d,0);
    }
    for(const {day,page,views,id,title} of rows){
      if(!daily.has(day))continue;
      totals.set(page,(totals.get(page)||0)+views);
      if(page!=="work")daily.set(day,daily.get(day)+views);
      if(page==="article"&&id){
        const item=posts.get(id)||{label:title,count:0};
        item.count+=views;
        posts.set(id,item);
      }
    }
    const total=[...daily.values()].reduce((a,b)=>a+b,0);
    body.replaceChildren();
    const metrics=node(body,"div","stats-metrics");
    for(const [label,count] of [["今日の閲覧",daily.get(today)],["直近"+period+"日間の閲覧",total],
      ["記事が読まれた回数",totals.get("article")||0],["作品を拡大した回数",totals.get("work")||0]]){
      const card=node(metrics,"div","stats-panel");
      node(card,"span","",label);
      const value=node(card,"strong","",number(count));
      node(value,"small","","回");
    }
    const chart=node(body,"section","stats-panel");
    const head=node(chart,"div","stats-head");
    node(head,"h2","","日ごとの閲覧数");
    const detail=node(head,"span","stats-detail");
    const bars=node(chart,"div","stats-bars");
    const max=Math.max(1,...daily.values());
    let i=0;
    for(const [day,count] of daily){
      const label=dateLabel(day),value=label+"　"+number(count)+"回";
      const bar=node(bars,"button","");
      bar.type="button";
      bar.setAttribute("aria-label",value);
      const fill=node(bar,"i","");
      fill.style.height=(count?Math.max(3,100*count/max):0)+"%";
      if(period===7||i%7===0&&i<period-3||day===today)node(bar,"span","",label);
      bar.onclick=bar.onfocus=bar.onmouseenter=()=>{
        bars.querySelector(".picked")?.classList.remove("picked");
        bar.classList.add("picked");
        detail.textContent=value;
      };
      if(day===today)bar.onclick();
      i++;
    }
    const ranks=node(body,"div","stats-ranks");
    ranking(ranks,"よく見られたページ",Object.entries(pages).map(([page,label])=>({label,count:totals.get(page)})));
    ranking(ranks,"よく読まれた福トピ",[...posts.values()]);
    node(body,"p","stats-note","日本時間で集計。管理者の閲覧と作品の拡大は、ページの閲覧数に含めていません。");
  }
  async function show(){
    if(!adminMode||currentView!=="analytics")return;
    clear();
    const ticket=version;
    const active=()=>ticket===version&&adminMode&&currentView==="analytics";
    const header=node(root,"div","stats-head");
    node(header,"h1","","アナリティクス");
    const controls=node(header,"div","stats-controls");
    const body=node(root,"div","stats-body");
    node(body,"p","stats-note","集計中…");
    try{
      const response=await manage("/analytics");
      if(!response.ok)throw Error();
      const data=await response.json();
      if(!active())return;
      function select(days){
        period=days;
        for(const btn of controls.querySelectorAll("[data-days]"))btn.setAttribute("aria-pressed",String(+btn.dataset.days===days));
        draw(body,data);
      }
      for(const days of [7,30]){
        const btn=node(controls,"button","",days+"日間");
        btn.dataset.days=days;
        btn.onclick=()=>select(days);
      }
      node(controls,"button","stats-refresh","更新").onclick=show;
      select(period);
    }catch{
      if(!active())return;
      controls.replaceChildren();
      body.textContent="集計を読み込めなかった";
      node(controls,"button","","再読み込み").onclick=show;
    }
  }
  return {navigate,article,record,clear,show};
})();
