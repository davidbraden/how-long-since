let appState = { categories: [], activeCategoryId: null };
let pendingChange = Promise.resolve();

async function requestState(change) {
    const options = { redirect: 'error' };
    if (change) {
        options.method = 'POST';
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(change);
    }
    const response = await fetch('/api/state', options);
    if (response.status === 401) throw new Error('Reload the page to sign in again.');
    if (response.status === 404) throw new Error('This entry no longer exists. Reload to see your latest data.');
    if (!response.ok) throw new Error('Cloud storage is unavailable or rejected the request.');
    appState = await response.json();
}

export function loadState() {
    return requestState();
}

function saveChange(change) {
    const saved = pendingChange.then(() => requestState(change));
    pendingChange = saved.catch(() => {});
    return saved;
}

export function getState() {
    return appState;
}

export function getActiveCategory() {
    return appState.categories.find(category => category.id === appState.activeCategoryId);
}

export function setActiveCategory(categoryId) {
    return saveChange({ action: 'setActiveCategory', categoryId });
}

export function addItem(categoryId, itemId, item) {
    return saveChange({ action: 'addItem', categoryId, itemId, item });
}

export function updateItem(categoryId, itemId, item) {
    return saveChange({ action: 'updateItem', categoryId, itemId, item });
}

export function deleteItem(categoryId, itemId) {
    return saveChange({ action: 'deleteItem', categoryId, itemId });
}

export async function addCategory(name) {
    const categoryId = `cat-${crypto.randomUUID()}`;
    await saveChange({ action: 'addCategory', categoryId, name });
    return categoryId;
}

export function updateCategory(categoryId, name) {
    return saveChange({ action: 'updateCategory', categoryId, name });
}

export function deleteCategory(categoryId) {
    return saveChange({ action: 'deleteCategory', categoryId });
}

export function getTodayDateString() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function calculateDifference(lastSeen, targetWeeks) {
    const lastDate = new Date(lastSeen);
    const today = new Date();
    const diffMillis = today - lastDate;
    const diffWeeks = Math.floor(diffMillis / (1000 * 60 * 60 * 24 * 7));
    return diffWeeks - targetWeeks;
}
