import {
    getState,
    addCategory,
    updateCategory,
    deleteCategory,
    setActiveCategory,
} from './data.js';
import { cloneTemplate } from './utils.js';

let renderCallback = () => {};

function renderTabs() {
    const { categories, activeCategoryId } = getState();
    const tabsContainer = document.getElementById('tabs');
    tabsContainer.innerHTML = '';

    categories.forEach(cat => {
        const tab = cloneTemplate('tab-template').firstElementChild;
        tab.classList.toggle('active', cat.id === activeCategoryId);
        tab.dataset.categoryId = cat.id;

        const tabName = tab.querySelector('.tab-name');
        tabName.textContent = cat.name;
        tabName.dataset.categoryId = cat.id;

        tab.querySelector('.delete-tab-btn').dataset.categoryId = cat.id;

        tabsContainer.appendChild(tab);
    });

    const addTabBtn = document.createElement('button');
    addTabBtn.id = 'add-tab-btn';
    addTabBtn.textContent = '+';
    tabsContainer.appendChild(addTabBtn);
}

function setupTabEventListeners() {
    const tabsContainer = document.getElementById('tabs');
    let pressTimer = null;
    let isEditing = false;

    const handlePressStart = (e) => {
        if (e.target.matches('.tab-name')) {
            isEditing = false; // Reset on new press
            pressTimer = setTimeout(() => {
                isEditing = true;
                activateTabEdit(e.target);
            }, 500); // 500ms for long press
        }
    };

    const cancelPress = () => {
        clearTimeout(pressTimer);
    };

    // Mouse events for long press
    tabsContainer.addEventListener('mousedown', handlePressStart);
    tabsContainer.addEventListener('mouseup', cancelPress);
    tabsContainer.addEventListener('mouseleave', cancelPress);

    // Touch events for long press
    tabsContainer.addEventListener('touchstart', handlePressStart);
    tabsContainer.addEventListener('touchend', cancelPress);
    tabsContainer.addEventListener('touchmove', cancelPress); // Cancel if user starts scrolling

    // Prevent context menu on long press
    tabsContainer.addEventListener('contextmenu', e => {
        if (e.target.matches('.tab-name-edit')) {
            e.preventDefault();
        }
    });

    tabsContainer.addEventListener('click', async e => {
        if (isEditing) return;
        const button = e.target;
        const tab = button.closest('.tab');
        try {
            if (button.matches('#add-tab-btn')) {
                button.disabled = true;
                const categoryId = await addCategory('New Category');
                renderCallback();
                const newTabSpan = tabsContainer.querySelector(`.tab-name[data-category-id="${categoryId}"]`);
                if (newTabSpan) activateTabEdit(newTabSpan);
            } else if (button.matches('.delete-tab-btn')) {
                if (!confirm('Are you sure you want to delete this category and all its items?')) return;
                button.disabled = true;
                await deleteCategory(button.dataset.categoryId);
                renderCallback();
            } else if (tab && !tab.classList.contains('active')) {
                await setActiveCategory(tab.dataset.categoryId);
                renderCallback();
            }
        } catch (error) {
            alert(`Could not save the category change. ${error.message}`);
        } finally {
            if (button instanceof HTMLButtonElement) button.disabled = false;
        }
    });
}

function activateTabEdit(tabNameSpan) {
    const categoryId = tabNameSpan.dataset.categoryId;
    const originalName = tabNameSpan.textContent;

    const input = document.createElement('input');
    input.type = 'text';
    input.value = originalName;
    input.className = 'tab-name-edit';

    tabNameSpan.replaceWith(input);
    input.focus();
    input.select();

    input.addEventListener('blur', async () => {
        const newName = input.value.trim();
        if (newName && newName !== originalName) {
            try {
                await updateCategory(categoryId, newName);
                tabNameSpan.textContent = newName;
            } catch (error) {
                alert(`Could not rename the category. ${error.message}`);
            }
        }
        input.replaceWith(tabNameSpan);
    }, { once: true });
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            input.blur();
        } else if (e.key === 'Escape') {
            input.value = originalName;
            input.blur();
        }
    });
}

export function initTabs(render) {
    renderCallback = render;
    setupTabEventListeners();
}

export { renderTabs };
