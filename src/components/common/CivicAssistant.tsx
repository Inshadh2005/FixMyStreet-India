import { useState, useEffect, useRef } from "react";
import { 
  MessageSquare, 
  X, 
  Send, 
  Sparkles, 
  Clock, 
  ShieldCheck, 
  Zap, 
  ThumbsUp, 
  ChevronDown,
  Info
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { sendChatMessage, ChatMessage } from "../../api";
import toast from "react-hot-toast";
import { useLocationStore } from "../../store/locationStore";
import { getJurisdictionInfo } from "../../utils/jurisdictionRouter";

export default function CivicAssistant() {
  const locState = useLocationStore();
  const activeCity = locState?.city || "Bengaluru";
  const coords = locState?.coordinates;
  const jur = getJurisdictionInfo(activeCity, coords);

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  useEffect(() => {
    setMessages([
      {
        role: "model",
        content: `Namaste! I am your FixMyStreet ${activeCity} Civic Assistant. 📍 Ask me anything about ${jur.shortName} timelines (like potholes or flooding), how anonymous reporting protects your privacy, or how upvoting works!`
      }
    ]);
  }, [activeCity, jur.shortName]);

  const quickPrompts = [
    { text: "⏱️ Timelines", prompt: `What are the standard ${jur.shortName} resolution timelines?` },
    { text: "🔒 Privacy", prompt: "How does anonymous reporting protect my privacy?" },
    { text: "⚡ Image Speed", prompt: "How does client-side image compression keep uploads fast?" },
    { text: "🗳️ Upvotes", prompt: "How do community validation upvotes prioritize complaints?" },
  ];
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to latest message
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading]);

  const handleSend = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const userMessage: ChatMessage = { role: "user", content: trimmed };
    const updatedMessages = [...messages, userMessage];
    
    setMessages(updatedMessages);
    setInput("");
    setIsLoading(true);

    try {
      const response = await sendChatMessage(updatedMessages);
      setMessages((prev) => [...prev, { role: "model", content: response.text }]);
    } catch (err: any) {
      console.error("Chat Error:", err);
      const errMsg = err?.message || "I apologize, but I ran into a brief connection hitch. Please verify your connection or try sending that message again!";
      toast.error(errMsg);
      setMessages((prev) => [
        ...prev,
        { 
          role: "model", 
          content: errMsg 
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-[calc(9rem+env(safe-area-inset-bottom,0px))] right-4 z-[9999]">
      {/* Floating Action FAB Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            id="civic-assistant-fab"
            initial={{ scale: 0, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0, opacity: 0, y: 20 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setIsOpen(true)}
            className="w-14 h-14 bg-gradient-to-tr from-indigo-600 to-indigo-700 text-white rounded-full flex items-center justify-center shadow-xl hover:shadow-indigo-500/20 border border-indigo-500/30 cursor-pointer relative"
          >
            <MessageSquare size={22} className="stroke-[2.2]" />
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-white items-center justify-center text-[8px] text-white font-black">AI</span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Main Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="civic-assistant-panel"
            initial={{ opacity: 0, y: 80, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 80, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 350 }}
            className="w-[360px] max-w-[calc(100vw-32px)] h-[520px] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-md relative">
                  <Sparkles size={16} className="text-indigo-100 fill-indigo-100/10" />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-slate-900 animate-pulse" />
                </div>
                <div className="text-left">
                  <h3 className="text-xs font-black font-display tracking-tight text-white flex items-center gap-1 leading-none">
                    Civic Assistant
                  </h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                    FixMyStreet Bengaluru
                  </p>
                </div>
              </div>
              
              <button 
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Quick Informational Timeline Callout */}
            <div className="bg-indigo-50/70 px-4 py-2 flex items-center gap-2 text-indigo-950 border-b border-indigo-100 text-[10px] font-bold">
              <Clock size={12} className="text-indigo-600" />
              <span>Timelines: Potholes (48h) • Flooding (12h) • Streetlights (3d)</span>
            </div>

            {/* Chat Body messages list */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/50">
              {messages.map((msg, i) => {
                const isModel = msg.role === "model";
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${isModel ? "justify-start" : "justify-end"}`}
                  >
                    <div 
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs font-semibold leading-relaxed shadow-[0_1px_2px_rgba(15,23,42,0.02)] ${
                        isModel 
                          ? "bg-white text-slate-850 border border-slate-200/80 rounded-tl-none text-left" 
                          : "bg-indigo-600 text-white rounded-tr-none text-left"
                      }`}
                    >
                      {msg.content}
                    </div>
                  </motion.div>
                );
              })}

              {/* Response typing pulse state */}
              {isLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-start"
                >
                  <div className="bg-white border border-slate-200/80 rounded-2xl rounded-tl-none px-4 py-3 flex items-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
                    <div className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
                      <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                      <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-bold animate-pulse">Assistant is thinking...</span>
                  </div>
                </motion.div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Quick Action Prompt Chips */}
            <div className="p-2.5 bg-white border-t border-slate-100 flex flex-wrap gap-1.5 justify-start">
              {quickPrompts.map((qp, index) => (
                <button
                  key={index}
                  onClick={() => handleSend(qp.prompt)}
                  disabled={isLoading}
                  className="text-[10px] font-extrabold text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-100 px-2.5 py-1.5 rounded-full transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {qp.text}
                </button>
              ))}
            </div>

            {/* Input Footer Form */}
            <form 
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(input);
              }}
              className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask assistant about timelines, upvoting..."
                disabled={isLoading}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white transition-colors disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-700 active:scale-95 transition-all disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Send size={15} className="stroke-[2.5]" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
