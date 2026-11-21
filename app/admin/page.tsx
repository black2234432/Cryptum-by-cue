"use client";

import { useState } from "react";
import { ArrowLeft, Check, LockKeyhole, Save, ShieldCheck } from "lucide-react";

type Settings = { usdcTokenAddress: string; usdcRecipientAddress: string; platformFeePercent: string; recipientConfigured: boolean };

export default function AdminPage() {
  const [token, setToken] = useState("");
  const [recipient, setRecipient] = useState("");
  const [fee, setFee] = useState("1.50");
  const [usdcTokenAddress, setUsdcTokenAddress] = useState("0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadSettings() {
    setBusy(true); setStatus("");
    try {
      const response = await fetch("/api/admin/settings", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Impossible de lire les paramètres.");
      const settings = data as Settings;
      setRecipient(settings.usdcRecipientAddress);
      setFee("1.50");
      setUsdcTokenAddress(settings.usdcTokenAddress);
      setStatus("Paramètres chargés depuis le serveur.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erreur de lecture.");
    } finally { setBusy(false); }
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setStatus("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ usdcRecipientAddress: recipient, platformFeePercent: "1.50" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? data.error ?? "Impossible d’enregistrer.");
      setStatus("Adresse enregistrée. Le taux reste fixé à 1,50 % et les transferts restent désactivés tant que le contrat et les contrôles ne sont pas prêts.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erreur d’enregistrement.");
    } finally { setBusy(false); }
  }

  return <main className="admin-shell">
    <a className="admin-back" href="/"><ArrowLeft size={16} /> Retour à l’arène</a>
    <section className="admin-card glass-card">
      <div className="modal-emblem"><LockKeyhole size={21} /></div>
      <div className="eyebrow">ZONE PRIVÉE · CONFIGURATION SERVEUR</div>
      <h1>Réglages de la plateforme<span>.</span></h1>
      <p className="admin-intro">Cette page modifie le portefeuille destinataire conservé en base. L’accès nécessite le secret administrateur configuré côté serveur ; il n’est jamais enregistré dans le navigateur.</p>
      <label className="field-label" htmlFor="admin-token">Secret administrateur</label>
      <div className="admin-token-row"><input id="admin-token" type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="ADMIN_CONFIG_TOKEN" /><button type="button" className="admin-load" onClick={loadSettings} disabled={busy || !token}>Charger</button></div>
      <form onSubmit={saveSettings}>
        <label className="field-label" htmlFor="token-address">Contrat du token USDC · Polygon · lecture seule</label>
        <input id="token-address" className="admin-input readonly-input" readOnly value={usdcTokenAddress} aria-readonly="true" />
        <label className="field-label" htmlFor="recipient-address">Portefeuille destinataire / réception USDC</label>
        <input id="recipient-address" className="admin-input" value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="Laisser vide — transferts bloqués" autoComplete="off" />
        <p className="admin-hint">L’adresse destinataire est volontairement vide. N’utilisez pas le contrat du token comme adresse de réception.</p>
        <label className="field-label" htmlFor="platform-fee">Frais de plateforme · fixes</label>
        <div className="admin-fee-row"><input id="platform-fee" className="admin-input readonly-input" type="text" value={fee} readOnly aria-readonly="true" /><span>%</span></div>
        <div className="admin-safety"><ShieldCheck size={16} /><span>Les frais restent fixés à <b>1,50 %</b>. Enregistrer ne déclenche aucune transaction et n’active pas les mises réelles.</span></div>
        <button className="primary-button admin-save" type="submit" disabled={busy || !token}><Save size={16} />{busy ? "En cours…" : "Enregistrer l’adresse"}</button>
      </form>
      {status && <div className="admin-status" role="status"><Check size={15} />{status}</div>}
    </section>
  </main>;
}
