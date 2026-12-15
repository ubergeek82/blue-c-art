// Contact sheet ("Commission a mural") and legal pages.
import { $, $$, icon, ICONS, toast } from './dom.js';

function wireSheet(dialog) {
  $$('[data-close]', dialog).forEach((b) => b.addEventListener('click', () => dialog.close()));
  // Clicking the dimmed backdrop (outside the sheet) closes it.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
}

function action(label, href, external = false) {
  const a = document.createElement('a');
  a.className = 'btn';
  a.href = href;
  a.textContent = label;
  if (external) { a.target = '_blank'; a.rel = 'noopener'; }
  return a;
}

function copyButton(value, what) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'icon-btn';
  b.setAttribute('aria-label', `Copy ${what}`);
  b.title = `Copy ${what}`;
  b.append(icon(...ICONS.copy));
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast(`${what} copied`);
    } catch {
      toast(value);
    }
  });
  return b;
}

export function setUpContact(contact) {
  const dialog = $('#contact-sheet');
  wireSheet(dialog);
  const person = contact.label.replace(/^contact\s+/i, '').trim();
  $('.sheet__lead', dialog).textContent =
    `${person ? `Talk to ${person}` : 'Get in touch'} about your wall, idea and location. Murals, portraits and custom artwork across Thailand.`;

  const rows = [
    contact.phone && { icon: ICONS.phone, label: 'Phone', value: contact.phone, actions: [action('Call', contact.tel)] },
    contact.line && {
      icon: ICONS.chat, label: 'LINE ID', value: contact.line,
      actions: [action('Add', `https://line.me/ti/p/~${encodeURIComponent(contact.line)}`, true), copyButton(contact.line, 'LINE ID')],
    },
    contact.email && {
      icon: ICONS.mail, label: 'Email', value: contact.email,
      actions: [action('Email', `mailto:${contact.email}?subject=${encodeURIComponent('Mural enquiry')}`), copyButton(contact.email, 'Email')],
    },
    contact.facebook && { icon: ICONS.images, label: 'More work', value: 'Facebook portfolio', actions: [action('Open', contact.facebook, true)] },
  ].filter(Boolean);

  $('.contact-list', dialog).replaceChildren(...rows.map((r) => {
    const li = document.createElement('li');
    li.className = 'contact-row';
    const badge = document.createElement('span');
    badge.className = 'contact-row__icon';
    badge.append(icon(...r.icon));
    const text = document.createElement('span');
    text.innerHTML = '<span class="contact-row__label"></span><br><span class="contact-row__value"></span>';
    text.firstElementChild.textContent = r.label;
    text.lastElementChild.textContent = r.value;
    const actions = document.createElement('span');
    actions.className = 'contact-row__actions';
    actions.append(...r.actions);
    li.append(badge, text, actions);
    return li;
  }));

  $$('[data-open-contact]').forEach((b) => b.addEventListener('click', () => dialog.showModal()));
}

/** Footer links that open the legal pages (their HTML comes from the site's own export). */
export function setUpLegal(pages, nav) {
  const dialog = $('#legal-sheet');
  wireSheet(dialog);
  nav.replaceChildren(...pages.map((page) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = page.title;
    b.addEventListener('click', () => {
      $('#legal-title', dialog).textContent = page.title;
      $('.legal-body', dialog).innerHTML = page.html;
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    return b;
  }));
}
