'use strict';

const search = document.querySelector('[data-search-index]');
if (search) {
  const input = search.querySelector('input');
  const results = search.querySelector('ul');
  const status = search.querySelector('[role=status]');
  let index;

  search.hidden = false;
  input.addEventListener('input', async () => {
    const query = input.value.trim().toLowerCase();
    results.replaceChildren();
    status.textContent = '';
    if (!query) return;

    try {
      index ??= fetch(search.dataset.searchIndex)
        .then((response) => {
          if (!response.ok) throw new Error('Index not available');
          return response.json();
        })
        .catch((error) => {
          index = undefined;
          throw error;
        });
      const entries = await index;
      if (query !== input.value.trim().toLowerCase()) return;

      const words = query.split(/\s+/);
      const matches = entries
        .filter((entry) => {
          const content = (entry.title + ' ' + entry.text).toLowerCase();
          return words.every((word) => content.includes(word));
        })
        .sort(
          (a, b) =>
            Number(b.title.toLowerCase().includes(query)) -
            Number(a.title.toLowerCase().includes(query))
        );
      status.textContent =
        matches.length === 0
          ? 'No guides match.'
          : matches.length + (matches.length === 1 ? ' guide found.' : ' guides found.');

      for (const entry of matches.slice(0, 10)) {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = entry.url;
        link.textContent = entry.title;
        item.append(link);
        results.append(item);
      }
    } catch {
      if (query === input.value.trim().toLowerCase())
        status.textContent = 'Search is unavailable. Use the guide links below.';
    }
  });
}
