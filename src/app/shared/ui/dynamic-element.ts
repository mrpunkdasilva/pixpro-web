export function renderDynamicElement(
  host: HTMLElement,
  tag: string,
  className: string,
  current: HTMLElement | null,
): HTMLElement {
  if (current && current.tagName.toLowerCase() === tag) {
    current.className = className;
    return current;
  }

  const element = document.createElement(tag);
  element.className = className;

  if (current) {
    while (current.firstChild) {
      element.appendChild(current.firstChild);
    }
    current.replaceWith(element);
    return element;
  }

  while (host.firstChild) {
    element.appendChild(host.firstChild);
  }
  host.appendChild(element);

  return element;
}
