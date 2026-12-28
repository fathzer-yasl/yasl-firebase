/**
 * Changes applied to the items of a list.
 *
 * Each function returns a "change": a pure function which receives the items as
 * currently stored in the database (not as displayed, someone else may have
 * modified them meanwhile) and returns:
 *  - { items } the new items to store,
 *  - { conflict } a translation key when the change can't be applied,
 *  - {} when there is nothing to do.
 * A change can be run several times by the database, so it must have no side effect.
 *
 * An item is targeted by a reference {id, name, index} describing it as the user
 * saw it. Items created before ids were introduced have no id until the first
 * modification of their list: they are targeted by their name.
 */

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

const withIds = items => items.map(item => item.id ? item : { ...item, id: newId() });

function findIndex(items, ref) {
  if (ref.id) return items.findIndex(item => item.id === ref.id);
  if (items[ref.index]?.name === ref.name) return ref.index;
  return items.findIndex(item => item.name === ref.name);
}

function updateItem(ref, updater) {
  return items => {
    const index = findIndex(items, ref);
    if (index < 0) return { conflict: 'conflictItemGone' };
    const { item, conflict } = updater(items[index]);
    if (conflict) return { conflict };
    return { items: withIds(items.map((it, i) => i === index ? item : it)) };
  };
}

export function addItem(name) {
  const item = { id: newId(), name, checked: false, urgent: false };
  return items => ({ items: withIds([...items, item]) });
}

export function setChecked(ref, checked) {
  // A checked item is no longer urgent
  return updateItem(ref, it => ({ item: { ...it, checked, urgent: checked ? false : it.urgent } }));
}

export function setUrgent(ref, urgent) {
  return updateItem(ref, it => ({ item: { ...it, urgent, checked: false } }));
}

export function renameItem(ref, newName) {
  return updateItem(ref, it => it.name === ref.name || it.name === newName
    ? { item: { ...it, name: newName } }
    : { conflict: 'conflictItemRenamed' });
}

/** Deletion wins over concurrent modifications. */
export function removeItem(ref) {
  return items => {
    const index = findIndex(items, ref);
    // Without id, a missing name may also mean the item was renamed: tell the user
    if (index < 0) return ref.id ? {} : { conflict: 'conflictItemGone' };
    return { items: withIds(items.filter((_, i) => i !== index)) };
  };
}
