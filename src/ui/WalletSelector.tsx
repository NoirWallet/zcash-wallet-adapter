// Keep the selector's CSS in the same module graph as its first render.
import '../../styles.css';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
} from 'react';
import QRCode from 'qrcode';

import {
  WalletReadyState,
  type ZcashWalletAdapter,
} from '../core/index.js';
import { useWallet } from '../react/index.js';

export type WalletSelectorTheme = 'light' | 'dark';

export interface WalletSelectorLabels {
  selectWallet: string;
  changeWallet: string;
  dialogTitle: string;
  dialogDescription: string;
  close: string;
  installed: string;
  connected: string;
  notDetected: string;
  error: string;
  connecting: string;
  installing: string;
  empty: string;
  pairingTitle: string;
  pairingDescription: string;
  pairingQrCode: string;
  pairingError: string;
  copyLink: string;
  copied: string;
  /** @deprecated The pairing dialog no longer renders an open-wallet link. */
  openWallet: string;
}

const defaultLabels: WalletSelectorLabels = {
  selectWallet: 'Select wallet',
  changeWallet: 'Change wallet',
  dialogTitle: 'Choose a Zcash wallet',
  dialogDescription: 'Select a wallet to connect to this application',
  close: 'Close',
  installed: 'Installed',
  connected: 'Connected',
  notDetected: 'Not detected',
  error: 'Retry',
  connecting: 'Connecting…',
  installing: 'Install',
  empty: 'No wallets available',
  pairingTitle: 'Connect a Zcash wallet',
  pairingDescription: 'Scan this code with the mobile wallet.',
  pairingQrCode: 'Zcash wallet pairing QR code',
  pairingError: 'Unable to prepare the wallet pairing link',
  copyLink: 'Copy link',
  copied: 'Copied',
  openWallet: 'Open wallet',
};

export interface WalletSelectorButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'onClick'> {
  onClick: () => void;
  adapter?: ZcashWalletAdapter | null;
  labels?: Partial<WalletSelectorLabels>;
  /**
   * Visual color mode.
   *
   * @default "light"
   */
  theme?: WalletSelectorTheme;
}

export function WalletSelectorButton({
  onClick,
  adapter,
  labels: labelOverrides,
  theme = 'light',
  className,
  ...buttonProps
}: WalletSelectorButtonProps) {
  const labels = { ...defaultLabels, ...labelOverrides };

  return (
    <button
      type="button"
      {...buttonProps}
      data-nzwa-theme={theme}
      className={joinClassNames('nzwa-selector-button', className)}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      {adapter ? (
        <>
          <img className="nzwa-selector-button__icon" src={adapter.icon} alt="" />
          <span className="nzwa-selector-button__name">{adapter.displayName}</span>
          <span className="nzwa-selector-button__action">{labels.changeWallet}</span>
        </>
      ) : (
        <>
          <span className="nzwa-selector-button__mark" aria-hidden="true">
            ⓩ
          </span>
          <span>{labels.selectWallet}</span>
        </>
      )}
      <ChevronIcon />
    </button>
  );
}

export interface WalletSelectorModalProps {
  open: boolean;
  onClose: () => void;
  /**
   * Override the default connection action. Forward the signal to connect
   * when the callback starts a connection, and skip notifications if canceled.
   */
  onSelect?: (adapter: ZcashWalletAdapter, signal: AbortSignal) => void | Promise<void>;
  labels?: Partial<WalletSelectorLabels>;
  className?: string;
  /**
   * Visual color mode.
   *
   * @default "light"
   */
  theme?: WalletSelectorTheme;
}

