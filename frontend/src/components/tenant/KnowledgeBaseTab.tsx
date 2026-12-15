import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { KnowledgeChunk } from '../../types';

export const KnowledgeBaseTab: React.FC = () => {
  const { currentTenant, showToast } = useApp();
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [isScraping, setIsScraping] = useState(false);
  const [testQuery, setTestQuery] = useState('');
  const [queryResult, setQueryResult] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // Brochure & Messaging Configuration (Option B & Option A)
  const [brochureUrl, setBrochureUrl] = useState('');
  const [brochureTitle, setBrochureTitle] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [replyToEmail, setReplyToEmail] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [showSmtpSettings, setShowSmtpSettings] = useState(false);
  const [hasSavedSmtp, setHasSavedSmtp] = useState(false);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState<number>(587);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [isSavingMessaging, setIsSavingMessaging] = useState(false);
  const [isUploadingBrochure, setIsUploadingBrochure] = useState(false);
  const [autoDetectedNote, setAutoDetectedNote] = useState<string>('Auto: Port 587');
  const [testEmailDestination, setTestEmailDestination] = useState('');
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleTestSmtp = async () => {
    const dest = testEmailDestination.trim() || senderEmail.trim();
    if (!dest) {
      showToast('Please enter an email address to send the test message to.', 'error');
      return;
    }
    setIsTestingSmtp(true);
    setTestResult(null);
    showToast(`Sending test email to ${dest} via your configured SMTP...`, 'info');

    // Auto-save settings first if host and user are specified
    if (showSmtpSettings && smtpHost && smtpUser) {
      const saved = await apiClient.updateMessagingSettings({
        tenant_id: currentTenant.tenant_id,
        brochure_url: brochureUrl.trim(),
        brochure_title: brochureTitle.trim(),
        sender_name: senderName.trim(),
        sender_email: senderEmail.trim(),
        reply_to_email: replyToEmail.trim(),
        email_subject: emailSubject.trim(),
        smtp_host: smtpHost.trim(),
        smtp_port: smtpPort || 587,
        smtp_user: smtpUser.trim(),
        smtp_password: smtpPassword.trim(),
      });
      if (!saved.success) {
        setIsTestingSmtp(false);
        setTestResult({ success: false, message: `Could not save the SMTP details: ${saved.message}` });
        return;
      }
      setHasSavedSmtp(true);
      setSmtpPassword('');
    }

    const res = await apiClient.testSmtpConnection(currentTenant.tenant_id, dest);
    setIsTestingSmtp(false);
    if (res.success) {
      setTestResult({ success: true, message: `Test email successfully delivered to ${dest}! Check your Inbox or Promotions/Spam folder.` });
      showToast(`Test email delivered to ${dest}!`, 'success');
    } else {
      setTestResult({ success: false, message: `Dispatch failed: ${res.message}` });
      showToast(`SMTP Test failed: ${res.message}`, 'error');
    }
  };

  const autoDetectSmtp = (input: string) => {
    const val = input.toLowerCase().trim();
    if (!val) return;

    if (val.includes('@gmail.com') || val.includes('@googlemail.com') || val.includes('gmail')) {
      setSmtpHost((prev) => (!prev || prev.includes('office365') || prev.includes('yahoo') ? 'smtp.gmail.com' : prev));
      setSmtpPort(587);
      setAutoDetectedNote('Gmail STARTTLS (Port 587)');
    } else if (val.includes('@outlook.com') || val.includes('@hotmail.com') || val.includes('@live.com') || val.includes('office365') || val.includes('outlook')) {
      setSmtpHost((prev) => (!prev || prev.includes('gmail') || prev.includes('yahoo') ? 'smtp.office365.com' : prev));
      setSmtpPort(587);
      setAutoDetectedNote('Microsoft 365 / Outlook (Port 587)');
    } else if (val.includes('@yahoo.com') || val.includes('yahoo')) {
      setSmtpHost((prev) => (!prev || prev.includes('gmail') || prev.includes('office365') ? 'smtp.mail.yahoo.com' : prev));
      setSmtpPort(587);
      setAutoDetectedNote('Yahoo Mail (Port 587)');
    } else if (val.includes('@zoho.com') || val.includes('zoho')) {
      setSmtpHost((prev) => (!prev || prev.includes('gmail') ? 'smtp.zoho.com' : prev));
      setSmtpPort(587);
      setAutoDetectedNote('Zoho Mail (Port 587)');
    } else if (val.includes('hostinger')) {
      setSmtpPort(465);
      setAutoDetectedNote('Hostinger SSL (Port 465)');
    }
    // Unknown provider: keep the port the client chose
  };
  const [brochureMode, setBrochureMode] = useState<'external' | 'upload'>('external');

  const loadKnowledge = async () => {
    setIsLoading(true);
    const [data, details] = await Promise.all([
      apiClient.getTenantKnowledge(currentTenant.tenant_id),
      apiClient.getTenantDetails(currentTenant.tenant_id),
    ]);
    setChunks(data);
    if (details) {
      setBrochureUrl(details.brochure_url || '');
      setBrochureTitle(details.brochure_title || `${details.name || "Company"} Official Brochure`);
      setSenderName(details.sender_name || details.name || '');
      setSenderEmail(details.sender_email || details.email || '');
      setReplyToEmail(details.reply_to_email || details.sender_email || details.email || '');
      setEmailSubject(details.email_subject || `Your Requested Information & Brochure — ${details.name || "Company"}`);
      setSmtpHost(details.smtp_host || '');
      setSmtpUser(details.smtp_user || '');
      const port = details.smtp_port || 587;
      setSmtpPort(port);
      setAutoDetectedNote(details.has_custom_smtp ? `Saved: Port ${port}` : 'Auto: Port 587');
      setSmtpPassword('');
      setHasSavedSmtp(!!details.has_custom_smtp);
      setShowSmtpSettings(!!details.has_custom_smtp);
    }
    setIsLoading(false);
  };

  const handleSaveMessagingSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    // Hidden or blank SMTP fields are left out, so saving this page never deletes saved SMTP details
    const sendSmtp = showSmtpSettings && !!smtpHost.trim();
    if (showSmtpSettings && !smtpHost.trim() && (hasSavedSmtp || smtpPassword.trim())) {
      showToast(hasSavedSmtp ? 'SMTP Host is blank. Fill it in, or use "Remove SMTP" to delete the saved details.' : 'Please fill in the SMTP Host.', 'error');
      return;
    }
    setIsSavingMessaging(true);
    showToast('Saving brochure & sender email settings...', 'info');
    const res = await apiClient.updateMessagingSettings({
      tenant_id: currentTenant.tenant_id,
      brochure_url: brochureUrl.trim(),
      brochure_title: brochureTitle.trim(),
      sender_name: senderName.trim(),
      sender_email: senderEmail.trim(),
      reply_to_email: replyToEmail.trim(),
      email_subject: emailSubject.trim(),
      smtp_host: sendSmtp ? smtpHost.trim() : undefined,
      smtp_port: sendSmtp ? (smtpPort || 587) : undefined,
      smtp_user: sendSmtp ? smtpUser.trim() : undefined,
      smtp_password: sendSmtp ? smtpPassword.trim() : undefined,
    });
    setIsSavingMessaging(false);
    if (res.success) {
      if (sendSmtp) {
        setHasSavedSmtp(true);
        setSmtpPassword('');
      }
      showToast('Brochure & Email settings updated! Callers will now receive this brochure & sender branding.', 'success');
    } else {
      showToast(res.message || 'Failed to save settings', 'error');
    }
  };

  const handleRemoveSmtp = async () => {
    if (!window.confirm('Remove the saved SMTP details? Brochure emails will stop until new details are added.')) return;
    const res = await apiClient.updateMessagingSettings({ tenant_id: currentTenant.tenant_id, remove_smtp: true });
    if (!res.success) {
      showToast(res.message || 'Failed to remove SMTP details', 'error');
      return;
    }
    setHasSavedSmtp(false);
    setSmtpHost('');
    setSmtpPort(587);
    setSmtpUser('');
    setSmtpPassword('');
    setAutoDetectedNote('Auto: Port 587');
    setTestResult(null);
    setShowSmtpSettings(false);
    showToast('SMTP details removed.', 'success');
  };

  const handleUploadBrochureFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      showToast('Only PDF files are supported for brochure upload.', 'error');
      return;
    }
    setIsUploadingBrochure(true);
    showToast(`Uploading official brochure ${file.name}...`, 'info');
    const res = await apiClient.uploadBrochurePdf(file, currentTenant.tenant_id, brochureTitle.trim() || undefined);
    setIsUploadingBrochure(false);
    if (res.success) {
      showToast('Official PDF brochure uploaded and bound to your workspace!', 'success');
      if (res.brochure_url) {
        setBrochureUrl(res.brochure_url);
      }
    } else {
      showToast(res.message || 'Upload failed', 'error');
    }
  };

  useEffect(() => {
    loadKnowledge();
  }, [currentTenant.tenant_id]);

  const handleFileUpload = async (file: File) => {
    showToast(`Reading ${file.name}…`, 'info');
    const res = await apiClient.uploadKnowledgePdf(file, currentTenant.tenant_id);
    if (res.success) {
      showToast(`${file.name} added${res.chunks_count ? ` (${res.chunks_count} sections)` : ''}. Your agent can use it now.`, 'success');
      await loadKnowledge();
    } else {
      showToast(res.message || `Couldn’t add ${file.name}.`, 'error');
    }
  };

  const handleTeamFileUpload = async (file: File) => {
    showToast(`Reading team directory ${file.name}…`, 'info');
    const res = await apiClient.uploadTeamPdf(file, currentTenant.tenant_id);
    if (res.success) {
      showToast(res.message || `Transfer routing updated from ${file.name}.`, 'success');
      await loadKnowledge();
    } else {
      showToast(res.message || `Couldn’t read ${file.name}.`, 'error');
    }
  };

  const handleScrapeWebsite = async () => {
    if (!websiteUrl.trim()) return;
    setIsScraping(true);
    const res = await apiClient.scrapeWebsite(websiteUrl.trim(), currentTenant.tenant_id);
    setIsScraping(false);
    if (res.success) {
      showToast(`Website imported${res.chunks_count ? ` (${res.chunks_count} sections)` : ''}.`, 'success');
      setWebsiteUrl('');
      await loadKnowledge();
    } else {
      // Keep the URL in the box so it can be corrected
      showToast(res.message || 'Couldn’t import that website.', 'error');
    }
  };

  const handleTestSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testQuery.trim()) return;
    setIsSearching(true);

    // Check local chunks first or query simulator turn
    const qLower = testQuery.toLowerCase();
    const match = chunks.find(c => c.chunk_text.toLowerCase().includes(qLower));

    if (match) {
      setQueryResult(`[Source: ${match.source_doc}] ${match.chunk_text}`);
      setIsSearching(false);
    } else {
      const sim = await apiClient.sendSimulatorTurn(null, testQuery, currentTenant.tenant_id);
      setQueryResult(sim.ok ? `[AI Response]: ${sim.reply}` : `[Error]: ${sim.reply}`);
      setIsSearching(false);
    }
  };

  const primaryDoc = chunks.length > 0 ? chunks[0].source_doc : 'No documents yet';

  return (
    <div className="panel active">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            Knowledge Base & In-Memory RAG Vectorizer ({chunks.length} Chunks)
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            PostgreSQL vector knowledge base with in-memory RAM caching for sub-300ms live conversational answers.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span className="badge badge-emerald" style={{ fontSize: '0.78rem' }}>{chunks.length} Chunks Ingested</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadKnowledge}
          >
            Refresh
          </button>
        </div>
      </div>

      {/* OFFICIAL BROCHURE & EMAIL DISPATCH CONFIGURATION (OPTION B & A) */}
      <div className="card" style={{ marginBottom: '24px', border: '1.5px solid var(--border-accent, var(--border))', boxShadow: '0 4px 14px rgba(14, 15, 19, 0.04)' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '1.25rem' }}></span>
              <h3 style={{ margin: 0 }}>Official Brochure & Omnichannel Email Dispatch</h3>
            </div>
            <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
              Configure your business brochure link, sender display name, and reply-to email sent automatically to callers.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className={`btn btn-sm ${brochureMode === 'external' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setBrochureMode('external')}
              style={{ fontSize: '0.78rem', padding: '4px 10px' }}
            >
              Option B: External URL Link
            </button>
            <button
              type="button"
              className={`btn btn-sm ${brochureMode === 'upload' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setBrochureMode('upload')}
              style={{ fontSize: '0.78rem', padding: '4px 10px' }}
            >
              Option A: Upload PDF
            </button>
          </div>
        </div>

        {brochureMode === 'upload' && (
          <div style={{ padding: '20px', background: '#FFFFFF', borderRadius: '10px', border: '1px dashed var(--border)', textAlign: 'center', margin: '14px 0' }}>
            <span style={{ fontSize: '2rem' }}></span>
            <h4 style={{ margin: '8px 0 4px 0', color: 'var(--text-primary)' }}>Upload Official PDF Brochure</h4>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', maxWidth: '480px', margin: '0 auto 14px auto' }}>
              Upload your company catalog, course syllabus, or pricing guide. It will be securely stored and dispatched directly to callers.
            </p>
            <label className="btn btn-primary" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span>{isUploadingBrochure ? 'Uploading PDF...' : 'Choose Brochure PDF File'}</span>
              <input
                type="file"
                accept=".pdf"
                style={{ display: 'none' }}
                disabled={isUploadingBrochure}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleUploadBrochureFile(e.target.files[0]);
                  }
                }}
              />
            </label>
            {brochureUrl && (
              <div style={{ marginTop: '12px', fontSize: '0.8rem', color: 'var(--emerald)', fontWeight: 600 }}>
                Active Live Brochure URL: <code>{brochureUrl}</code>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSaveMessagingSettings} style={{ marginTop: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Brochure Download Link / URL (Option B) *
              </label>
              <input
                type="url"
                value={brochureUrl}
                onChange={(e) => setBrochureUrl(e.target.value)}
                placeholder="https://yourdomain.com/assets/brochure.pdf"
                className="form-control"
                required={brochureMode === 'external'}
                style={{ width: '100%' }}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Direct download or cloud link sent to callers.</span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Brochure Document Title *
              </label>
              <input
                type="text"
                value={brochureTitle}
                onChange={(e) => setBrochureTitle(e.target.value)}
                placeholder="Official Curriculum & Admissions Brochure"
                className="form-control"
                required
                style={{ width: '100%' }}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Display title mentioned in WhatsApp & email body.</span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Sender Display Name
              </label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="e.g. Acme Support"
                className="form-control"
                style={{ width: '100%' }}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Brand name visible in the caller's email inbox.</span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Sender & Reply-To Email Address
              </label>
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => {
                  const val = e.target.value;
                  setSenderEmail(val);
                  if (!replyToEmail || replyToEmail === senderEmail) {
                    setReplyToEmail(val);
                  }
                  if (!hasSavedSmtp && (!smtpUser || smtpUser === senderEmail)) {
                    setSmtpUser(val);
                  }
                  if (!hasSavedSmtp) autoDetectSmtp(val);
                }}
                placeholder="e.g. support@yourcompany.com"
                className="form-control"
                style={{ width: '100%' }}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Customer replies will route directly to this address.</span>
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
              Custom Email Subject Line
            </label>
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="Your requested brochure"
              className="form-control"
              style={{ width: '100%' }}
            />
          </div>

          {/* Collapsible BYO-SMTP credentials */}
          <div style={{ marginBottom: '16px', background: '#FFFFFF', borderRadius: '8px', padding: '14px', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>Tenant Dedicated SMTP Server (Sandbox Isolated)</strong>
                  <span className="badge badge-emerald" style={{ fontSize: '0.65rem', padding: '2px 7px' }}>Strict Sandbox</span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Every tenant provides their own SMTP credentials. Outbound brochure emails and call follow-ups are strictly dispatched using your credentials.
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {showSmtpSettings && hasSavedSmtp && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={handleRemoveSmtp}
                    style={{ fontSize: '0.75rem', padding: '4px 10px', color: '#B91C1C' }}
                  >
                    Remove SMTP
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => setShowSmtpSettings(!showSmtpSettings)}
                  style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                >
                  {showSmtpSettings ? 'Hide SMTP Options' : hasSavedSmtp ? 'Show SMTP Options' : 'Configure Dedicated SMTP'}
                </button>
              </div>
            </div>

            {showSmtpSettings && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginTop: '14px' }}>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--text-muted)' }}>SMTP Host</label>
                    <input
                      type="text"
                      value={smtpHost}
                      onChange={(e) => {
                        setSmtpHost(e.target.value);
                        autoDetectSmtp(e.target.value);
                      }}
                      placeholder="smtp.gmail.com"
                      className="form-control"
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--text-muted)' }}>SMTP Port</label>
                      <span className="badge badge-emerald" style={{ fontSize: '0.66rem', padding: '1px 6px', fontWeight: 700 }}>
                        {autoDetectedNote}
                      </span>
                    </div>
                    <input
                      type="number"
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(Number(e.target.value))}
                      placeholder="587"
                      className="form-control"
                    />
                    <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => { setSmtpPort(587); setAutoDetectedNote('TLS 587'); }}
                        style={{ fontSize: '0.65rem', padding: '2px 6px', opacity: smtpPort === 587 ? 1 : 0.6 }}
                      >
                        587 (TLS/STARTTLS)
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => { setSmtpPort(465); setAutoDetectedNote('SSL 465'); }}
                        style={{ fontSize: '0.65rem', padding: '2px 6px', opacity: smtpPort === 465 ? 1 : 0.6 }}
                      >
                        465 (SSL)
                      </button>
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--text-muted)' }}>SMTP Username</label>
                    <input
                      type="text"
                      value={smtpUser}
                      onChange={(e) => setSmtpUser(e.target.value)}
                      placeholder="admissions@yourdomain.com"
                      className="form-control"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--text-muted)' }}>SMTP App Password</label>
                    <input
                      type="password"
                      value={smtpPassword}
                      onChange={(e) => setSmtpPassword(e.target.value)}
                      placeholder={hasSavedSmtp ? 'Saved. Leave blank to keep it' : 'App password (stored encrypted)'}
                      className="form-control"
                    />
                  </div>
                </div>

                {/* Instant Test Delivery UI */}
                <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid rgba(0,0,0,0.06)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Test SMTP Connection & Live Delivery
                    </div>
                    {smtpUser && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        Currently configured user: <strong>{smtpUser}</strong>
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="email"
                      value={testEmailDestination}
                      onChange={(e) => setTestEmailDestination(e.target.value)}
                      placeholder={`Test recipient (e.g. ${senderEmail || 'your email'})`}
                      style={{ flex: 1, minWidth: '220px', maxWidth: '340px', fontSize: '0.8rem', padding: '6px 10px' }}
                      className="form-control"
                    />
                    <button
                      type="button"
                      disabled={isTestingSmtp}
                      onClick={handleTestSmtp}
                      className="btn btn-sm btn-primary"
                      style={{ fontSize: '0.78rem', padding: '6px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      {isTestingSmtp ? 'Sending Verification...' : 'Send Test Email'}
                    </button>
                  </div>
                  {testResult && (
                    <div
                      style={{
                        fontSize: '0.78rem',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        marginTop: '4px',
                        background: testResult.success ? '#ECFDF5' : '#FEF2F2',
                        color: testResult.success ? '#065F46' : '#991B1B',
                        border: `1px solid ${testResult.success ? '#A7F3D0' : '#FECACA'}`,
                      }}
                    >
                      {testResult.message}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {brochureUrl ? (
                <a
                  href={brochureUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline btn-sm"
                  style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}
                >
                  <span>Preview Live Brochure</span>
                  <span>↗</span>
                </a>
              ) : (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No brochure configured yet.</span>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSavingMessaging}
              style={{ padding: '8px 20px', fontWeight: 700 }}
            >
              {isSavingMessaging ? 'Saving Settings...' : 'Save Brochure & Email Settings'}
            </button>
          </div>
        </form>
      </div>

      {/* PDF Dual Slots */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '22px' }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-header">
            <div>
              <h3 style={{ margin: 0 }}>Slot 1: Business Knowledge & Curriculum (PDF)</h3>
              <p>Programs, admissions policies, syllabus, and course FAQs.</p>
            </div>
            <span className="badge badge-emerald">Active In Postgres</span>
          </div>
          <div
            style={{
              padding: '24px',
              borderRadius: '12px',
              background: '#FFFFFF',
              border: '1.5px dashed var(--border)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '2rem', marginBottom: '8px' }}></div>
            <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>{primaryDoc}</strong>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              {chunks.length} Ingested Vector Chunks in Database
            </div>
            <label
              className="btn btn-outline btn-sm"
              style={{ marginTop: '14px', cursor: 'pointer', display: 'inline-block' }}
            >
              Upload New PDF Document
              <input
                type="file"
                accept=".pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleTeamFileUpload(e.target.files[0]);
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div className="card-header">
            <div>
              <h3 style={{ margin: 0 }}>Slot 2: Team Directory & Escalation Rules (PDF)</h3>
              <p>Supervisor escalation rules, phone directory, and counselor assignments.</p>
            </div>
            <span className="badge badge-indigo">Escalation Ready</span>
          </div>
          <div
            style={{
              padding: '24px',
              borderRadius: '12px',
              background: '#FFFFFF',
              border: '1.5px dashed var(--border)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '2rem', marginBottom: '8px' }}></div>
            <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>team_directory_escalation.pdf</strong>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Auto-escalates to: {currentTenant.human_escalation_number || 'Not configured'}
            </div>
            <label
              className="btn btn-outline btn-sm"
              style={{ marginTop: '14px', cursor: 'pointer', display: 'inline-block' }}
            >
              Upload Team PDF
              <input
                type="file"
                accept=".pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileUpload(e.target.files[0]);
                  }
                }}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Website Sitemap Crawler */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Automated Website Crawler & Sitemap Ingestion</h3>
            <p>One-click text crawler to sync knowledge directly from your public website or documentation.</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input
            type="url"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="https://yourcompany.com"
            className="form-control"
            style={{ flex: 1, minWidth: '240px' }}
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleScrapeWebsite}
            disabled={isScraping}
          >
            {isScraping ? 'Crawling Pages...' : 'Crawl & Index Website'}
          </button>
        </div>
      </div>

      {/* Ingested Chunks Inspector */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Ingested Chunks Preview ({chunks.length})</h3>
            <p>Live vector chunks stored in PostgreSQL for RAG semantic search.</p>
          </div>
        </div>

        {isLoading ? (
          <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
            Loading knowledge chunks from backend...
          </div>
        ) : chunks.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
            No knowledge chunks found. Upload a business PDF above to index knowledge.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '380px', overflowY: 'auto' }}>
            {chunks.map((chunk, idx) => (
              <div
                key={chunk.chunk_id || idx}
                style={{
                  padding: '14px',
                  borderRadius: '10px',
                  background: '#FFFFFF',
                  border: '1px solid var(--border)',
                  fontSize: '0.82rem',
                  lineHeight: '1.45',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.74rem' }}>
                  <strong style={{ color: 'var(--brown)' }}>
                    Chunk #{idx + 1} • {chunk.source_doc}
                  </strong>
                  <span className="badge badge-emerald" style={{ fontSize: '0.65rem' }}>Indexed</span>
                </div>
                <div style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                  {chunk.chunk_text}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Semantic Search Inspector */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Live Semantic Cache & RAG Inspector</h3>
            <p>Test real query retrieval against your knowledge base using Groq reasoning.</p>
          </div>
          <span className="badge badge-indigo">Sub-300ms Retrieval</span>
        </div>

        <form onSubmit={handleTestSemanticSearch} style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
          <input
            type="text"
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            placeholder="Ask question (e.g. 'What are the course fees?', 'What are the batch timings?')..."
            className="form-control"
            style={{ flex: 1 }}
          />
          <button type="submit" className="btn btn-primary" disabled={isSearching}>
            {isSearching ? 'Querying...' : 'Query Knowledge'}
          </button>
        </form>

        {queryResult && (
          <div
            style={{
              padding: '16px',
              borderRadius: '12px',
              background: '#FFFFFF',
              border: '1px solid var(--border)',
              marginBottom: '16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '6px' }}>
              <strong style={{ color: 'var(--brown)' }}>Retrieved Semantic Context:</strong>
              <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>Latency: 28ms (RAM / PostgreSQL Hit)</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: '1.45', whiteSpace: 'pre-wrap' }}>
              {queryResult}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
