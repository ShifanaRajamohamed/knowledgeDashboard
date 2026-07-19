import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: { document_id: string; title: string; department?: string }[];
  workflows?: { id: string; name: string; icon: string }[];
  loading?: boolean;
}

const WELCOME: Message = {
  id: 'welcome',
  role: 'assistant',
  content: `👋 Hello! I'm your AI assistant, powered by your company's knowledge base.\n\nYou can ask me anything:\n• **How do I deploy a microservice?**\n• **What's the Redis reset procedure?**\n• **How do I create a new API key?**\n\nI'll search your documents and give you a precise answer — plus suggest relevant automations.`,
};

export default function AIAssistant() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    const q = input.trim();
    if (!q || isLoading) return;

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: q };
    const loadingMsg: Message = { id: 'loading', role: 'assistant', content: '', loading: true };
    setMessages(m => [...m, userMsg, loadingMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const data = await api.post('/chat/query', {
        question: q,
        conversationId,
      }, token);

      setConversationId(data.conversationId);

      setMessages(m => m.filter(x => x.id !== 'loading').concat({
        id: Date.now().toString() + '-a',
        role: 'assistant',
        content: data.answer,
        sources: data.sources,
        workflows: data.suggestedWorkflows,
      }));
    } catch (err: any) {
      setMessages(m => m.filter(x => x.id !== 'loading').concat({
        id: Date.now().toString() + '-err',
        role: 'assistant',
        content: `⚠ Sorry, I encountered an error: ${err.message}`,
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const triggerWorkflow = async (wfId: string, wfName: string) => {
    try {
      await api.post(`/workflows/${wfId}/trigger`, {}, token);
      setMessages(m => [...m, {
        id: Date.now().toString(),
        role: 'assistant',
        content: `✅ Workflow **${wfName}** triggered successfully! Check the Monitor for execution status.`,
      }]);
    } catch {
      setMessages(m => [...m, {
        id: Date.now().toString(),
        role: 'assistant',
        content: `⚠ Failed to trigger workflow. Please try from the Workflow Builder.`,
      }]);
    }
  };

  const SUGGESTIONS = [
    'How do I deploy a microservice?',
    'What is the Redis reset procedure?',
    'How do I create a new API key?',
    'What are the onboarding steps?',
  ];

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <TopBar title="AI Assistant" subtitle="Ask questions, get answers from your knowledge base" />

        <div style={{ padding: '0 2rem', height: 'calc(100vh - var(--topbar-height))' }}>
          <div className="chat-wrapper glass-card" style={{ borderRadius: 'var(--radius-xl)', overflow: 'hidden', height: '100%', margin: '1rem 0' }}>
            {/* Messages */}
            <div className="chat-messages">
              {messages.map((msg) => (
                <div key={msg.id} className={`chat-bubble ${msg.role} animate-in`}>
                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-2" style={{ marginBottom: '0.25rem' }}>
                      <div style={{
                        width: 24, height: 24,
                        background: 'var(--gradient-brand)',
                        borderRadius: '50%',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.75rem',
                      }}>✦</div>
                      <span className="text-xs text-muted">API Cortex</span>
                    </div>
                  )}

                  <div className="chat-bubble-content">
                    {msg.loading ? (
                      <div className="flex gap-2 items-center">
                        {[0,1,2].map(i => (
                          <div key={i} style={{
                            width: 6, height: 6, borderRadius: '50%',
                            background: 'var(--text-muted)',
                            animation: `pulse 1.2s ease-in-out ${i*0.2}s infinite`,
                          }} />
                        ))}
                      </div>
                    ) : (
                      <span style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</span>
                    )}
                  </div>

                  {/* Source citations */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="source-citations">
                      <span className="text-xs text-muted">Sources:</span>
                      {msg.sources.map((s) => (
                        <button
                          key={s.document_id}
                          className="source-chip"
                          onClick={() => navigate(`/knowledge?doc=${s.document_id}`)}
                        >
                          ◈ {s.title}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Workflow suggestions */}
                  {msg.workflows && msg.workflows.length > 0 && (
                    <div>
                      <div className="text-xs text-muted" style={{ marginBottom: '0.375rem' }}>⚡ Suggested Actions:</div>
                      <div className="workflow-suggestions">
                        {msg.workflows.map((wf) => (
                          <button
                            key={wf.id}
                            className="workflow-suggestion-chip"
                            onClick={() => triggerWorkflow(wf.id, wf.name)}
                          >
                            {wf.icon} Run: {wf.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Suggestion chips when only welcome msg */}
              {messages.length === 1 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.625rem', padding: '0 0.5rem' }}>
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      className="btn btn-secondary btn-sm"
                      onClick={() => { setInput(s); }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="chat-input-bar">
              <textarea
                id="chat-input"
                className="chat-input"
                placeholder="Ask anything about your company knowledge base..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={1}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
                }}
                disabled={isLoading}
              />
              <button
                id="chat-send"
                className="btn btn-primary"
                onClick={send}
                disabled={isLoading || !input.trim()}
                style={{ flexShrink: 0 }}
              >
                {isLoading ? '...' : '↑ Send'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
