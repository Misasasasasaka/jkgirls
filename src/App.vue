<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  QCard,
  QCardSection,
  QChip,
  QDialog,
  QInput,
  QItem,
  QItemSection,
  QList,
  QMenu,
  useQuasar,
} from "quasar";
import archive from "./data/pictures.json";

const $q = useQuasar();

const translations = {
  "en-US": {
    search: "search",
    keys: "Search key",
    account: "Account",
    mainColor: "Main Color",
    add: "add",
    colorize: "colorize",
    contact: "contact",
    noResult: "No result",
    max3Color: "The added colors cannot exceed three.",
    source: "Source",
    tags: "Tags",
    imageFrom: "image from",
    copied: "copied",
    download: "download",
    info: "info",
    ok: "OK",
    pointCount: "clicks",
    english: "English",
    chinese: "中文",
    signIn: "sign in",
    register: "register",
    logout: "logout",
    username: "username",
    password: "password",
    upload: "upload",
    uploadImage: "Upload image",
    selectImage: "select image",
    sourceOptional: "source URL",
    tagsOptional: "tags, separated by commas",
    submit: "submit",
    cancel: "cancel",
    like: "like",
    likes: "likes",
    uploaded: "uploaded",
    authRequired: "Please sign in first.",
    uploadRequired: "Please choose an image.",
    myUploads: "my uploads",
    noUploads: "No uploads yet",
    delete: "delete",
    deleteImage: "Delete image",
    deleted: "deleted",
    deleteConfirm: "Delete this image?",
  },
  "zh-CN": {
    search: "搜索",
    keys: "关键字",
    account: "账号",
    mainColor: "主色调",
    add: "添加",
    colorize: "colorize",
    contact: "联系",
    noResult: "无结果",
    max3Color: "最多添加三种颜色",
    source: "来源",
    tags: "标签",
    imageFrom: "图片来自",
    copied: "已复制",
    download: "下载",
    info: "信息",
    ok: "OK",
    pointCount: "次点击",
    english: "English",
    chinese: "中文",
    signIn: "登录",
    register: "注册",
    logout: "退出",
    username: "用户名",
    password: "密码",
    upload: "上传",
    uploadImage: "上传图片",
    selectImage: "选择图片",
    sourceOptional: "来源 URL",
    tagsOptional: "标签，用逗号分隔",
    submit: "提交",
    cancel: "取消",
    like: "点赞",
    likes: "赞",
    uploaded: "已上传",
    authRequired: "请先登录",
    uploadRequired: "请选择一张图片",
    myUploads: "我的上传",
    noUploads: "还没有上传图片",
    delete: "删除",
    deleteImage: "删除图片",
    deleted: "已删除",
    deleteConfirm: "确定删除这张图片吗？",
  },
};

const COLOR_DISTANCE_THRESHOLD = 26;
const COLOR_FALLBACK_LIMIT = 12;

const AUTH_STORAGE_KEY = "jkgirlsAuthToken";
const fallbackPictures = archive.pictures.map(decoratePicture);
const pictures = ref(fallbackPictures);
const lang = ref(localStorage.getItem("langKey") || "en-US");
const drawerOpen = ref(window.innerWidth >= 600);
const langMenuOpen = ref(false);
const authOpen = ref(false);
const authMode = ref("login");
const authUsername = ref("");
const authPassword = ref("");
const authError = ref("");
const authSubmitting = ref(false);
const authToken = ref(localStorage.getItem(AUTH_STORAGE_KEY) || "");
const currentUser = ref(null);
const uploadOpen = ref(false);
const uploadFile = ref(null);
const uploadPreviewUrl = ref("");
const uploadSource = ref("");
const uploadTags = ref("");
const uploadError = ref("");
const uploadSubmitting = ref(false);
const myUploadsOpen = ref(false);
const myUploads = ref([]);
const myUploadsLoading = ref(false);
const myUploadsError = ref("");
const searchText = ref("");
const accountText = ref("");
const selectedAccount = ref("");
const defaultColor = "#eea9a9";
const defaultPickerHsv = hexToHsv(defaultColor);
const colorInput = ref(defaultColor);
const colorHue = ref(defaultPickerHsv.h);
const colorSaturation = ref(defaultPickerHsv.s);
const colorValue = ref(defaultPickerHsv.v);
const colorWheelEl = ref(null);
const colorValueSliderEl = ref(null);
const isPickingColor = ref(false);
const isPickingValue = ref(false);
const selectedColors = ref([]);
const detailPicture = ref(null);
const infoOpen = ref(false);
const pageWidth = ref(window.innerWidth);
const mainWidth = ref(0);
const mainEl = ref(null);
const drawerWasDesktop = ref(window.innerWidth >= 600);

const storedColumnWidthRaw = localStorage.getItem("cardWidth");
const storedColumnWidth =
  storedColumnWidthRaw === null ? Number.NaN : Number(storedColumnWidthRaw);