export function WalletSelectorModal({
  open,
  onClose,
  onSelect,
  labels: labelOverrides,
  className,
  theme = 'light',
}: WalletSelectorModalProps) {
  const labels = { ...defaultLabels, ...labelOverrides };
  const { adapters, currentAdapter, connect } = useWallet();
  const [connectingName, setConnectingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pairingUri, setPairingUri] = useState<string | null>(null);
  const [pairingCopied, setPairingCopied] = useState(false);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeSelection = useRef<{
    adapter: ZcashWalletAdapter;
    controller: AbortController;
    usesCustomSelection: boolean;
  } | null>(null);

  const cancelSelection = useCallback((): void => {
    const selection = activeSelection.current;
    activeSelection.current = null;
    selection?.controller.abort();
    // Existing callbacks may call connect(adapter.name) without forwarding a signal.
    if (selection?.usesCustomSelection) selection.adapter.cancelConnect?.();
  }, []);

  const resetSelection = useCallback((): void => {
    cancelSelection();
    setConnectingName(null);
    setPairingUri(null);
    setPairingCopied(false);
    setPairingError(null);
  }, [cancelSelection]);

  const closeModal = useCallback((): void => {
    resetSelection();
    onClose();
  }, [onClose, resetSelection]);

  useEffect(() => {
    const subscriptions = adapters.map((adapter) => {
      const handleDisplayUri = (uri: string): void => {
        if (activeSelection.current?.adapter !== adapter) return;
        setPairingUri(uri);
        setPairingCopied(false);
        setPairingError(null);
      };
      adapter.on('displayUri', handleDisplayUri);
      return () => adapter.off('displayUri', handleDisplayUri);
    });
    return () => {
      for (const unsubscribe of subscriptions) unsubscribe();
    };
  }, [adapters]);

  useEffect(() => {
    if (!open) resetSelection();
    return cancelSelection;
  }, [cancelSelection, open, resetSelection]);

  useEffect(() => {
    if (!pairingUri || !qrCanvasRef.current) return;

    let active = true;
    void QRCode.toCanvas(qrCanvasRef.current, pairingUri, {
      width: 248,
      margin: 2,
      color: {
        dark: '#171717',
        light: '#ffffff',
      },
    }).catch(() => {
      if (active) setPairingError(labels.pairingError);
    });
    return () => {
      active = false;
    };
  }, [labels.pairingError, pairingUri]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [closeModal, open]);

  if (!open) return null;

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget) closeModal();
  };

  const handleSelect = async (adapter: ZcashWalletAdapter): Promise<void> => {
    if (activeSelection.current) return;
    const selection = { adapter, controller: new AbortController(), usesCustomSelection: Boolean(onSelect) };
    activeSelection.current = selection;
    setConnectingName(adapter.name);
    setError(null);
    setPairingUri(null);
    try {
      if (onSelect) {
        await onSelect(adapter, selection.controller.signal);
      } else {
        await connect(adapter.name, selection.controller.signal);
      }
      if (activeSelection.current !== selection) return;
      activeSelection.current = null;
      closeModal();
    } catch (selectionError) {
      if (activeSelection.current !== selection) return;
      setPairingUri(null);
      setError(
        selectionError instanceof Error
          ? selectionError.message
          : 'Unable to connect to the selected wallet',
      );
    } finally {
      if (activeSelection.current === selection) {
        activeSelection.current = null;
        setConnectingName(null);
      }
    }
  };

  return (
    <div
      className="nzwa-modal-backdrop"
      data-nzwa-theme={theme}
      onMouseDown={handleBackdropClick}
      role="presentation"
    >
      <section
        className={joinClassNames('nzwa-modal', className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <header className="nzwa-modal__header">
          <div>
            <h2 id={titleId} className="nzwa-modal__title">
              {pairingUri ? labels.pairingTitle : labels.dialogTitle}
            </h2>
            <p
              id={descriptionId}
              className={
                pairingUri
                  ? 'nzwa-pairing__description'
                  : 'nzwa-modal__description'
              }
            >
              {pairingUri
                ? labels.pairingDescription
                : labels.dialogDescription}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="nzwa-modal__close"
            aria-label={labels.close}
            onClick={closeModal}
          >
            <CloseIcon />
          </button>
        </header>

        {pairingUri ? (
          <div className="nzwa-pairing">
            <div className="nzwa-pairing__qr-frame">
              <canvas
                ref={qrCanvasRef}
                className={
                  pairingError
                    ? 'nzwa-pairing__qr--hidden'
                    : 'nzwa-pairing__qr'
                }
                aria-label={labels.pairingQrCode}
              />
              {pairingError && (
                <p className="nzwa-pairing__error" role="alert">
                  {pairingError}
                </p>
              )}
            </div>
            <div className="nzwa-pairing__actions">
              <button
                type="button"
                className="nzwa-pairing__button"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(pairingUri)
                    .then(() => setPairingCopied(true))
                    .catch(() => setPairingCopied(false));
                }}
              >
                {pairingCopied ? labels.copied : labels.copyLink}
              </button>
            </div>
          </div>
        ) : (
          <div className="nzwa-wallet-list">
            {adapters.length === 0 ? (
              <p className="nzwa-wallet-list__empty">{labels.empty}</p>
            ) : (
              adapters.map((adapter) => {
                const selected = currentAdapter?.name === adapter.name;
                const connecting = connectingName === adapter.name;

                return (
                  <div className="nzwa-wallet-row" key={adapter.name}>
                    <button
                      type="button"
                      className="nzwa-wallet-row__select"
                      disabled={connectingName !== null}
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => void handleSelect(adapter)}
                    >
                      <img className="nzwa-wallet-row__icon" src={adapter.icon} alt="" />
                      <span className="nzwa-wallet-row__content">
                        <strong className="nzwa-wallet-row__name">
                          {adapter.displayName}
                        </strong>
                        <span
                          className={`nzwa-wallet-row__status nzwa-wallet-row__status--${statusTone(
                            adapter.readyState,
                            selected,
                          )}`}
                        >
                          {connecting
                            ? labels.connecting
                            : getStatusLabel(adapter.readyState, selected, labels)}
                        </span>
                      </span>
                      {connecting && <SpinnerIcon />}
                    </button>

                    {adapter.readyState === WalletReadyState.NotDetected && (
                      <a
                        className="nzwa-wallet-row__install"
                        href={adapter.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {labels.installing}
                      </a>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {!pairingUri && error && (
          <p className="nzwa-modal__error" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

export interface WalletSelectorProps {
  labels?: Partial<WalletSelectorLabels>;
  onSelect?: WalletSelectorModalProps['onSelect'];
  className?: string;
  modalClassName?: string;
  disabled?: boolean;
  /**
   * Visual color mode.
   *
   * @default "light"
   */
  theme?: WalletSelectorTheme;
}

/**
 * Ready-to-use wallet chooser. It intentionally exposes wallet identity only:
 * no account, address, balance, copy, or disconnect UI is rendered.
 */
export function WalletSelector({
  labels,
  onSelect,
  className,
  modalClassName,
  disabled,
  theme = 'light',
}: WalletSelectorProps) {
  const { currentAdapter } = useWallet();
  const [open, setOpen] = useState(false);

  return (
    <>
      <WalletSelectorButton
        adapter={currentAdapter}
        onClick={() => setOpen(true)}
        theme={theme}
        {...(labels ? { labels } : {})}
        {...(className ? { className } : {})}
        {...(disabled !== undefined ? { disabled } : {})}
      />
      <WalletSelectorModal
        open={open}
        onClose={() => setOpen(false)}
        theme={theme}
        {...(onSelect ? { onSelect } : {})}
        {...(labels ? { labels } : {})}
        {...(modalClassName ? { className: modalClassName } : {})}
      />
    </>
  );
}

function getStatusLabel(
  readyState: WalletReadyState,
  selected: boolean,
  labels: WalletSelectorLabels,
): string {
  if (selected) return labels.connected;
  if (readyState === WalletReadyState.Installed) return labels.installed;
  if (readyState === WalletReadyState.Connected) return labels.connected;
  if (readyState === WalletReadyState.Error) return labels.error;
  return labels.notDetected;
}

function statusTone(readyState: WalletReadyState, selected: boolean): string {
  if (selected || readyState === WalletReadyState.Connected) return 'connected';
  if (readyState === WalletReadyState.Installed) return 'installed';
  if (readyState === WalletReadyState.Error) return 'error';
  return 'missing';
}

function joinClassNames(...classNames: Array<string | undefined>): string {
  return classNames.filter(Boolean).join(' ');
}

function ChevronIcon() {
  return (
    <svg className="nzwa-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m6.5 8 3.5 3.5L13.5 8" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg className="nzwa-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m5 5 10 10M15 5 5 15" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="nzwa-spinner" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
    </svg>
  );
}
