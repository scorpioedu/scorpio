/** Leave editing shortcuts, input methods, and open overlays in control of the keyboard. */
export function workspaceShortcut(event: KeyboardEvent, key: string) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    event.shiftKey ||
    event.altKey ||
    !(event.metaKey || event.ctrlKey) ||
    event.key.toLowerCase() !== key
  )
    return false;
  if (
    event.target instanceof Element &&
    event.target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="spinbutton"], [role="grid"]',
    )
  )
    return false;
  return !document.querySelector(
    '[aria-modal="true"]:not([aria-hidden="true"]), [role="dialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]',
  );
}
