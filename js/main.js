import { getState, getTodayDateString, loadState } from './data.js';
import { initTabs, renderTabs } from './tabs.js';
import { initItems, renderItemsAndButton } from './items.js';

function exportData() {
    const json = JSON.stringify(getState(), null, 2);
    const file = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `how-long-since-${getTodayDateString()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener('DOMContentLoaded', async () => {
    function render() {
        renderTabs();
        renderItemsAndButton();
    }

    const itemList = document.getElementById('item-list');
    itemList.textContent = 'Loading your data…';
    try {
        await loadState();
    } catch {
        itemList.textContent = 'Could not load your data. Reload the page to try again or sign in again.';
        return;
    }

    initTabs(render);
    initItems(render);
    const exportButton = document.getElementById('export-data-btn');
    exportButton.disabled = false;
    exportButton.addEventListener('click', exportData);
    render();
});
