import { getState, getTodayDateString, importState, loadState } from './data.js';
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
    const importButton = document.getElementById('import-data-btn');
    const fileInput = document.getElementById('import-data-file');
    const dataStatus = document.getElementById('data-status');
    const dataMenu = document.getElementById('data-menu');
    const menuToggle = dataMenu.querySelector('summary');

    function closeDataMenu() {
        dataMenu.open = false;
        menuToggle.focus();
    }

    dataMenu.addEventListener('keydown', event => {
        if (event.key === 'Escape' && dataMenu.open) {
            event.preventDefault();
            closeDataMenu();
        }
    });

    document.addEventListener('click', event => {
        if (dataMenu.open && !dataMenu.contains(event.target)) dataMenu.open = false;
    });

    function setDataActionsBusy(busy) {
        importButton.disabled = busy;
        exportButton.disabled = busy;
    }

    importButton.addEventListener('click', () => {
        closeDataMenu();
        fileInput.click();
    });
    fileInput.addEventListener('change', async () => {
        const file = fileInput.files[0];
        fileInput.value = '';
        if (!file) return;

        setDataActionsBusy(true);
        dataStatus.textContent = 'Importing your data…';
        try {
            const backup = JSON.parse(await file.text());
            await importState(backup);
            render();
            dataStatus.textContent = 'Data imported.';
        } catch (error) {
            dataStatus.textContent = error instanceof SyntaxError
                ? 'This file does not contain valid JSON.' : `Could not import data. ${error.message}`;
        } finally {
            setDataActionsBusy(false);
        }
    });

    exportButton.addEventListener('click', async () => {
        closeDataMenu();
        setDataActionsBusy(true);
        dataStatus.textContent = 'Preparing your export…';
        try {
            await loadState();
            exportData();
            render();
            dataStatus.textContent = 'Data exported.';
        } catch (error) {
            dataStatus.textContent = `Could not export data. ${error.message}`;
        } finally {
            setDataActionsBusy(false);
        }
    });
    setDataActionsBusy(false);
    render();
});
