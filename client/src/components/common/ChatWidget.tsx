import { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, Bot, Loader2 } from 'lucide-react';
import api from '../../services/api';

interface Message {
    id: number;
    text: string;
    sender: 'user' | 'bot';
}

const ChatWidget = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([
        { id: 1, text: "Hello! I'm your Dream Voyager AI assistant. How can I help you plan your trip today?", sender: 'bot' }
    ]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(scrollToBottom, [messages, loading]);

    const handleSend = async () => {
        if (!input.trim() || loading) return;

        const userMsg: Message = { id: Date.now(), text: input, sender: 'user' as const };
        setMessages(prev => [...prev, userMsg]);
        setInput("");
        setLoading(true);

        try {
            const response = await api.post('/chat', {
                message: userMsg.text
            });

            const botMsg: Message = {
                id: Date.now() + 1,
                text: response.data.response,
                sender: 'bot' as const
            };
            setMessages(prev => [...prev, botMsg]);

        } catch (error: any) {
            console.error('Chat Error:', error);
            let errorMessage = "I'm having trouble connecting right now. Please try again later.";

            // Debugging: Show detailed error
            if (error.response) {
                errorMessage = `Server Error (${error.response.status}): ${error.response.data?.error || error.message}`;
            } else if (error.request) {
                errorMessage = "Network Error: Cannot reach the server. Please check your connection.";
            } else {
                errorMessage = `Error: ${error.message}`;
            }

            const errorMsg: Message = {
                id: Date.now() + 1,
                text: errorMessage,
                sender: 'bot' as const
            };
            setMessages(prev => [...prev, errorMsg]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50">
            {isOpen ? (
                <div className="bg-white rounded-2xl shadow-2xl w-[calc(100vw-2rem)] max-w-sm flex flex-col h-[min(500px,calc(100dvh-6rem))] border border-slate-100 animate-in slide-in-from-bottom-5 fade-in duration-300">
                    {/* Header */}
                    <div className="bg-slate-900 text-white p-4 rounded-t-2xl flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            <div className="bg-[#F49129] p-1.5 rounded-full">
                                <Bot size={16} className="text-white" />
                            </div>
                            <div>
                                <h3 className="font-bold text-sm">Dream Bot</h3>
                                <span className="text-[10px] text-slate-300 flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></span> Online
                                </span>
                            </div>
                        </div>
                        <button onClick={() => setIsOpen(false)} aria-label="Close chat" className="text-slate-300 hover:text-white transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center">
                            <X size={18} />
                        </button>
                    </div>

                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto p-4 bg-slate-50 space-y-4">
                        {messages.map((msg) => (
                            <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-[88%] p-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${msg.sender === 'user'
                                    ? 'bg-slate-900 text-white rounded-br-none'
                                    : 'bg-white text-slate-700 shadow-sm border border-slate-100 rounded-bl-none'
                                    }`}>
                                    {msg.text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
                                        /^https?:\/\//.test(part) ? (
                                            <a key={i} href={part} target={part.includes('dreamvoyagerg.com') ? undefined : '_blank'} rel="noreferrer" className="underline break-all">{part}</a>
                                        ) : (
                                            <span key={i}>{part}</span>
                                        )
                                    )}
                                </div>
                            </div>
                        ))}

                        {loading && (
                            <div className="flex justify-start">
                                <div className="bg-white text-slate-700 shadow-sm border border-slate-100 p-3 rounded-2xl rounded-bl-none">
                                    <div className="flex gap-1">
                                        <div className="w-2 h-2 bg-slate-300 rounded-full animate-bounce"></div>
                                        <div className="w-2 h-2 bg-slate-300 rounded-full animate-bounce delay-75"></div>
                                        <div className="w-2 h-2 bg-slate-300 rounded-full animate-bounce delay-150"></div>
                                    </div>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input */}
                    <div className="p-3 bg-white border-t border-slate-100 rounded-b-2xl">
                        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-full px-4 py-2 focus-within:ring-2 focus-within:ring-[#F49129]/20 focus-within:border-[#F49129] transition-all">
                            <input
                                type="text"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                                placeholder="Type a message..." aria-label="Type a message"
                                disabled={loading}
                                className="flex-1 bg-transparent outline-none text-sm text-slate-700 placeholder-slate-400 disabled:opacity-50"
                            />
                            <button aria-label="Send message"
                        onClick={handleSend}
                                disabled={loading || !input.trim()}
                                className="text-[#F49129] hover:text-[#d67a1f] transition-colors p-1 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {loading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                <button
                    onClick={() => setIsOpen(true)} aria-label="Open chat"
                    className="bg-[#F49129] hover:bg-[#d67a1f] text-white p-4 rounded-full shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-1"
                >
                    <MessageSquare size={24} />
                </button>
            )}
        </div>
    );
};

export default ChatWidget;
