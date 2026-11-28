(() => {
  const DATA_URL = 'data/wishes.json';
  const API_URL = '/api/wishes';
  // "+" und "Löschen" gibt es nur, wenn die Seite vom eigenen Rechner (lokaler Server) kommt.
  // Auf GitHub Pages ist die Liste nur zum Anschauen.
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const isSafeUrl = (url) => /^https?:\/\//i.test(url);
  const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

  const listEl = document.getElementById('wish-list');
  const statusEl = document.getElementById('status');
  const addBtn = document.getElementById('add-btn');
  const dialog = document.getElementById('add-dialog');
  const form = document.getElementById('add-form');
  const errorEl = document.getElementById('form-error');
  const submitBtn = form.querySelector('[type="submit"]');
  const imageInput = document.getElementById('image-input');
  const previewWrap = document.getElementById('preview-wrap');
  const previewImg = document.getElementById('preview');

  let wishes = [];
  let pendingImage = null; // Bild als Data-URL, wird beim Speichern mitgeschickt

  async function load() {
    try {
      const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      wishes = Array.isArray(data.wishes) ? data.wishes : [];
    } catch (err) {
      statusEl.textContent = 'Die Wunschliste konnte nicht geladen werden.';
      return;
    }
    render();
  }

  function render() {
    listEl.replaceChildren();
    if (wishes.length === 0) {
      statusEl.hidden = false;
      statusEl.textContent = isLocal
        ? 'Noch keine Wünsche. Drück oben rechts auf + um einen einzutragen.'
        : 'Noch keine Wünsche eingetragen.';
      return;
    }
    statusEl.hidden = true;
    listEl.append(...wishes.map(createCard));
  }

  function createCard(wish) {
    const li = document.createElement('li');
    li.className = 'card';

    if (wish.image) {
      const img = document.createElement('img');
      img.src = wish.image;
      img.alt = wish.name;
      img.loading = 'lazy';
      li.append(img);
    }

    const title = document.createElement('h3');
    title.textContent = wish.name;
    li.append(title);

    if (wish.description) {
      const desc = document.createElement('p');
      desc.className = 'desc';
      desc.textContent = wish.description;
      li.append(desc);
    }

    const footer = document.createElement('div');
    footer.className = 'card-footer';

    if (wish.link && isSafeUrl(wish.link)) {
      const link = document.createElement('a');
      link.className = 'link';
      link.href = wish.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Zum Geschenk →';
      footer.append(link);
    }

    if (isLocal) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'delete';
      del.textContent = 'Löschen';
      del.addEventListener('click', () => removeWish(wish));
      footer.append(del);
    }

    if (footer.childElementCount) li.append(footer);
    return li;
  }

  async function saveWish(wish) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(wish),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Speichern hat nicht funktioniert.');
    return data.wish;
  }

  async function removeWish(wish) {
    if (!confirm(`„${wish.name}“ wirklich von der Liste entfernen?`)) return;
    try {
      const res = await fetch(`${API_URL}/${encodeURIComponent(wish.id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      wishes = wishes.filter((w) => w.id !== wish.id);
      render();
    } catch {
      alert('Löschen hat nicht funktioniert.');
    }
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  // Bild verkleinern (max. 1200 px, JPEG), damit es schnell hochgeladen wird.
  function readImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Das Bild konnte nicht gelesen werden.'));
      };
      img.src = url;
    });
  }

  function clearImage() {
    pendingImage = null;
    imageInput.value = '';
    previewImg.removeAttribute('src');
    previewWrap.hidden = true;
  }

  imageInput.addEventListener('change', async () => {
    const file = imageInput.files[0];
    if (!file) return clearImage();
    if (file.size > MAX_SOURCE_BYTES) {
      clearImage();
      return showError('Das Bild ist zu groß (max. 15 MB).');
    }
    try {
      pendingImage = await readImage(file);
      previewImg.src = pendingImage;
      previewWrap.hidden = false;
      errorEl.hidden = true;
    } catch (err) {
      clearImage();
      showError(err.message);
    }
  });

  document.getElementById('remove-image').addEventListener('click', clearImage);

  addBtn.addEventListener('click', () => {
    form.reset();
    clearImage();
    errorEl.hidden = true;
    dialog.showModal();
    form.elements.name.focus();
  });

  dialog.querySelectorAll('[data-close]').forEach((btn) =>
    btn.addEventListener('click', () => dialog.close())
  );

  // Klick auf den abgedunkelten Hintergrund schließt den Dialog.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const wish = {
      name: String(data.get('name') || '').trim(),
      link: String(data.get('link') || '').trim(),
      description: String(data.get('description') || '').trim(),
      image: pendingImage || '',
    };

    if (!wish.name) return showError('Bitte gib einen Namen ein.');
    if (wish.link && !isSafeUrl(wish.link)) return showError('Der Link muss mit https:// beginnen.');

    submitBtn.disabled = true;
    try {
      const saved = await saveWish(wish);
      wishes.push(saved);
      render();
      dialog.close();
    } catch (err) {
      showError(err.message);
    } finally {
      submitBtn.disabled = false;
    }
  });

  if (isLocal) addBtn.hidden = false;
  load();
})();
