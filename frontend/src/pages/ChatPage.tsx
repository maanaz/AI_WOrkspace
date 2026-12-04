import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Bot, Loader2, Send, Trash2 } from 'lucide-react';
import { MarkdownMessage } from '../components/MarkdownMessage';
import { useAuth } from '../context/AuthContext';
import { chatApi } from '../services/api';
import type { ChatMessage, Employee, TargetAgent } from '../types';

export const ChatPage: React.FC = () => {
  const { agentId: paramAgentId } = useParams<{ agentId?: string }>();
  const navigate = useNavigate();
  const { updateQuotaUsed } = useAuth();

  const activeAgent: TargetAgent = (paramAgentId as TargetAgent) || 'sarah';
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatApi
      .listEmployees()
      .then((res) => setEmployees(res.employees))
      .catch(() => {});
  }, []);

  const loadMessages = useCallback(async () => {
    setLoadingHistory(true);
    setError(null);
    try {
      const res = await chatApi.getMessages(activeAgent);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversation');
    } finally {
      setLoadingHistory(false);
    }
  }, [activeAgent]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    try {
      const res = await chatApi.sendMessage(activeAgent, trimmed);
      setMessages((prev) => [...prev, res.user_message, ...res.agent_messages]);
      setInput('');
      updateQuotaUsed(res.quota.used);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    try {
      await chatApi.clearConversation(activeAgent);
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear conversation');
    }
  };

  const activeEmp = employees.find((e) => e.id === activeAgent);

  return (
    <div className="flex h-[calc(100vh-108px)] flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-[#13161d] md:flex-row">
      {/* Channel / Colleague Switcher */}
      <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.07] bg-[#0e1015] p-2.5 md:w-56 md:flex-col md:border-b-0 md:border-r">
        <button
          type="button"
          onClick={() => navigate('/chat/supervisor')}
          className={`flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
            activeAgent === 'supervisor'
              ? 'bg-[#5e6ad2]/20 text-[#eef0f4] ring-1 ring-[#5e6ad2]/40'
              : 'text-[#9aa2b1] hover:bg-white/[0.04]'
          }`}
        >
          <Bot className="h-4 w-4 text-[#8a94f2]" />
          <span>Auto-Route (Supervisor)</span>
        </button>

        <div className="hidden px-2 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[#646c7d] md:block">
          Direct Messages
        </div>

        {employees.map((emp) => (
          <button
            key={emp.id}
            type="button"
            onClick={() => navigate(`/chat/${emp.id}`)}
            className={`flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
              activeAgent === emp.id
                ? 'bg-[#191d26] text-[#eef0f4] ring-1 ring-white/[0.12]'
                : 'text-[#9aa2b1] hover:bg-white/[0.04]'
            }`}
          >
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
              style={{ backgroundColor: `${emp.accent_color}33`, border: `1px solid ${emp.accent_color}66` }}
            >
              {emp.name[0]}
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-medium">{emp.name}</div>
              <div className="hidden truncate text-[10px] text-[#646c7d] md:block">{emp.role}</div>
            </div>
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[#eef0f4]">
              {activeAgent === 'supervisor'
                ? 'Engineering Supervisor (Auto-Router)'
                : `${activeEmp?.name || activeAgent} — ${activeEmp?.role || ''}`}
            </h2>
            <p className="text-[11px] text-[#646c7d]">
              {activeEmp
                ? activeEmp.expertise.slice(0, 4).join(' • ')
                : 'Routes your request to the right specialist automatically'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] px-2.5 py-1 text-xs text-[#9aa2b1] hover:bg-white/[0.05] hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {loadingHistory ? (
            <div className="flex h-full items-center justify-center text-xs text-[#9aa2b1]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading conversation history...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-[#eef0f4]">
                Start a conversation with {activeEmp?.name || 'the Supervisor'}
              </p>
              <p className="mt-1 max-w-md text-xs text-[#646c7d]">
                Ask about your active project (AI-001), request an architecture critique, or ask for QA edge cases.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.sender_type === 'user';
              const senderEmp = employees.find((e) => e.id === msg.sender_agent_id);
              return (
                <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-xl border px-4 py-3 ${
                      isUser
                        ? 'border-[#5e6ad2]/40 bg-[#5e6ad2]/15 text-[#eef0f4]'
                        : 'border-white/[0.08] bg-[#0e1015] text-[#eef0f4]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-4 text-[11px] text-[#9aa2b1]">
                      <span className="font-semibold text-[#eef0f4]">
                        {isUser ? 'You (Junior AI Engineer)' : senderEmp ? `${senderEmp.name} (${senderEmp.role})` : msg.sender_agent_id}
                      </span>
                      <span className="font-mono text-[10px] text-[#646c7d]">
                        {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    {isUser ? (
                      <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{msg.content}</p>
                    ) : (
                      <MarkdownMessage content={msg.content} />
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#9aa2b1]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8a94f2]" />
              {activeEmp?.name || 'Colleague'} is reviewing context and typing...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-4 mb-2 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSend(e)} className="border-t border-white/[0.07] p-3">
          <div className="flex gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend(e);
                }
              }}
              placeholder={`Message ${activeEmp?.name || 'Supervisor'}... (Enter to send, Shift+Enter for newline)`}
              className="flex-1 resize-none rounded-lg border border-white/[0.1] bg-[#0e1015] px-3 py-2 text-sm text-[#eef0f4] placeholder-[#646c7d] focus:border-[#5e6ad2] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center justify-center rounded-lg bg-[#5e6ad2] px-4 text-sm font-medium text-white transition hover:bg-[#6f7bf0] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