const targetCardWidth = ref(
  Number.isFinite(storedColumnWidth) && storedColumnWidth > 0
    ? storedColumnWidth
    : 300,
);

const t = computed(() => translations[lang.value]);
const isMobile = computed(() => pageWidth.value < 600);
const drawerVisible = computed(() => drawerOpen.value);
const hasFilters = computed(
  () => searchText.value.trim() || selectedAccount.value || selectedColors.value.length,
);

const contentWidth = computed(() => {
  if (mainWidth.value > 0) return mainWidth.value;
  if (isMobile.value) return pageWidth.value;
  return pageWidth.value - (drawerOpen.value ? 300 : 0);
});

const columnCount = computed(() => {
  if (isMobile.value) return 1;
  const minWidth = pageWidth.value < 1024 ? 500 : 230;
  const count = Math.max(1, Math.floor((contentWidth.value - 2) / targetCardWidth.value));
  return Math.max(1, Math.min(count, Math.floor(contentWidth.value / minWidth) || 1));
});

const columnWidth = computed(() => {
  return Math.max(1, Math.floor((contentWidth.value - 10) / columnCount.value));
});

const allAccounts = computed(() => {
  return [...new Set(pictures.value.map((picture) => picture.name))].sort((a, b) =>
    a.localeCompare(b),
  );
});

const accountOptions = computed(() => {
  const query = accountText.value.toLowerCase().trim();
  return allAccounts.value.filter((account) => account.toLowerCase().includes(query));
});

const searchTokens = computed(() => {
  return searchText.value
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
});

const selectedColorLabs = computed(() => {
  return selectedColors.value
    .map((color) => ({ color, lab: hexToLab(color) }))
    .filter((item) => item.lab);
});

const colorWheelPointerStyle = computed(() => {
  const angle = (colorHue.value * Math.PI) / 180;
  const radius = colorSaturation.value * 50;
  const x = 50 + Math.cos(angle) * radius;
  const y = 50 + Math.sin(angle) * radius;
  return {
    left: `${x}%`,
    top: `${y}%`,
    backgroundColor: colorInput.value,
  };
});

const colorValueTrackStyle = computed(() => ({
  background: `linear-gradient(to bottom, ${hsvToHex(
    colorHue.value,
    colorSaturation.value,
    1,
  )}, #000)`,
}));

const colorValuePointerStyle = computed(() => ({
  top: `${8 + (1 - colorValue.value) * 128}px`,
  backgroundColor: colorInput.value,
}));

const authTitle = computed(() =>
  authMode.value === "register" ? t.value.register : t.value.signIn,
);

