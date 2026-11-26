const t = (key, fallback) => chrome.i18n.getMessage(key) || fallback;

document.documentElement.lang = chrome.i18n.getUILanguage();
for (const element of document.querySelectorAll('[data-i18n]')) {
  element.textContent = t(element.dataset.i18n, element.textContent);
}

const enabledBox = document.getElementById('enabled');
const statusText = document.getElementById('status');
const servicesCard = document.getElementById('services');
const optionBoxes = [...document.querySelectorAll('[data-option]')];

let settings = mergeSettings();
const access = {};
const rows = {};

for (const service of SERVICES) {
  const row = document.createElement('label');
  row.className = 'row';

  const name = document.createElement('span');
  name.textContent = service.name;
  const note = document.createElement('small');
  note.className = 'warning';
  note.textContent = t('noAccess', 'no access — switch on to allow');
  name.append(note);

  const toggle = document.createElement('span');
  toggle.className = 'switch';
  const box = document.createElement('input');
  box.type = 'checkbox';
  toggle.append(box, document.createElement('i'));

  row.append(name, toggle);
  servicesCard.append(row);
  rows[service.id] = { box, note };

  box.addEventListener('change', () => {
    if (box.checked && !access[service.id]) {
      const request = chrome.permissions.request({ origins: [service.site] });
      settings.services[service.id] = true;
      chrome.storage.local.set({ settings });
      request.then(granted => {
        access[service.id] = granted;
        render();
      }).catch(() => render());
      return;
    }
    settings.services[service.id] = box.checked;
    save();
  });
}

function render() {
  enabledBox.checked = settings.enabled;
  document.body.classList.toggle('off', !settings.enabled);
  statusText.textContent = settings.enabled
    ? t('statusOn', 'Discord status is on')
    : t('statusOff', 'Discord status is off');
  for (const service of SERVICES) {
    const { box, note } = rows[service.id];
    const allowed = access[service.id] !== false;
    box.checked = settings.services[service.id] && allowed;
    note.hidden = allowed;
  }
  for (const box of optionBoxes) box.checked = settings[box.dataset.option];
}

function save() {
  chrome.storage.local.set({ settings });
  render();
}

enabledBox.addEventListener('change', () => {
  settings.enabled = enabledBox.checked;
  save();
});

for (const box of optionBoxes) {
  box.addEventListener('change', () => {
    settings[box.dataset.option] = box.checked;
    save();
  });
}

async function checkAccess() {
  for (const service of SERVICES) {
    try {
      access[service.id] = await chrome.permissions.contains({ origins: [service.site] });
    } catch {
      access[service.id] = true;
    }
  }
  render();
}

chrome.storage.local.get('settings', data => {
  settings = mergeSettings(data && data.settings);
  render();
  checkAccess();
});

render();
