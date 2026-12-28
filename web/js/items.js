import { AppState } from "./app-state.js";
import { openEditListDialog } from './edit-list-dialog.js';
import { openEditItemDialog } from './edit-item-dialog.js';
import { addItem, setChecked, setUrgent, renameItem, removeItem } from './item-ops.js';
import { getItemEditMode, ITEM_EDIT_MODE_EVENT } from './settings.js';
import { addLongPressListener } from './utils.js';
import { t } from './i18n.js';

let currentListId = null;
let unsubscribeSnapshot = null;
let checkedGroupCollapsed = false;
let lastRenderedList = null;

/**
 * Sets up the items panel and its functionality.
 * @param {AppState} appState
 */
export function setupItems(appState) {

  const stringListElem = document.getElementById('item-list');
  const addItemForm = document.getElementById('add-item-form');
  const addItemInput = document.getElementById('add-item');
  const appTitleElem = document.querySelector('.app-title');
  const mainListView = document.getElementById('main-list-view');
  const editBtn = document.getElementById('edit-btn');

  // Listen to AppState for list selection
  appState.addEventListener(appState.event(), (e) => {
    const listId = e.detail.state.listId;
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
    currentListId = null;
    if (!listId) {
      mainListView.style.display = 'none'; // Hide the whole items panel
      editBtn.style.display = 'none';
      return;
    }
    mainListView.style.display = ''; // Show the whole items panel
    window.db.getList(listId).then(x => {
      // Another list may have been selected while this one was loading
      if (appState.listId !== listId) return;
      unsubscribeSnapshot?.();
      currentListId = listId;
      unsubscribeSnapshot = x.onSnapshot(data => {
        // Set the app title to the list name if available
        if (appTitleElem) {
          appTitleElem.textContent = (data?.name) ? data.name : 'YASL';
        }
        if (data && Array.isArray(data.list)) {
          editBtn.style.display = '';
          editBtn.onclick = () => openEditListDialog(data, appState);
          renderList(data.list, data.urgentEnabled !== false);
        } else if (stringListElem) {
          stringListElem.innerHTML = '';
        }
      });
    });
  });

  // Re-render when the item edit mode changes in settings
  window.addEventListener(ITEM_EDIT_MODE_EVENT, () => {
    if (lastRenderedList) {
      renderList(lastRenderedList.items, lastRenderedList.urgentAllowed);
    }
  });

  // Observe visibility changes to main-list-view only
  const observer = new MutationObserver(() => {
    if (mainListView?.style.display === 'none') {
      if (appTitleElem) appTitleElem.textContent = 'YASL';
    }
  });
  if (mainListView) {
    observer.observe(mainListView, { attributes: true, attributeFilter: ['style'] });
  }

  // Add item form handler
  if (addItemForm) {
    addItemForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const newStr = addItemInput.value.trim();
      if (!newStr || !currentListId) return;
      // Clear immediately, so that the next item can be typed while this one is saved
      addItemInput.value = '';
      const saved = await applyChange(currentListId, addItem(newStr));
      if (!saved && !addItemInput.value) addItemInput.value = newStr;
    });
  }

  // Saves a change of the items, and tells the user when it can't be done
  async function applyChange(listId, change) {
    let message;
    try {
      const conflict = await window.db.changeItems(listId, change);
      if (!conflict) return true;
      message = t(conflict);
    } catch (error) {
      console.error(error);
      message = t('saveFailed');
    }
    // Nothing was written: restore the display (a checkbox may have changed)
    if (lastRenderedList) renderList(lastRenderedList.items, lastRenderedList.urgentAllowed);
    alert(message);
    return false;
  }

  // Render the list of items (restored original interactive version)
  function renderList(items, urgentAllowed) {
    lastRenderedList = { items, urgentAllowed };
    stringListElem.innerHTML = '';
    // Split into groups
    const unchecked = items
      .map((item, idx) => ({ ...item, _idx: idx }))
      .filter(item => !item.checked);
    const checked = items
      .map((item, idx) => ({ ...item, _idx: idx }))
      .filter(item => item.checked);
    // Sort: urgent first, then alphabetically
    const sortFn = (a, b) => {
      if (a.urgent !== b.urgent) return b.urgent - a.urgent;
      return a.name.localeCompare(b.name);
    };
    unchecked.sort(sortFn);
    checked.sort(sortFn);

    // Render unchecked group
    const uncheckedGroup = document.createElement('div');
    uncheckedGroup.className = 'group-box';
    unchecked.forEach(item => renderListItem(item, uncheckedGroup, items, urgentAllowed));
    stringListElem.appendChild(uncheckedGroup);

    // Render checked group with collapse/expand
    const checkedHeader = document.createElement('div');
    checkedHeader.style.display = 'flex';
    checkedHeader.style.alignItems = 'center';
    checkedHeader.style.gap = '0.5em';
    checkedHeader.style.margin = '1em 0 0.2em 0';
    // Collapse/expand icon
    const toggleBtn = document.createElement('button');
    toggleBtn.setAttribute('id', 'toggle-checked');
    toggleBtn.setAttribute('aria-label', checkedGroupCollapsed ? t('ariaExpandCompleted') : t('ariaCollapseCompleted'));
    toggleBtn.style.padding = '0 0.25em';
    toggleBtn.innerHTML = checkedGroupCollapsed
      ? `<span class="expand-icon"></span>`
      : `<span class="collapse-icon"></span>`;
    toggleBtn.onclick = () => {
      checkedGroupCollapsed = !checkedGroupCollapsed;
      renderList(items, urgentAllowed);
    };
    checkedHeader.appendChild(toggleBtn);
    stringListElem.appendChild(checkedHeader);
    if (!checkedGroupCollapsed) {
      const checkedGroup = document.createElement('div');
      checkedGroup.className = 'group-box';
      checked.forEach(item => renderListItem(item, checkedGroup, items, urgentAllowed));
      stringListElem.appendChild(checkedGroup);
    }
  }

  function renderListItem(item, parentElem, items, urgentAllowed) {
    // The item as the user sees it, and the list it belongs to
    const ref = { id: item.id, name: item.name, index: item._idx };
    const listId = currentListId;
    const li = document.createElement('li');
    li.style.display = 'flex';
    li.style.alignItems = 'center';
    li.style.gap = '0.5em';

    // Checkbox for 'checked'
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = !!item.checked;
    checkbox.style.marginRight = '0.5em';
    checkbox.onclick = async () => {
      await applyChange(listId, setChecked(ref, checkbox.checked));
    };
    li.appendChild(checkbox);

    // Name
    const span = document.createElement('span');
    span.textContent = item.name;
    li.appendChild(span);

    // Flash icon for 'urgent' (hidden when the list disables urgent items)
    let flashBtn = null;
    if (urgentAllowed) {
      flashBtn = document.createElement('button');
      flashBtn.setAttribute('aria-label', t('ariaToggleUrgent'));
      flashBtn.className = 'flash-btn';
      flashBtn.style.padding = '0 0.25em';
      flashBtn.innerHTML = `<span class="flash-icon ${item.urgent ? 'urgent' : 'not-urgent'}"></span>`;
      flashBtn.onclick = async () => {
        await applyChange(listId, setUrgent(ref, !item.urgent));
      };
    }

    // Item edition (rename/delete via dialog)
    const openEditor = () => {
      openEditItemDialog(item.name, {
        onRename: async (newName) => {
          await applyChange(listId, renameItem(ref, newName));
        },
        onDelete: async () => {
          await applyChange(listId, removeItem(ref));
        }
      });
    };

    // Edit trigger: an edit button or a long press on the item, depending on settings
    let btn = null;
    if (getItemEditMode() === 'longpress') {
      li.style.userSelect = 'none';
      li.oncontextmenu = (e) => e.preventDefault();
      addLongPressListener(li, openEditor, (e) => !e.target.closest('button, input'));
    } else {
      btn = document.createElement('button');
      btn.setAttribute('aria-label', t('ariaEditItem'));
      btn.style.marginLeft = '0.25em';
      btn.style.padding = '0 0.25em';
      btn.innerHTML = `<span class="edit-icon item-edit-icon"></span>`;
      btn.onclick = openEditor;
    }

    // Right-side button group
    const rightGroup = document.createElement('div');
    rightGroup.className = 'list-actions';
    if (flashBtn) rightGroup.appendChild(flashBtn);
    if (btn) rightGroup.appendChild(btn);
    li.appendChild(rightGroup);
    parentElem.appendChild(li);
  }
}