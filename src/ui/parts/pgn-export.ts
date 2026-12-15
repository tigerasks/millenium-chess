import { pgnFilename } from '../../core/pgn';
import { showDialog, type DialogHandle, type DialogPlacement } from './dialogs';

const PGN_TYPE = 'application/x-chess-pgn';

function pgnFile(pgn: string, filename: string): File {
  return new File([pgn], filename, { type: PGN_TYPE });
}

/** True when the browser can hand files to the device share sheet (Web Share API). */
export function canShareFiles(): boolean {
  try {
    const probe = pgnFile('', 'probe.pgn');
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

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

/** FR-29: share sheet where supported, otherwise a download. */
export async function deliverPgn(pgn: string, filename: string): Promise<void> {
  if (canShareFiles()) {
    try {
      await navigator.share({ files: [pgnFile(pgn, filename)], title: filename });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  downloadPgn(pgn, filename);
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

/** Export dialog: Share or Download, plus Copy PGN (FR-29). */
export function showExportDialog(options: {
  host: HTMLElement;
  getPgn: () => string;
  /**
   * Settles when everything the PGN needs is available (the opening book for the ECO/Opening
   * tags); Share/Download and Copy stay disabled until then.
   */
  ready?: Promise<unknown>;
  placement?: DialogPlacement;
  rotated?: boolean;
}): DialogHandle {
  const date = new Date();
  const filename = pgnFilename(date);
  const share = canShareFiles();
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
        label: share ? 'Share' : 'Download',
        primary: true,
        onSelect: () => {
          void deliverPgn(options.getPgn(), filename);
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
