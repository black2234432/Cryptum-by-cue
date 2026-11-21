"use client";

import { useEffect, useRef, useState } from "react";
import { getAddress, isAddress, toHex } from "viem";
import { AlertTriangle, ChevronDown, ShieldCheck, Wallet, X } from "lucide-react";
import { POLYGON_CHAIN_HEX, POLYGON_CHAIN_ID } from "@/lib/polygon";
import { useSounds } from "./SoundProvider";

type InjectedProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
  isMetaMask?: boolean;
  isZerion?: boolean;
  isCoinbaseWallet?: boolean;
  isRabby?: boolean;
  isBraveWallet?: boolean;
  name?: string;
};

type ProviderChoice = { id: string; name: string; provider: InjectedProvider };
type ProviderAnnouncement = {
  info?: { uuid?: string; name?: string; rdns?: string };
  provider?: InjectedProvider;
};

declare global {
  interface Window {
    ethereum?: InjectedProvider & { providers?: InjectedProvider[] };
  }
}

function shortAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function isWalletAddress(value: unknown): value is string {
  return typeof value === "string" && isAddress(value, { strict: false });
}

function providerDisplayName(provider: InjectedProvider, index: number, announcedName?: string) {
  if (announcedName) return announcedName;
  if (provider.isMetaMask) return "MetaMask";
  if (provider.isZerion) return "Zerion";
  if (provider.isCoinbaseWallet) return "Coinbase Wallet";
  if (provider.isRabby) return "Rabby";
  if (provider.isBraveWallet) return "Brave Wallet";
  return provider.name || `Wallet injecté ${index + 1}`;
}

async function discoverProviders(): Promise<ProviderChoice[]> {
  if (typeof window === "undefined") return [];
  const choices: ProviderChoice[] = [];
  const addProvider = (provider: InjectedProvider | undefined, announcedName?: string, uuid?: string) => {
    if (!provider || typeof provider.request !== "function" || choices.some((choice) => choice.provider === provider)) return;
    const name = providerDisplayName(provider, choices.length, announcedName);
    choices.push({ id: uuid || `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${choices.length}`, name, provider });
  };

  const announce = (event: Event) => {
    const detail = (event as CustomEvent<ProviderAnnouncement>).detail;
    if (detail?.provider) addProvider(detail.provider, detail.info?.name, detail.info?.uuid);
  };

  window.addEventListener("eip6963:announceProvider", announce);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  await new Promise((resolve) => window.setTimeout(resolve, 200));
  window.removeEventListener("eip6963:announceProvider", announce);
  const root = window.ethereum;
  const injected = root?.providers?.length ? root.providers : root ? [root] : [];
  injected.forEach((provider) => addProvider(provider));
  return choices;
}

function numericChainId(value: unknown) {
  if (typeof value !== "string") return null;
  const parsed = value.startsWith("0x") ? Number.parseInt(value, 16) : Number.parseInt(value, 10);
  return Number.isInteger(parsed) ? parsed : null;
}

function providerErrorCode(cause: unknown) {
  return typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "number" ? cause.code : null;
}

async function switchProviderToPolygon(provider: InjectedProvider): Promise<number> {
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: POLYGON_CHAIN_HEX }] });
  } catch (cause) {
    if (providerErrorCode(cause) !== 4902) throw cause;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{
        chainId: POLYGON_CHAIN_HEX,
        chainName: "Polygon",
        nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 },
        rpcUrls: ["https://polygon-rpc.com"],
        blockExplorerUrls: ["https://polygonscan.com"],
      }],
    });
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: POLYGON_CHAIN_HEX }] });
  }
  const chainId = numericChainId(await provider.request({ method: "eth_chainId" }));
  if (chainId !== POLYGON_CHAIN_ID) throw new Error("Le wallet doit être connecté au réseau Polygon pour signer ce message.");
  return chainId;
}

