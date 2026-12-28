// A change in result membership is not a camera navigation request.
export function shouldFitResults(intent) {
  return ['region', 'keyword', 'nationwide', 'location', 'selection'].includes(intent);
}

export function updateResultView(intent, cancel, navigate) {
  cancel();
  if (!shouldFitResults(intent)) return false;
  navigate();
  return true;
}

// Existing controls keep their own click handlers and accessible names.
export function mountDiscoveryControls(root, {search, filter, submit, heading, count, share} = {}) {
  const find = selector => selector && root.querySelector(selector);
  for (const [selector, role] of [[search,'search'], [filter,'filter'], [submit,'submit'], [heading,'heading']]) {
    const el = find(selector);
    if (el) el.dataset.hnDiscovery = role;
  }
  const output = find(count);
  if (!output) return;
  output.setAttribute('aria-live','polite');
  if (!share || output.parentElement.querySelector('[data-hn-discovery="share"]')) return;
  const button = output.ownerDocument.createElement('button');
  button.type = 'button';
  button.dataset.hnDiscovery = 'share';
  button.textContent = '공유';
  button.setAttribute('aria-label','현재 지도 공유');
  button.addEventListener('click',share);
  output.after(button);
}