const filteredPictures = computed(() => {
  const basePictures = pictures.value.filter((picture) => {
    if (selectedAccount.value && picture.name !== selectedAccount.value) return false;

    if (searchTokens.value.length) {
      const haystack = [
        picture.name,
        picture.source,
        picture.page,
        picture.thumbnailAddr,
        ...(picture.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      if (!searchTokens.value.every((token) => haystack.includes(token))) return false;
    }

    return true;
  });

  if (!selectedColorLabs.value.length) return basePictures;

  const scoredPictures = basePictures
    .map((picture) => ({
      picture,
      distances: selectedColorLabs.value.map((selected) =>
        getNearestColorDistance(selected.lab, picture.colorLabs),
      ),
    }))
    .map((item) => ({
      ...item,
      score:
        item.distances.reduce((total, distance) => total + distance, 0) /
        item.distances.length,
    }))
    .sort((first, second) => first.score - second.score);

  const closeMatches = scoredPictures.filter((item) =>
    item.distances.every((distance) => distance <= COLOR_DISTANCE_THRESHOLD),
  );

  return (closeMatches.length
    ? closeMatches
    : scoredPictures.slice(0, COLOR_FALLBACK_LIMIT)
  ).map((item) => item.picture);
});

const columns = computed(() => {
  const nextColumns = Array.from({ length: columnCount.value }, () => ({
    height: 0,
    items: [],
  }));

  filteredPictures.value.forEach((picture) => {
    const shortest = nextColumns.reduce((selected, column, index) => {
      return column.height < nextColumns[selected].height ? index : selected;
    }, 0);
    const ratio = picture.thumbnailHeight / picture.thumbnailWidth;
    nextColumns[shortest].items.push(picture);
    nextColumns[shortest].height += columnWidth.value * ratio + 42;
  });

  return nextColumns;
});

function decoratePicture(picture) {
  const colors = Array.isArray(picture.colors) ? picture.colors : [];
  return {
    ...picture,
    colors,
    tags: Array.isArray(picture.tags) ? picture.tags : [],
    view: picture.viewCount ?? picture.view ?? 0,
    viewCount: picture.viewCount ?? picture.view ?? 0,
    likeCount: picture.likeCount ?? 0,
    likedByMe: Boolean(picture.likedByMe),
    colorLabs: colors.map((color) => hexToLab(color)).filter(Boolean),
  };
}

function authHeaders() {
  return authToken.value ? { Authorization: `Bearer ${authToken.value}` } : {};
}

async function apiRequest(path, options = {}) {
  const headers = {
    ...authHeaders(),
    ...(options.headers || {}),
  };

  if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }
  return payload;
}

function setAuthSession({ token, user }) {
  authToken.value = token;
  currentUser.value = user;
  localStorage.setItem(AUTH_STORAGE_KEY, token);
}

function clearAuthSession() {
  authToken.value = "";
  currentUser.value = null;
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

async function loadCurrentUser() {
  if (!authToken.value) return;
  try {
    const payload = await apiRequest("/api/auth/me");
    currentUser.value = payload.user;
  } catch {
    clearAuthSession();
  }
}

async function loadPictures() {
  try {
    const payload = await apiRequest("/api/pictures");
    pictures.value = payload.pictures.map(decoratePicture);
    if (detailPicture.value) {
      detailPicture.value =
        pictures.value.find((picture) => picture.id === detailPicture.value.id) ||
        detailPicture.value;
    }
  } catch (error) {
    console.warn(error);
  }
}

function patchPicture(id, patch) {
  pictures.value = pictures.value.map((picture) =>
    picture.id === id ? decoratePicture({ ...picture, ...patch }) : picture,
  );
  myUploads.value = myUploads.value.map((picture) =>
    picture.id === id ? decoratePicture({ ...picture, ...patch }) : picture,
  );
  if (detailPicture.value?.id === id) {
    detailPicture.value = decoratePicture({ ...detailPicture.value, ...patch });
  }
}

function removePicture(id) {
  pictures.value = pictures.value.filter((picture) => picture.id !== id);
  myUploads.value = myUploads.value.filter((picture) => picture.id !== id);
  if (detailPicture.value?.id === id) closeDetail();
}

function openAuth(mode = "login") {
  authMode.value = mode;
  authError.value = "";
  authPassword.value = "";
  authOpen.value = true;
}

async function submitAuth() {
  authError.value = "";
  authSubmitting.value = true;
  try {
    const payload = await apiRequest(
      authMode.value === "register" ? "/api/auth/register" : "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({
          username: authUsername.value,
          password: authPassword.value,
        }),
      },
    );
    setAuthSession(payload);
    authOpen.value = false;
    authPassword.value = "";
    await loadPictures();
  } catch (error) {
    authError.value = error.message;
  } finally {
    authSubmitting.value = false;
  }
}

async function logout() {
  clearAuthSession();
  myUploadsOpen.value = false;
  myUploads.value = [];
  await loadPictures();
}

async function loadMyUploads() {
  if (!currentUser.value) return;
  myUploadsLoading.value = true;
  myUploadsError.value = "";
  try {
    const payload = await apiRequest("/api/me/uploads");
    myUploads.value = payload.pictures.map(decoratePicture);
  } catch (error) {
    myUploadsError.value = error.message;
  } finally {
    myUploadsLoading.value = false;
  }
}

async function openMyUploads() {
  if (!currentUser.value) {
    openAuth("login");
    return;
  }
  myUploadsOpen.value = true;
  await loadMyUploads();
}

function revokeUploadPreview() {
  if (uploadPreviewUrl.value) URL.revokeObjectURL(uploadPreviewUrl.value);
  uploadPreviewUrl.value = "";
}

function openUpload() {
  if (!currentUser.value) {
    $q.notify({ message: t.value.authRequired, color: "dark" });
    openAuth("login");
    return;
  }
  uploadError.value = "";
  uploadOpen.value = true;
}

function closeUpload() {
  uploadOpen.value = false;
  uploadFile.value = null;
  uploadSource.value = "";
  uploadTags.value = "";
  uploadError.value = "";
  revokeUploadPreview();
}

function setUploadFile(event) {
  const [file] = event.target.files || [];
  uploadFile.value = file || null;
  revokeUploadPreview();
  if (file) uploadPreviewUrl.value = URL.createObjectURL(file);
}

async function submitUpload() {
  if (!uploadFile.value) {
    uploadError.value = t.value.uploadRequired;
    return;
  }

  uploadSubmitting.value = true;
  uploadError.value = "";
  try {
    const formData = new FormData();
    formData.append("image", uploadFile.value);
    formData.append("source", uploadSource.value);
    formData.append("tags", uploadTags.value);
    await apiRequest("/api/pictures/upload", {
      method: "POST",
      body: formData,
    });
    closeUpload();
    $q.notify({ message: t.value.uploaded, color: "dark" });
    await loadPictures();
    if (myUploadsOpen.value) await loadMyUploads();
  } catch (error) {
    uploadError.value = error.message;
  } finally {
    uploadSubmitting.value = false;
  }
}

