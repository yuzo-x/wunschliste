(() => {
  const DATA_URL = 'data/wishes.json';
  const API_URL = '/api/wishes';
  // "+", "Bearbeiten" und "Löschen" gibt es nur, wenn die Seite vom eigenen Rechner (lokaler Server) kommt.
  // Auf GitHub Pages ist die Liste nur zum Anschauen.
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const isSafeUrl = (url) => /^https?:\/\//i.test(url);
  const priceFormat = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
  const formatPrice = (value) => (typeof value === 'number' ? priceFormat.format(value) : 'Preis fehlt');

  // "29,99", "1.234,50" oder "29.99" -> Zahl; null bei ungültiger Eingabe
  function parsePrice(text) {
    let s = String(text).replace(/\s|€/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = Number(s);
    return Number.isFinite(n) && n > 0 && n <= 100000 ? Math.round(n * 100) / 100 : null;
  }
  const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

  const listEl = document.getElementById('wish-list');
  const statusEl = document.getElementById('status');
  const addBtn = document.getElementById('add-btn');
  const dialog = document.getElementById('add-dialog');
  const dialogTitle = document.getElementById('dialog-title');
  const form = document.getElementById('add-form');
  const errorEl = document.getElementById('form-error');
  const submitBtn = document.getElementById('submit-btn');
  const imageInput = document.getElementById('image-input');
  const previewWrap = document.getElementById('preview-wrap');
  const previewImg = document.getElementById('preview');

  let wishes = [];
  let editingId = null; // null = neuer Wunsch, sonst ID des bearbeiteten Wunsches
  // Bildstatus: undefined = unverändert, null = entfernt, String = neues Bild (Data-URL)
  let imageChange = undefined;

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

    const price = document.createElement('p');
    price.className = 'price';
    price.textContent = formatPrice(wish.price);
    li.append(title, price);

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
      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'delete';
      edit.textContent = 'Bearbeiten';
      edit.addEventListener('click', () => openDialog(wish));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'delete';
      del.textContent = 'Löschen';
      del.addEventListener('click', () => removeWish(wish));

      actions.append(edit, del);
      footer.append(actions);
    }

    if (footer.childElementCount) li.append(footer);
    return li;
  }

  async function sendWish(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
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

  function showPreview(src) {
    previewImg.src = src;
    previewWrap.hidden = false;
  }

  function clearImageInput() {
    imageInput.value = '';
  }

  // Öffnet den Dialog: ohne Wunsch für "neu", mit Wunsch zum Bearbeiten.
  function openDialog(wish = null) {
    form.reset();
    clearImageInput();
    errorEl.hidden = true;
    imageChange = undefined;
    previewWrap.hidden = true;

    if (wish) {
      editingId = wish.id;
      dialogTitle.textContent = 'Wunsch bearbeiten';
      submitBtn.textContent = 'Speichern';
      form.elements.name.value = wish.name;
      form.elements.link.value = wish.link || '';
      form.elements.description.value = wish.description || '';
      form.elements.price.value = typeof wish.price === 'number' ? priceFormat.format(wish.price) : '';
      if (wish.image) showPreview(wish.image);
    } else {
      editingId = null;
      dialogTitle.textContent = 'Neuer Wunsch';
      submitBtn.textContent = 'Hinzufügen';
    }
    dialog.showModal();
    form.elements.name.focus();
  }

  imageInput.addEventListener('change', async () => {
    const file = imageInput.files[0];
    if (!file) return;
    if (file.size > MAX_SOURCE_BYTES) {
      clearImageInput();
      return showError('Das Bild ist zu groß (max. 15 MB).');
    }
    try {
      imageChange = await readImage(file);
      showPreview(imageChange);
      errorEl.hidden = true;
    } catch (err) {
      clearImageInput();
      showError(err.message);
    }
  });

  document.getElementById('remove-image').addEventListener('click', () => {
    imageChange = null; // beim Speichern wird das Bild entfernt
    clearImageInput();
    previewImg.removeAttribute('src');
    previewWrap.hidden = true;
  });

  // Nach dem Verlassen des Preisfelds wird "29,99" automatisch zu "29,99 €" formatiert.
  form.elements.price.addEventListener('blur', () => {
    const price = parsePrice(form.elements.price.value);
    if (price !== null) form.elements.price.value = priceFormat.format(price);
  });

  addBtn.addEventListener('click', () => openDialog());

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
    const priceText = String(data.get('price') || '').trim();
    const fields = {
      name: String(data.get('name') || '').trim(),
      price: parsePrice(priceText),
      link: String(data.get('link') || '').trim(),
      description: String(data.get('description') || '').trim(),
    };

    if (!fields.name) return showError('Bitte gib einen Namen ein.');
    if (!priceText) return showError('Bitte gib einen Preis ein.');
    if (fields.price === null) return showError('Der Preis ist ungültig (z. B. 29,99).');
    if (fields.link && !isSafeUrl(fields.link)) return showError('Der Link muss mit https:// beginnen.');

    submitBtn.disabled = true;
    try {
      if (editingId) {
        // Bild nur mitschicken, wenn es geändert wurde (null = entfernen).
        const body = imageChange === undefined ? fields : { ...fields, image: imageChange };
        const updated = await sendWish('PUT', `${API_URL}/${encodeURIComponent(editingId)}`, body);
        wishes = wishes.map((w) => (w.id === editingId ? updated : w));
      } else {
        const created = await sendWish('POST', API_URL, { ...fields, image: typeof imageChange === 'string' ? imageChange : '' });
        wishes.push(created);
      }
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