export function WalletGate() {
  const { playWallet } = useSounds();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<ProviderChoice[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [activeProvider, setActiveProvider] = useState<InjectedProvider | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [pendingSign, setPendingSign] = useState<{ provider: InjectedProvider; address: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) return;
        const result: unknown = await response.json();
        if (typeof result !== "object" || result === null) return;
        const session = result as { authenticated?: unknown; address?: unknown; chainId?: unknown };
        if (session.authenticated === true && isWalletAddress(session.address) && !cancelled) {
          setAddress(getAddress(session.address));
          setChainId(typeof session.chainId === "number" ? session.chainId : POLYGON_CHAIN_ID);
          setAuthenticated(true);
        }
      })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setSessionLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setDiscovering(true);
    void discoverProviders().then((found) => {
      if (!cancelled) setChoices(found);
    }).finally(() => {
      if (!cancelled) setDiscovering(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!choices.length || !authenticated || !address || activeProvider) return;
    let cancelled = false;
    void Promise.all(choices.map(async (choice) => {
      try {
        const [accountResult, chainResult] = await Promise.all([
          choice.provider.request({ method: "eth_accounts" }),
          choice.provider.request({ method: "eth_chainId" }),
        ]);
        const accounts = Array.isArray(accountResult) ? accountResult.filter(isWalletAddress) : [];
        const matchingAccount = accounts.find((account) => account.toLowerCase() === address.toLowerCase());
        return matchingAccount ? { provider: choice.provider, chainId: numericChainId(chainResult) } : null;
      } catch {
        return null;
      }
    })).then((connections) => {
      const matching = connections.find((item) => item !== null);
      if (!cancelled && matching) {
        setActiveProvider(matching.provider);
        setChainId(matching.chainId);
      }
    });
    return () => { cancelled = true; };
  }, [choices, authenticated, address, activeProvider]);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href]')?.focus();
    });
    function handleDialogKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", handleDialogKey);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleDialogKey);
      window.requestAnimationFrame(() => returnFocusRef.current?.focus());
    };
  }, [open]);

  useEffect(() => {
    if (!activeProvider) return;
    const accountsChanged = (...args: unknown[]) => {
      const accounts = Array.isArray(args[0]) ? args[0].filter(isWalletAddress) : [];
      if (!accounts[0] || !address || accounts[0].toLowerCase() !== address.toLowerCase()) void disconnectWallet();
    };
    const chainChanged = (...args: unknown[]) => setChainId(numericChainId(args[0]));
    const disconnected = () => { void disconnectWallet(); };
    activeProvider.on?.("accountsChanged", accountsChanged);
    activeProvider.on?.("chainChanged", chainChanged);
    activeProvider.on?.("disconnect", disconnected);
    return () => {
      activeProvider.removeListener?.("accountsChanged", accountsChanged);
      activeProvider.removeListener?.("chainChanged", chainChanged);
      activeProvider.removeListener?.("disconnect", disconnected);
    };
  }, [activeProvider, address]);

  const connected = Boolean(authenticated && address);
  const connectedToPolygon = chainId === POLYGON_CHAIN_ID;

  async function openWalletPicker() {
    setError("");
    setPendingSign(null);
    setOpen(true);
    setDiscovering(true);
    try {
      setChoices(await discoverProviders());
    } finally {
      setDiscovering(false);
    }
  }

  async function connectWallet(choice: ProviderChoice) {
    setBusy(true);
    setError("");
    setPendingSign(null);
    try {
      const accountResult = await choice.provider.request({ method: "eth_requestAccounts" });
      const accounts = Array.isArray(accountResult) ? accountResult.filter(isWalletAddress) : [];
      if (!accounts[0]) throw new Error("Le wallet n’a retourné aucune adresse EVM valide.");
      const walletAddress = getAddress(accounts[0]);
      const currentChainId = numericChainId(await choice.provider.request({ method: "eth_chainId" }));
      const signedChainId = currentChainId === POLYGON_CHAIN_ID ? currentChainId : await switchProviderToPolygon(choice.provider);
      setChainId(signedChainId);

      const challengeResponse = await fetch("/api/auth/siwe/challenge", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: walletAddress }),
      });
      const challenge: unknown = await challengeResponse.json().catch(() => null);
      if (!challengeResponse.ok) {
        const message = typeof challenge === "object" && challenge !== null && "message" in challenge && typeof challenge.message === "string" ? challenge.message : "Le serveur n’a pas pu préparer le message de connexion.";
        throw new Error(message);
      }
      const siweMessage = typeof challenge === "object" && challenge !== null && "message" in challenge ? challenge.message : null;
      if (typeof siweMessage !== "string") throw new Error("Le serveur a retourné un défi de connexion invalide.");
      setPendingSign({ provider: choice.provider, address: walletAddress, message: siweMessage });
    } catch (cause) {
      const code = providerErrorCode(cause);
      setError(code === 4001 ? "Connexion refusée dans le wallet." : cause instanceof Error ? cause.message : "La connexion du wallet a échoué.");
      playWallet("failure");
    } finally {
      setBusy(false);
    }
  }

  async function signLoginMessage() {
    if (!pendingSign) return;
    setBusy(true);
    setError("");
    try {
      const { provider, address: walletAddress, message: siweMessage } = pendingSign;
      const signatureResult = await provider.request({ method: "personal_sign", params: [toHex(siweMessage), walletAddress] });
      if (typeof signatureResult !== "string" || !/^0x(?:[0-9a-fA-F]{2})+$/.test(signatureResult)) {
        throw new Error("Le wallet n’a pas retourné une signature valide.");
      }
      const verificationResponse = await fetch("/api/auth/siwe/verify", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: siweMessage, signature: signatureResult }),
      });
      const verification: unknown = await verificationResponse.json().catch(() => null);
      if (!verificationResponse.ok) {
        const message = typeof verification === "object" && verification !== null && "message" in verification && typeof verification.message === "string" ? verification.message : "Le serveur n’a pas pu vérifier la signature.";
        throw new Error(message);
      }
      const verifiedAddress = typeof verification === "object" && verification !== null && "address" in verification ? verification.address : null;
      if (!isWalletAddress(verifiedAddress) || getAddress(verifiedAddress) !== walletAddress) {
        throw new Error("La session retournée ne correspond pas au wallet sélectionné.");
      }

      setAuthenticated(true);
      setAddress(walletAddress);
      setChainId(POLYGON_CHAIN_ID);
      setActiveProvider(provider);
      setOpen(false);
      setPendingSign(null);
      playWallet("connected");
    } catch (cause) {
      const code = providerErrorCode(cause);
      setError(code === 4001 ? "Connexion ou signature refusée dans le wallet." : cause instanceof Error ? cause.message : "La connexion signée du wallet a échoué.");
      playWallet("failure");
    } finally {
      setBusy(false);
    }
  }

  async function switchNetwork() {
    if (!activeProvider) return;
    setBusy(true);
    setError("");
    try {
      setChainId(await switchProviderToPolygon(activeProvider));
    } catch (cause) {
      const code = providerErrorCode(cause);
      setError(code === 4001 ? "Changement de réseau refusé dans le wallet." : cause instanceof Error ? cause.message : "Le wallet n’a pas pu basculer vers Polygon.");
      playWallet("failure");
    } finally {
      setBusy(false);
    }
  }

  function disconnectWallet() {
    setAddress(null);
    setChainId(null);
    setActiveProvider(null);
    setAuthenticated(false);
    setOpen(false);
    setError("");
    window.dispatchEvent(new Event("cryptum:wallet-disconnected"));
    void fetch("/api/auth/session", { method: "DELETE", credentials: "same-origin" }).catch(() => undefined);
  }

  if (connected && address) {
    return <div className="wallet-connected-wrap">
      <button className={`profile-chip wallet-chip ${chainId !== null && !connectedToPolygon ? "wrong-chain" : ""}`} onClick={() => setOpen(true)} aria-label={`Wallet connecté ${shortAddress(address)}`} aria-expanded={open} aria-haspopup="dialog">
        <span className="wallet-presence" /> <span>{shortAddress(address)}</span><ChevronDown size={14} />
      </button>
      {open && <div ref={(node) => { dialogRef.current = node; }} className="wallet-popover" role="dialog" aria-label="État du wallet">
        <button className="wallet-popover-close icon-button" onClick={() => setOpen(false)} aria-label="Fermer"><X size={16} /></button>
        <div className="wallet-popover-title"><Wallet size={16} /> Session SIWE active</div>
        <div className="wallet-address">{address}</div>
        {connectedToPolygon ? <div className="wallet-network-ok"><ShieldCheck size={14} /> Polygon · chaîne 137</div> : activeProvider ? <button className="network-switch" data-sound-ignore-ui="true" onClick={switchNetwork} disabled={busy}>{busy ? "Changement…" : "Basculer sur Polygon"}</button> : <div className="wallet-network-ok"><ShieldCheck size={14} /> Session signée sur Polygon</div>}
        {!activeProvider && <p className="wallet-error">Le wallet n’est pas détecté dans ce navigateur; la session signée reste active.</p>}
        {error && <p className="wallet-error">{error}</p>}
        <div className="wallet-no-transfer"><ShieldCheck size={14} /> Dépôts/retraits USDC : approbation wallet requise. Confirmer la disponibilité pour le match suivant est hors chaîne : aucun popup, appel on-chain ou mouvement de fonds. Aucun transfert n’est actif.</div>
        <button className="disconnect-button" onClick={disconnectWallet}>Déconnecter cette session</button>
      </div>}
    </div>;
  }

  return <>
    <button className="wallet-connect-button" aria-label="Connecter un wallet" onClick={() => { void openWalletPicker(); }} aria-haspopup="dialog" aria-expanded={open} disabled={sessionLoading}>
      <Wallet size={15} /><span>{sessionLoading ? "Vérification…" : "Connecter wallet"}</span>
    </button>
    {open && <div className="modal-backdrop wallet-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section ref={(node) => { dialogRef.current = node; }} className="create-modal wallet-modal glass-card" role="dialog" aria-modal="true" aria-labelledby="wallet-heading">
        <button className="modal-close icon-button" onClick={() => setOpen(false)} aria-label="Fermer"><X size={19} /></button>
        <div className="modal-emblem"><Wallet size={21} /></div>
        <div className="eyebrow">CONNEXION SIGNÉE</div>
        <h2 id="wallet-heading">Connectez votre wallet</h2>
        <p>Votre wallet signera un message SIWE (EIP-4361), lié au domaine exact de ce site, à votre adresse et à Polygon. La signature est vérifiée par le serveur et ouvre une session sécurisée; elle n’autorise aucun jeton.</p>
        {pendingSign ? <div className="wallet-sign-review">
          <p>Lis le texte exact ci-dessous. Le bouton suivant ne signe que cette connexion et n’envoie aucun fonds.</p>
          <pre aria-label="Texte exact qui sera signé" style={{ maxHeight: 220, overflow: "auto", whiteSpace: "pre-wrap", overflowWrap: "anywhere", padding: 14, borderRadius: 14, background: "rgba(8, 39, 59, 0.08)", border: "1px solid rgba(8, 39, 59, 0.18)", fontSize: 12, lineHeight: 1.55 }}>{pendingSign.message}</pre>
          <button className="primary-button modal-submit" onClick={signLoginMessage} disabled={busy}>{busy ? "Vérification de la signature…" : "Signer le message de connexion"}</button>
          <button className="disconnect-button" onClick={() => { setPendingSign(null); setError(""); }}>Annuler la signature</button>
        </div> : discovering ? <div className="wallet-alert" role="status">Recherche des wallets compatibles…</div> : choices.length > 0 ? <div className="wallet-choice-list">{choices.map((choice) => <button key={choice.id} className="primary-button modal-submit" onClick={() => connectWallet(choice)} disabled={busy}>{busy ? "Connexion…" : `Continuer avec ${choice.name}`}</button>)}</div> : <div className="wallet-alert"><AlertTriangle size={15} /> Aucun wallet injecté détecté. Réessaie depuis le navigateur intégré de MetaMask, Zerion, Rabby ou Coinbase Wallet.</div>}
        {error && <div className="wallet-alert" role="alert"><AlertTriangle size={15} /> {error}</div>}
        <div className="wallet-no-transfer"><ShieldCheck size={14} /> Dépôts/retraits USDC : approbation wallet requise. Confirmer la disponibilité pour le match suivant est hors chaîne, sans popup, appel on-chain ou mouvement de fonds. Mises et transferts réels restent désactivés.</div>
      </section>
    </div>}
  </>;
}