async function deleteUploadedPicture(picture) {
  if (!window.confirm(t.value.deleteConfirm)) return;

  try {
    await apiRequest(`/api/pictures/${picture.id}`, {
      method: "DELETE",
    });
    removePicture(picture.id);
    $q.notify({ message: t.value.deleted, color: "dark" });
  } catch (error) {
    $q.notify({ message: error.message, color: "dark" });
  }
}

function setLanguage(value) {
  lang.value = value;
  localStorage.setItem("langKey", value);
  langMenuOpen.value = false;
}

function toggleDrawer() {
  drawerOpen.value = !drawerOpen.value;
  nextTick(measureMain);
}

function closeMobileDrawer() {
  if (isMobile.value) drawerOpen.value = false;
}

function normalizeHexColor(color) {
  const match = String(color || "").match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return "";
  const value = match[1];
  if (value.length === 3) {
    return `#${value
      .split("")
      .map((char) => char + char)
      .join("")}`.toUpperCase();
  }
  return `#${value}`.toUpperCase();
}

function hexToRgb(color) {
  const normalized = normalizeHexColor(color);
  if (!normalized) return null;
  const value = normalized.slice(1);
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function srgbToLinear(value) {
  const channel = value / 255;
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

function pivotXyz(value) {
  return value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116;
}

function hexToLab(color) {
  const rgb = hexToRgb(color);
  if (!rgb) return null;

  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);

  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;

  const fx = pivotXyz(x);
  const fy = pivotXyz(y);
  const fz = pivotXyz(z);

  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

function colorDistance(first, second) {
  return Math.hypot(first.l - second.l, first.a - second.a, first.b - second.b);
}

function getNearestColorDistance(selectedLab, candidateLabs) {
  if (!candidateLabs.length) return Number.POSITIVE_INFINITY;
  return Math.min(
    ...candidateLabs.map((candidate) => colorDistance(selectedLab, candidate)),
  );
}

function rgbToHsv({ r, g, b }) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;

  if (delta !== 0) {
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue *= 60;
  }

  return {
    h: (hue + 360) % 360,
    s: max === 0 ? 0 : delta / max,
    v: max,
  };
}

function hexToHsv(color) {
  return rgbToHsv(hexToRgb(color) || { r: 238, g: 169, b: 169 });
}

function hsvToHex(hue, saturation, value = 1) {
  const chroma = value * saturation;
  const segment = hue / 60;
  const x = chroma * (1 - Math.abs((segment % 2) - 1));
  const match = value - chroma;
  let red = 0;
  let green = 0;
  let blue = 0;

  if (segment >= 0 && segment < 1) [red, green, blue] = [chroma, x, 0];
  else if (segment < 2) [red, green, blue] = [x, chroma, 0];
  else if (segment < 3) [red, green, blue] = [0, chroma, x];
  else if (segment < 4) [red, green, blue] = [0, x, chroma];
  else if (segment < 5) [red, green, blue] = [x, 0, chroma];
  else [red, green, blue] = [chroma, 0, x];

  return [red, green, blue]
    .map((channel) =>
      Math.round((channel + match) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .replace(/^/, "#")
    .toUpperCase();
}

function updateColorInput() {
  colorInput.value = hsvToHex(
    colorHue.value,
    colorSaturation.value,
    colorValue.value,
  );
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function pickColorFromEvent(event) {
  const wheel = colorWheelEl.value;
  if (!wheel) return;
  const rect = wheel.getBoundingClientRect();
  const radius = rect.width / 2;
  const centerX = rect.left + radius;
  const centerY = rect.top + radius;
  const rawX = event.clientX - centerX;
  const rawY = event.clientY - centerY;
  const distance = Math.min(Math.hypot(rawX, rawY), radius);
  const angle = Math.atan2(rawY, rawX);
  colorHue.value = ((angle * 180) / Math.PI + 360) % 360;
  colorSaturation.value = distance / radius;
  updateColorInput();
}

function startColorPick(event) {
  event.preventDefault();
  isPickingColor.value = true;
  event.currentTarget.setPointerCapture?.(event.pointerId);
  pickColorFromEvent(event);
}

function moveColorPick(event) {
  if (!isPickingColor.value) return;
  pickColorFromEvent(event);
}

function stopColorPick() {
  isPickingColor.value = false;
}

function pickValueFromEvent(event) {
  const slider = colorValueSliderEl.value;
  if (!slider) return;
  const rect = slider.getBoundingClientRect();
  const offset = clamp(event.clientY - rect.top, 0, rect.height);
  const value = 1 - offset / rect.height;
  if (value <= 0.02) colorValue.value = 0;
  else if (value >= 0.98) colorValue.value = 1;
  else colorValue.value = value;
  updateColorInput();
}

function startValuePick(event) {
  event.preventDefault();
  isPickingValue.value = true;
  event.currentTarget.setPointerCapture?.(event.pointerId);
  pickValueFromEvent(event);
}

function moveValuePick(event) {
  if (!isPickingValue.value) return;
  pickValueFromEvent(event);
}

function stopValuePick() {
  isPickingValue.value = false;
}

function addColor() {
  const color = normalizeHexColor(colorInput.value);
  if (!color) return;
  if (selectedColors.value.includes(color)) return;
  if (selectedColors.value.length >= 3) {
    $q.notify({ message: t.value.max3Color, color: "dark" });
    return;
  }
  selectedColors.value.push(color);
}

function removeColor(color) {
  selectedColors.value = selectedColors.value.filter((item) => item !== color);
}

function clearFilters() {
  searchText.value = "";
  accountText.value = "";
  selectedAccount.value = "";
  selectedColors.value = [];
}

function selectAccount(account) {
  selectedAccount.value = account;
  accountText.value = "";
}

function clearAccount() {
  selectedAccount.value = "";
  accountText.value = "";
}

function zoomOut() {
  const current = columnCount.value;
  targetCardWidth.value = Math.max(150, (contentWidth.value - 2) / (current + 1));
  localStorage.setItem("cardWidth", String(targetCardWidth.value));
  localStorage.setItem("layoutinfo", `__q_numb|${current + 1}`);
}

function zoomIn() {
  const current = columnCount.value;
  if (current <= 1) return;
  targetCardWidth.value = (contentWidth.value - 2) / (current - 1);
  localStorage.setItem("cardWidth", String(targetCardWidth.value));
  localStorage.setItem("layoutinfo", `__q_numb|${current - 1}`);
}

function openDetail(picture) {
  detailPicture.value = picture;
  infoOpen.value = false;
  window.history.replaceState("", "", `/detail/${picture.id}`);
  document.title = `${picture.name} - cjkgirls`;
  incrementView(picture.id);
}

function closeDetail() {
  detailPicture.value = null;
  infoOpen.value = false;
  window.history.replaceState("", "", "/");
  document.title = "cjkgirls";
}

function downloadPicture() {
  if (!detailPicture.value) return;
  const extension = detailPicture.value.thumbnailAddr.split(".").pop() || "webp";
  const filename = `${detailPicture.value.name}_${detailPicture.value.id}.${extension}`;
  const link = document.createElement("a");
  link.href = detailPicture.value.localSrc;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

async function copySource() {
  if (!detailPicture.value?.source) return;
  await navigator.clipboard.writeText(detailPicture.value.source);
  $q.notify({ message: t.value.copied, color: "dark" });
}

async function incrementView(id) {
  try {
    const payload = await apiRequest(`/api/pictures/${id}/view`, {
      method: "POST",
    });
    patchPicture(id, {
      view: payload.viewCount,
      viewCount: payload.viewCount,
    });
  } catch (error) {
    console.warn(error);
  }
}

async function toggleLike(picture) {
  if (!currentUser.value) {
    $q.notify({ message: t.value.authRequired, color: "dark" });
    openAuth("login");
    return;
  }

  try {
    const payload = await apiRequest(`/api/pictures/${picture.id}/like`, {
      method: "POST",
    });
    patchPicture(picture.id, {
      likedByMe: payload.likedByMe,
      likeCount: payload.likeCount,
    });
  } catch (error) {
    $q.notify({ message: error.message, color: "dark" });
  }
}

function measureMain() {
  mainWidth.value = mainEl.value?.clientWidth || 0;
}

function onResize() {
  pageWidth.value = window.innerWidth;
  const desktop = window.innerWidth >= 600;
  if (desktop !== drawerWasDesktop.value) {
    drawerOpen.value = desktop;
    drawerWasDesktop.value = desktop;
  }
  if (desktop && targetCardWidth.value < 220) targetCardWidth.value = 300;
  nextTick(measureMain);
}

let resizeObserver;

onMounted(() => {
  measureMain();
  resizeObserver = new ResizeObserver(measureMain);
  if (mainEl.value) resizeObserver.observe(mainEl.value);
  window.addEventListener("resize", onResize);
  loadCurrentUser().finally(loadPictures);
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  window.removeEventListener("resize", onResize);
  revokeUploadPreview();
});

watch(lang, (value) => {
  document.documentElement.lang = value === "zh-CN" ? "zh-CN" : "en";
});
</script>

<template>
  <div class="app-shell" :class="{ 'is-mobile': isMobile }">
    <header class="topbar">
      <button class="icon-btn top-search" type="button" :aria-label="t.search" @click="toggleDrawer">
        <i class="material-icons">search</i>
      </button>
      <button class="brand" type="button" @click="clearFilters">cjkgirls</button>
      <button
        v-if="hasFilters"
        class="clear-btn"
        type="button"
        @click="clearFilters"
      >
        clear
      </button>

      <button class="icon-btn upload-btn" type="button" :aria-label="t.upload" @click="openUpload">
        <i class="material-icons">cloud_upload</i>
      </button>

      <div class="user-controls">
        <button
          v-if="currentUser"
          class="user-chip"
          type="button"
          :aria-label="t.myUploads"
          @click="openMyUploads"
        >
          <i class="material-icons">person</i>
          <span>@{{ currentUser.username }}</span>
        </button>
        <button v-else class="auth-btn" type="button" @click="openAuth('login')">
          <i class="material-icons">person</i>
          <span>{{ t.signIn }}</span>
        </button>
      </div>

      <div class="lang">
        <button class="lang-btn" type="button" @click="langMenuOpen = !langMenuOpen">
          <i class="material-icons">translate</i>
          <span>{{ lang === "zh-CN" ? t.chinese : t.english }}</span>
        </button>
        <div v-if="langMenuOpen" class="lang-menu">
          <button type="button" @click="setLanguage('en-US')">English</button>
          <button type="button" @click="setLanguage('zh-CN')">中文</button>
        </div>
      </div>
    </header>

    <div
      v-if="isMobile && drawerVisible"
      class="drawer-backdrop"
      @click="closeMobileDrawer"
    ></div>

    <aside class="side-drawer" :class="{ open: drawerVisible }">
      <section class="drawer-section">
        <span class="label-pill">{{ t.keys }}:</span>
        <q-input
          v-model="searchText"
          class="plain-input"
          dense
          borderless
          debounce="200"
        />
      </section>

      <section class="drawer-section">
        <span class="label-pill">{{ t.account }}:</span>
        <div v-if="selectedAccount" class="chip-row">
          <q-chip
            outline
            removable
            color="primary"
            size="sm"
            @remove="clearAccount"
          >
            {{ selectedAccount }}
          </q-chip>
        </div>
        <q-input
          v-model="accountText"
          class="plain-input"
          dense
          borderless
          debounce="200"
        >
          <q-menu
            v-if="accountText"
            no-focus
            no-refocus
            fit
            anchor="bottom left"
            self="top left"
          >
            <q-list dense style="min-width: 260px">
              <q-item
                v-for="account in accountOptions"
                :key="account"
                clickable
                @click="selectAccount(account)"
              >
                <q-item-section>{{ account }}</q-item-section>
              </q-item>
              <q-item v-if="accountOptions.length === 0">
                <q-item-section class="text-grey">{{ t.noResult }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </q-input>
      </section>

      <section class="drawer-section color-section">
        <span class="label-pill">{{ t.mainColor }}:</span>
        <div class="color-input-row">
          <i class="material-icons muted">{{ t.colorize }}</i>
          <div
            ref="colorWheelEl"
            class="color-wheel"
            role="slider"
            tabindex="0"
            :aria-label="t.mainColor"
            :aria-valuetext="colorInput"
            @pointerdown="startColorPick"
            @pointermove="moveColorPick"
            @pointerup="stopColorPick"
            @pointercancel="stopColorPick"
            @lostpointercapture="stopColorPick"
          >
            <span class="color-wheel-pointer" :style="colorWheelPointerStyle"></span>
          </div>
          <div
            ref="colorValueSliderEl"
            class="color-value-slider"
            role="slider"
            tabindex="0"
            :aria-label="`${t.mainColor} brightness`"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(colorValue * 100)"
            :style="colorValueTrackStyle"
            @pointerdown="startValuePick"
            @pointermove="moveValuePick"
            @pointerup="stopValuePick"
            @pointercancel="stopValuePick"
            @lostpointercapture="stopValuePick"
          >
            <span class="color-value-pointer" :style="colorValuePointerStyle"></span>
          </div>
          <button class="plus-btn" type="button" :aria-label="t.add" @click="addColor">
            <i class="material-icons">add</i>
          </button>
        </div>
        <div v-if="selectedColors.length" class="color-chip-row">
          <button
            v-for="color in selectedColors"
            :key="color"
            class="color-chip"
            :style="{ backgroundColor: color }"
            type="button"
            :aria-label="color"
            @click="removeColor(color)"
          ></button>
        </div>
      </section>

      <footer class="drawer-contact">{{ t.contact }}: contact@cjkgirls.com</footer>
    </aside>

    <main ref="mainEl" class="gallery-page" :class="{ shifted: drawerVisible && !isMobile }">
      <div v-if="filteredPictures.length" class="masonry" :style="{ gap: '0px' }">
        <div
          v-for="(column, columnIndex) in columns"
          :key="columnIndex"
          class="masonry-column"
          :style="{ width: `${columnWidth}px` }"
        >
          <article
            v-for="picture in column.items"
            :key="picture.id"
            class="picture-card"
          >
            <button class="image-frame" type="button" @click="openDetail(picture)">
              <img
                :src="picture.localSrc"
                :alt="picture.name"
                :width="picture.thumbnailWidth"
                :height="picture.thumbnailHeight"
                loading="lazy"
              />
              <span class="view-count">
                <i class="material-icons">visibility</i>
                {{ picture.view }}
              </span>
            </button>
            <div class="color-block" :aria-label="picture.colors.join(', ')">
              <span
                v-for="color in picture.colors"
                :key="color"
                class="color-strip"
                :style="{ backgroundColor: color }"
              ></span>
            </div>
            <div class="card-meta">
              <button class="account-link" type="button" @click="selectAccount(picture.name)">
                {{ picture.name }}
              </button>
              <div class="card-actions">
                <button
                  class="like-button"
                  :class="{ liked: picture.likedByMe }"
                  type="button"
                  :aria-label="t.like"
                  @click="toggleLike(picture)"
                >
                  <i class="material-icons">
                    {{ picture.likedByMe ? "favorite" : "favorite_border" }}
                  </i>
                  <span>{{ picture.likeCount }}</span>
                </button>
                <a
                  v-if="picture.source"
                  class="source-link"
                  :href="picture.source"
                  target="_blank"
                  rel="noreferrer"
                  :aria-label="picture.source"
                >
                  <i class="material-icons">link</i>
                </a>
                <button
                  v-if="currentUser && picture.userId === currentUser.id"
                  class="delete-button"
                  type="button"
                  :aria-label="t.delete"
                  @click="deleteUploadedPicture(picture)"
                >
                  <i class="material-icons">delete</i>
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
      <div v-else class="empty-state">{{ t.noResult }}</div>
    </main>

    <div class="floating-actions">
      <button
        class="fab"
        type="button"
        aria-label="zoom out"
        :disabled="columnCount <= 1"
        @click="zoomIn"
      >
        <i class="material-icons">zoom_out</i>
      </button>
      <button class="fab" type="button" aria-label="zoom in" @click="zoomOut">
        <i class="material-icons">zoom_in</i>
      </button>
    </div>

    <q-dialog
      :model-value="Boolean(detailPicture)"
      full-width
      full-height
      @hide="closeDetail"
      @escape-key="closeDetail"
    >
      <div v-if="detailPicture" class="detail-stage">
        <button class="detail-close" type="button" @click="closeDetail">
          <i class="material-icons">close</i>
        </button>
        <q-card class="detail-card" flat bordered>
          <img :src="detailPicture.localSrc" :alt="detailPicture.name" />
        </q-card>
        <div class="detail-actions">
          <button
            class="fab"
            type="button"
            :aria-label="t.like"
            @click="toggleLike(detailPicture)"
          >
            <i class="material-icons">
              {{ detailPicture.likedByMe ? "favorite" : "favorite_border" }}
            </i>
          </button>
          <button class="fab" type="button" :aria-label="t.download" @click="downloadPicture">
            <i class="material-icons">download</i>
          </button>
          <button class="fab" type="button" :aria-label="t.info" @click="infoOpen = true">
            <i class="material-icons">info</i>
          </button>
          <button
            v-if="currentUser && detailPicture.userId === currentUser.id"
            class="fab"
            type="button"
            :aria-label="t.deleteImage"
            @click="deleteUploadedPicture(detailPicture)"
          >
            <i class="material-icons">delete</i>
          </button>
        </div>

        <q-dialog v-model="infoOpen" seamless position="left">
          <q-card class="info-card">
            <q-card-section>
              <q-list dense>
                <q-item>
                  <q-item-section class="source-data-key">{{ t.account }}:&nbsp;</q-item-section>
                </q-item>
                <q-item>
                  <q-item-section>
                    <a
                      v-if="detailPicture.page"
                      :href="detailPicture.page"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {{ detailPicture.name }}
                    </a>
                    <span v-else>{{ detailPicture.name }}</span>
                  </q-item-section>
                </q-item>
                <q-item>
                  <q-item-section class="source-data-key">{{ t.source }}:&nbsp;</q-item-section>
                </q-item>
                <q-item v-if="detailPicture.source" clickable @click="copySource">
                  <q-item-section class="source-data-value-link">
                    {{ detailPicture.source }}
                  </q-item-section>
                </q-item>
                <q-item v-else>
                  <q-item-section class="source-data-value-link">-</q-item-section>
                </q-item>
                <q-item>
                  <q-item-section class="source-data-key">
                    {{ t.pointCount }}:&nbsp;
                  </q-item-section>
                </q-item>
                <q-item>
                  <q-item-section>{{ detailPicture.view }}</q-item-section>
                </q-item>
                <q-item>
                  <q-item-section class="source-data-key">{{ t.likes }}:&nbsp;</q-item-section>
                </q-item>
                <q-item>
                  <q-item-section>{{ detailPicture.likeCount }}</q-item-section>
                </q-item>
                <q-item>
                  <q-item-section class="source-data-key">
                    {{ t.mainColor }}:&nbsp;
                  </q-item-section>
                </q-item>
                <q-item>
                  <q-item-section>
                    <div class="info-colors">
                      <span
                        v-for="color in detailPicture.colors"
                        :key="color"
                        :style="{ backgroundColor: color }"
                      ></span>
                    </div>
                  </q-item-section>
                </q-item>
                <q-item>
                  <q-item-section class="source-data-key">{{ t.tags }}:&nbsp;</q-item-section>
                </q-item>
                <q-item>
                  <q-item-section class="source-data-value-link">
                    {{ detailPicture.tags.length ? detailPicture.tags.join(", ") : "" }}
                  </q-item-section>
                </q-item>
              </q-list>
            </q-card-section>
            <q-card-section class="info-ok">
              <button type="button" @click="infoOpen = false">{{ t.ok }}</button>
            </q-card-section>
          </q-card>
        </q-dialog>
      </div>
    </q-dialog>

    <q-dialog v-model="authOpen">
      <q-card class="auth-card">
        <q-card-section>
          <div class="dialog-title">{{ authTitle }}</div>
          <q-input
            v-model="authUsername"
            class="dialog-input"
            dense
            :label="t.username"
            autocomplete="username"
          />
          <q-input
            v-model="authPassword"
            class="dialog-input"
            dense
            :label="t.password"
            type="password"
            autocomplete="current-password"
            @keyup.enter="submitAuth"
          />
          <div v-if="authError" class="dialog-error">{{ authError }}</div>
        </q-card-section>
        <q-card-section class="dialog-actions">
          <button
            class="text-action"
            type="button"
            @click="authMode = authMode === 'login' ? 'register' : 'login'"
          >
            {{ authMode === "login" ? t.register : t.signIn }}
          </button>
          <button class="text-action" type="button" @click="authOpen = false">
            {{ t.cancel }}
          </button>
          <button
            class="primary-action"
            type="button"
            :disabled="authSubmitting"
            @click="submitAuth"
          >
            {{ authTitle }}
          </button>
        </q-card-section>
      </q-card>
    </q-dialog>

    <q-dialog v-model="uploadOpen" @hide="closeUpload">
      <q-card class="upload-card">
        <q-card-section>
          <div class="dialog-title">{{ t.uploadImage }}</div>
          <label class="upload-picker">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              @change="setUploadFile"
            />
            <span>{{ uploadFile ? uploadFile.name : t.selectImage }}</span>
          </label>
          <img
            v-if="uploadPreviewUrl"
            class="upload-preview"
            :src="uploadPreviewUrl"
            alt=""
          />
          <q-input
            v-model="uploadSource"
            class="dialog-input"
            dense
            :label="t.sourceOptional"
          />
          <q-input
            v-model="uploadTags"
            class="dialog-input"
            dense
            :label="t.tagsOptional"
            @keyup.enter="submitUpload"
          />
          <div v-if="uploadError" class="dialog-error">{{ uploadError }}</div>
        </q-card-section>
        <q-card-section class="dialog-actions">
          <button class="text-action" type="button" @click="closeUpload">
            {{ t.cancel }}
          </button>
          <button
            class="primary-action"
            type="button"
            :disabled="uploadSubmitting"
            @click="submitUpload"
          >
            {{ t.submit }}
          </button>
        </q-card-section>
      </q-card>
    </q-dialog>

    <q-dialog v-model="myUploadsOpen">
      <q-card class="uploads-card">
        <q-card-section>
          <div class="dialog-title">{{ t.myUploads }}</div>
          <div v-if="myUploadsError" class="dialog-error">{{ myUploadsError }}</div>
          <div v-if="myUploadsLoading" class="uploads-empty">{{ t.myUploads }}</div>
          <div v-else-if="!myUploads.length" class="uploads-empty">
            {{ t.noUploads }}
          </div>
          <div v-else class="uploads-list">
            <article
              v-for="picture in myUploads"
              :key="picture.id"
              class="upload-item"
            >
              <button class="upload-thumb" type="button" @click="openDetail(picture)">
                <img :src="picture.localSrc" :alt="picture.name" />
              </button>
              <div class="upload-item-meta">
                <span>{{ picture.createdAt?.slice(0, 10) }}</span>
                <span>
                  <i class="material-icons">visibility</i>
                  {{ picture.view }}
                </span>
                <span>
                  <i class="material-icons">favorite</i>
                  {{ picture.likeCount }}
                </span>
              </div>
              <button
                class="upload-delete"
                type="button"
                :aria-label="t.deleteImage"
                @click="deleteUploadedPicture(picture)"
              >
                <i class="material-icons">delete</i>
                <span>{{ t.delete }}</span>
              </button>
            </article>
          </div>
        </q-card-section>
        <q-card-section class="dialog-actions">
          <button class="text-action" type="button" @click="logout">
            {{ t.logout }}
          </button>
          <button class="primary-action" type="button" @click="myUploadsOpen = false">
            {{ t.ok }}
          </button>
        </q-card-section>
      </q-card>
    </q-dialog>
  </div>
</template>
