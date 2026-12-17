import { randomUUID } from 'node:crypto';
import * as vscode from 'vscode';
import { normalizeUrl } from './model';

type LinkFields = { alias: string; url: string };

export function showLinkEditor(link: LinkFields, save: (link: LinkFields) => Promise<void>): void {
  const panel = vscode.window.createWebviewPanel('projectBookmarks.editLink', 'Edit Link Bookmark', vscode.ViewColumn.Active, {
    enableScripts: true,
    localResourceRoots: [],
  });
  let saving = false;
  let disposed = false;
  const messages = panel.webview.onDidReceiveMessage(async (input: { type?: unknown; alias?: unknown; url?: unknown } | undefined) => {
    if (saving) return;
    if (input?.type === 'cancel') {
      panel.dispose();
      return;
    }
    if (input?.type !== 'save' || typeof input.alias !== 'string' || typeof input.url !== 'string') return;

    saving = true;
    try {
      await save({ alias: input.alias, url: normalizeUrl(input.url) });
      panel.dispose();
    } catch (error) {
      if (!disposed) void panel.webview.postMessage({ error: error instanceof Error ? error.message : String(error) });
    } finally {
      saving = false;
    }
  });
  panel.onDidDispose(() => {
    disposed = true;
    messages.dispose();
  });
  panel.webview.html = editorHtml(link);
}

function escapeAttribute(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

function editorHtml(link: LinkFields): string {
  const nonce = randomUUID();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Edit Link Bookmark</title>
  <style nonce="${nonce}">
    body { margin: 0; padding: 28px clamp(16px, 5vw, 48px); }
    form { max-width: 500px; }
    fieldset { display: grid; gap: 16px; min-width: 0; margin: 0; padding: 0; border: 0; }
    label { display: block; margin-bottom: 5px; font-weight: 600; }
    input {
      box-sizing: border-box;
      width: 100%;
      padding: 6px 8px;
      color: var(--vscode-input-foreground);
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, transparent);
      font: inherit;
    }
    #label-hint { margin: 5px 0 0; color: var(--vscode-descriptionForeground); }
    .actions { display: flex; gap: 8px; }
    button {
      padding: 5px 14px;
      border: 1px solid var(--vscode-button-border, transparent);
      border-radius: 2px;
      font: inherit;
      cursor: pointer;
      color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
    }
    button:hover { background: var(--vscode-button-hoverBackground); }
    #cancel { color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
    #cancel:hover { background: var(--vscode-button-secondaryHoverBackground); }
    input:focus, button:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
    #error { margin: 0; color: var(--vscode-errorForeground); }
    #error:not(:empty) { margin-top: 12px; }
  </style>
</head>
<body>
  <main>
    <form aria-label="Edit Link Bookmark">
      <fieldset id="fields">
        <div>
          <label for="alias">Label</label>
          <input id="alias" name="alias" type="text" value="${escapeAttribute(link.alias)}" aria-describedby="label-hint" autofocus>
          <p id="label-hint">Leave blank to display the URL.</p>
        </div>
        <div>
          <label for="url">URL</label>
          <input id="url" name="url" type="url" value="${escapeAttribute(link.url)}" spellcheck="false" required>
        </div>
        <div class="actions">
          <button type="submit" id="save" aria-keyshortcuts="Control+S Meta+S">Save</button>
          <button type="button" id="cancel">Cancel</button>
        </div>
      </fieldset>
      <p id="error" role="alert"></p>
    </form>
  </main>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const form = document.querySelector('form');
    const alias = document.getElementById('alias');
    const url = document.getElementById('url');
    const fields = document.getElementById('fields');
    const error = document.getElementById('error');
    const draft = vscode.getState();
    if (draft) {
      alias.value = draft.alias;
      url.value = draft.url;
    }
    form.addEventListener('input', () => {
      error.textContent = '';
      vscode.setState({ alias: alias.value, url: url.value });
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      error.textContent = '';
      fields.disabled = true;
      vscode.postMessage({ type: 'save', alias: alias.value, url: url.value });
    });
    document.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.isComposing || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      // Handle Save before the webview forwards the keystroke to VS Code.
      event.stopPropagation();
      if (!event.repeat && !fields.disabled) form.requestSubmit();
    });
    document.getElementById('cancel').addEventListener('click', () => vscode.postMessage({ type: 'cancel' }));
    window.addEventListener('message', event => {
      if (typeof event.data?.error !== 'string') return;
      error.textContent = event.data.error;
      fields.disabled = false;
      document.getElementById('save').focus();
    });
  </script>
</body>
</html>`;
}
