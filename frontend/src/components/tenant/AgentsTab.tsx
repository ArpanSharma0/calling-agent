import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { Agent } from '../../types';
import { VOICE_ENGINES, VOICES_BY_ENGINE, type VoiceEngine } from '../../services/voices';

export const AgentsTab: React.FC = () => {
  const { currentTenant, showToast } = useApp();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newAgent, setNewAgent] = useState({
    name: '',
    role_title: 'Customer Support Agent',
    persona: 'You are a helpful AI agent answering callers\' questions about our products and services.',
    greeting: `Namaste! ${currentTenant.name ? `${currentTenant.name} mein aapka swagat hai. ` : ''}Main aapki kya sahayata kar sakti hoon?`,
    escalation_number: currentTenant.human_escalation_number || '',
    language: 'hi-IN',
    voice_engine: 'edgetts',
    voice_id: 'en-IN-NeerjaNeural',
  });

  const loadAgents = async () => {
    const data = await apiClient.getTenantAgents(currentTenant.tenant_id);
    setAgents(data);
    if (data.length > 0 && !selectedAgent) {
      setSelectedAgent(data[0]);
    } else if (selectedAgent) {
      const match = data.find(a => a.agent_id === selectedAgent.agent_id);
      if (match) setSelectedAgent(match);
    }
  };

  useEffect(() => {
    loadAgents();
  }, [currentTenant.tenant_id]);

  const handleSave = async () => {
    if (!selectedAgent) return;
    setIsSaving(true);
    const res = await apiClient.saveAgent(selectedAgent);
    setIsSaving(false);
    if (res.success) {
      showToast(`Saved “${selectedAgent.name}”. New calls use these settings.`, 'success');
      await loadAgents();
    } else {
      showToast(res.message || 'Couldn’t save the agent.', 'error');
    }
  };

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgent.name.trim()) return;

    setIsSaving(true);
    const { agent: created, message } = await apiClient.createAgent({
      tenant_id: currentTenant.tenant_id,
      name: newAgent.name,
      role: newAgent.role_title,
      role_title: newAgent.role_title,
      system_prompt: newAgent.persona,
      persona: newAgent.persona,
      welcome_message: newAgent.greeting,
      greeting: newAgent.greeting,
      escalation_number: newAgent.escalation_number,
      language: newAgent.language,
      voice_engine: newAgent.voice_engine,
      voice_id: newAgent.voice_id,
      active: true,
    });
    setIsSaving(false);

    if (created) {
      setIsCreatingNew(false);
      showToast(`Created “${created.name}”.`, 'success');
      await loadAgents();
      setSelectedAgent(created);
    } else {
      // Keep the form open so nothing typed is lost (e.g. the plan's agent limit was reached)
      showToast(message || 'Couldn’t create the agent.', 'error');
    }
  };

  const handleTestSpeech = async () => {
    if (!selectedAgent) return;
    showToast(`Synthesizing voice preview for ${selectedAgent.name}...`, 'info');
    try {
      const audioUrl = await apiClient.previewAgentVoice(
        selectedAgent.welcome_message,
        selectedAgent.voice_engine,
        selectedAgent.voice_id,
        selectedAgent.language
      );
      if (audioUrl) {
        const audio = new Audio(audioUrl);
        await audio.play();
        showToast(`Playing neural TTS preview for ${selectedAgent.name}`, 'success');
        return;
      }
    } catch (err) {
      console.warn('Backend preview failed, falling back to browser speech synthesis', err);
    }
    try {
      const utterance = new SpeechSynthesisUtterance(selectedAgent.welcome_message);
      utterance.lang = selectedAgent.language === 'hi' || selectedAgent.language === 'hi-IN' ? 'hi-IN' : 'en-IN';
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
      showToast(`Playing sample voice greeting for ${selectedAgent.name}...`, 'info');
    } catch {
      showToast('Speech playback active in Call Lab', 'info');
    }
  };

  return (
    <div className="panel active">
      {/* Header bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            AI Agents & Inbound Phone Routing ({agents.length})
            <span className="badge badge-indigo" style={{ fontSize: '0.72rem', padding: '3px 9px' }}>Multi-Persona Live</span>
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Specialized department agents in PostgreSQL with custom system prompts, multilingual voice models, and human escalation rules.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <span className="badge badge-emerald" style={{ fontSize: '0.74rem', padding: '3px 9px' }}>{agents.length} Configured</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setIsCreatingNew(!isCreatingNew)}
            style={{ fontSize: '0.82rem', padding: '6px 14px', height: '34px' }}
          >
            {isCreatingNew ? 'Cancel' : '+ Create New Agent'}
          </button>
        </div>
      </div>

      {/* Creation Modal / Form */}
      {isCreatingNew && (
        <div className="card" style={{ marginBottom: '18px', border: '1.5px solid var(--border-focus)', background: '#FFFFFF', maxWidth: '920px', padding: '18px 22px' }}>
          <div className="card-header" style={{ marginBottom: '16px', paddingBottom: '12px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.08rem' }}>Provision New AI Voice Agent</h3>
              <p style={{ margin: '3px 0 0 0', fontSize: '0.8rem' }}>Adds a new conversational agent persona directly to {currentTenant.name}.</p>
            </div>
          </div>
          <form onSubmit={handleCreateAgent} style={{ padding: '0 4px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px', marginBottom: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '5px' }}>
                  Agent Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Priya Sharma"
                  value={newAgent.name}
                  onChange={(e) => setNewAgent({ ...newAgent, name: e.target.value })}
                  className="form-control"
                  style={{ height: '36px', fontSize: '0.84rem', width: '100%' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '5px' }}>
                  Department Role *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Academic Counselor"
                  value={newAgent.role_title}
                  onChange={(e) => setNewAgent({ ...newAgent, role_title: e.target.value })}
                  className="form-control"
                  style={{ height: '36px', fontSize: '0.84rem', width: '100%' }}
                />
              </div>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '5px' }}>
                Spoken Greeting (First Turn)
              </label>
              <textarea
                rows={2}
                value={newAgent.greeting}
                onChange={(e) => setNewAgent({ ...newAgent, greeting: e.target.value })}
                className="form-control"
                style={{ width: '100%', fontSize: '0.84rem' }}
              />
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '5px' }}>
                System Persona Prompt
              </label>
              <textarea
                rows={5}
                value={newAgent.persona}
                onChange={(e) => setNewAgent({ ...newAgent, persona: e.target.value })}
                className="form-control"
                style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: '0.84rem' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIsCreatingNew(false)}
                style={{ height: '32px', fontSize: '0.8rem', padding: '5px 12px' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={isSaving}
                style={{ height: '32px', fontSize: '0.8rem', padding: '5px 16px' }}
              >
                {isSaving ? 'Creating...' : 'Save & Deploy Agent'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Structured Agent Columns: Crisp 330px List + Max 960px Inspector */}
      <div style={{ display: 'flex', gap: '18px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {/* Left: Agent List */}
        <div style={{ width: '330px', flexShrink: 0 }}>
          <div className="card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 750, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '12px', letterSpacing: '0.05em' }}>
              PostgreSQL Agents ({agents.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {agents.map((ag) => {
                const isSelected = selectedAgent?.agent_id === ag.agent_id;
                return (
                  <div
                    key={ag.agent_id}
                    onClick={() => setSelectedAgent(ag)}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '11px',
                      border: isSelected ? '1.5px solid var(--border-focus)' : '1px solid var(--border)',
                      background: isSelected ? 'var(--bg-card)' : '#FFFFFF',
                      boxShadow: isSelected ? 'var(--shadow-md)' : 'none',
                      cursor: 'pointer',
                      transition: 'all 0.16s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>{ag.name}</strong>
                      <span className="badge badge-emerald" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                        {ag.is_default ? 'Default' : 'Active'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                      {ag.role}
                    </div>
                    <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="badge badge-indigo" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                        {ag.language.toUpperCase()}
                      </span>
                      <span className="badge badge-cyan" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                        {ag.voice_engine}
                      </span>
                      {ag.assigned_did && (
                        <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--emerald)', marginLeft: 'auto' }}>
                          {ag.assigned_did}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Detailed Configuration Editor */}
        {selectedAgent && (
          <div style={{ flex: 1, minWidth: '360px', maxWidth: '960px' }}>
            <div className="card" style={{ padding: '18px 22px' }}>
              <div className="card-header" style={{ marginBottom: '16px', paddingBottom: '12px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{selectedAgent.name}</h3>
                  <div style={{ fontSize: '0.74rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginTop: '3px' }}>
                    {selectedAgent.agent_id}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={handleTestSpeech}
                    style={{ height: '32px', fontSize: '0.8rem', padding: '5px 12px' }}
                  >
                    ▶ Preview Voice
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleSave}
                    disabled={isSaving}
                    style={{ height: '32px', fontSize: '0.8rem', padding: '5px 14px' }}
                  >
                    {isSaving ? 'Saving...' : 'Save Agent'}
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Agent Display Name
                  </label>
                  <input
                    type="text"
                    value={selectedAgent.name}
                    onChange={(e) => setSelectedAgent({ ...selectedAgent, name: e.target.value })}
                    className="form-control"
                    style={{ height: '36px', fontSize: '0.84rem', width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Organizational Role
                  </label>
                  <input
                    type="text"
                    value={selectedAgent.role}
                    onChange={(e) => setSelectedAgent({ ...selectedAgent, role: e.target.value })}
                    className="form-control"
                    style={{ height: '36px', fontSize: '0.84rem', width: '100%' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Language
                  </label>
                  <select
                    value={selectedAgent.language}
                    onChange={(e) => setSelectedAgent({ ...selectedAgent, language: e.target.value as any })}
                    className="form-control"
                    style={{ height: '36px', fontSize: '0.84rem', width: '100%' }}
                  >
                    <option value="hi-IN">Hindi / Hinglish (India)</option>
                    <option value="en-IN">English (India Accent)</option>
                    <option value="en">English (US Native)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Voice Engine
                  </label>
                  <select
                    value={selectedAgent.voice_engine}
                    onChange={(e) => {
                      // Switching engine picks that engine's first voice, so the character always matches the engine
                      const engine = e.target.value as VoiceEngine;
                      setSelectedAgent({ ...selectedAgent, voice_engine: engine, voice_id: VOICES_BY_ENGINE[engine][0].id });
                    }}
                    className="form-control"
                    style={{ height: '36px', fontSize: '0.84rem', width: '100%' }}
                  >
                    {VOICE_ENGINES.map((en) => <option key={en.id} value={en.id}>{en.label}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Voice Character
                  </label>
                  <select
                    value={selectedAgent.voice_id}
                    onChange={(e) => setSelectedAgent({ ...selectedAgent, voice_id: e.target.value })}
                    className="form-control"
                    style={{ height: '36px', fontSize: '0.84rem', width: '100%' }}
                  >
                    {(VOICES_BY_ENGINE[selectedAgent.voice_engine as VoiceEngine] || VOICES_BY_ENGINE.edgetts).map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                  First Turn Welcome Greeting (Spoken upon call answer)
                </label>
                <textarea
                  rows={2}
                  value={selectedAgent.welcome_message}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, welcome_message: e.target.value })}
                  className="form-control"
                  style={{ width: '100%', resize: 'vertical', fontSize: '0.84rem' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', margin: 0 }}>
                    System Persona &amp; Reasoning Instructions (Prompt)
                  </label>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={isEnhancing}
                    onClick={async () => {
                      if (!selectedAgent) return;
                      setIsEnhancing(true);
                      const res = await apiClient.enhanceAgentPrompt({
                        prompt: selectedAgent.system_prompt,
                        business_name: currentTenant.name || currentTenant.company_name,
                        agent_name: selectedAgent.name,
                        role_title: selectedAgent.role,
                        language: selectedAgent.language,
                      });
                      setIsEnhancing(false);
                      if (res) {
                        setSelectedAgent({
                          ...selectedAgent,
                          system_prompt: res.enhanced_prompt,
                          welcome_message: selectedAgent.welcome_message?.trim()
                            ? selectedAgent.welcome_message
                            : res.suggested_greeting,
                        });
                        showToast('✨ Prompt enhanced!', 'success');
                      } else {
                        showToast('Could not enhance prompt right now.', 'error');
                      }
                    }}
                    style={{ height: '28px', fontSize: '0.76rem', padding: '3px 10px' }}
                  >
                    {isEnhancing ? 'Enhancing…' : '✨ Enhance Prompt'}
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={selectedAgent.system_prompt}
                  onChange={(e) => setSelectedAgent({ ...selectedAgent, system_prompt: e.target.value })}
                  className="form-control"
                  style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: '0.84rem', lineHeight: '1.5' }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
