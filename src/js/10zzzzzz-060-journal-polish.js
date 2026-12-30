// Layout-only enhancement. Move existing controls instead of replacing their
// listeners or creating a second editor, history, draft, or source of truth.
(() => {
  const notebook = document.getElementById('sparkJournal');
  if (!notebook || notebook.querySelector('.journal-writing-pane')) return;
  const header = notebook.querySelector('.spark-dialog-top');
  const heading = notebook.querySelector('.journal-heading');
  const form = notebook.querySelector('#journalForm');
  const status = notebook.querySelector('#journalStatus');
  const privacy = notebook.querySelector('#journalPrivacy');
  const fieldLabel = notebook.querySelector('label[for="journalText"]');
  const help = heading?.querySelector('[data-support]');
  const close = notebook.querySelector('#journalClose');
  const archive = notebook.querySelector('.journal-archive');
  if (!header || !heading || !form || !privacy || !fieldLabel || !help || !close || !status || !archive) return;

  // A local, unencrypted notebook must not promise privacy from people
  // with access to the same browser profile. Put this before the editor.
  header.querySelector('.spark-toolkit-kicker').textContent = 'Notebook';
  header.insertBefore(help,close);
  privacy.textContent = 'Notes stay unencrypted in this browser, not online. Anyone using this browser profile can read them. Clear drafts on shared devices. Password-protect full backups in Settings.';
  form.insertBefore(privacy,fieldLabel);

  const writing = document.createElement('div');
  writing.className = 'journal-writing-pane';
  notebook.insertBefore(writing,heading);
  writing.append(heading,form,status);

  const exportControl = archive.querySelector('#journalExport');
  if (exportControl) {
    exportControl.textContent = 'Export all saved notes';
    const note = document.createElement('p');
    note.className = 'journal-export-note';
    note.id = 'journalExportNote';
    note.textContent = 'Unencrypted file, including every date.';
    exportControl.setAttribute('aria-describedby',note.id);
    exportControl.insertAdjacentElement('afterend',note);
  }
})();
