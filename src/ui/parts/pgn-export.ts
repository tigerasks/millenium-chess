import { pgnFilename } from '../../core/pgn';
import { showDialog, type DialogHandle, type DialogPlacement } from './dialogs';

const PGN_TYPE = 'application/x-chess-pgn';

/** FR-29: saves the PGN as a file download. */
export function downloadPgn(pgn: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([pgn], { type: PGN_TYPE }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

/** Export dialog: Download, plus Copy PGN (FR-29). */
export function showExportDialog(options: {
  host: HTMLElement;
  getPgn: () => string;
  /**
   * Settles when everything the PGN needs is available (the opening book for the ECO/Opening
   * tags); Download and Copy stay disabled until then.
   */
  ready?: Promise<unknown>;
  placement?: DialogPlacement;
  rotated?: boolean;
}): DialogHandle {
  const date = new Date();
  const filename = pgnFilename(date);
  let handle: DialogHandle | null = null;
  handle = showDialog({
    host: options.host,
    title: 'Export PGN',
    message: filename,
    className: 'dialog--export',
    placement: options.placement ?? 'center',
    rotated: options.rotated ?? false,
    onDismiss: () => {},
    actions: [
      {
        id: 'save-pgn',
        label: 'Download',
        primary: true,
        onSelect: () => {
          downloadPgn(options.getPgn(), filename);
        },
      },
      {
        id: 'copy-pgn',
        label: 'Copy PGN',
        onSelect: () => {
          void copyText(options.getPgn()).then((ok) => {
            const button = handle?.element.querySelector('[data-action="copy-pgn"]');
            if (button) button.textContent = ok ? 'Copied' : 'Copy failed';
          });
        },
      },
      { id: 'close', label: 'Close', onSelect: () => handle?.close() },
    ],
  });
  if (options.ready) {
    const buttons = ['save-pgn', 'copy-pgn']
      .map((id) => handle?.element.querySelector<HTMLButtonElement>(`[data-action="${id}"]`))
      .filter((b): b is HTMLButtonElement => b != null);
    for (const button of buttons) button.disabled = true;
    void options.ready.finally(() => {
      for (const button of buttons) button.disabled = false;
    });
  }
  return handle;
}
