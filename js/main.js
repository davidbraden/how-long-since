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

document.addEventListener('DOMContentLoaded', () => {
    function render() {
        renderTabs();
        renderItemsAndButton();
    }

    // --- INITIALIZATION ---
    loadState();
    initTabs(render);
    initItems(render);
    document.getElementById('export-data-btn').addEventListener('click', exportData);
    render();
});
