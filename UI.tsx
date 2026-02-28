import React, { useEffect, useRef, useState } from 'react';
import { X, Bot, Send, Radio, Search, Mic, Save, History, Globe, Loader2, Play, Pause } from 'lucide-react';
import { MemoryItem, ChatMessage } from './types';

interface UIProps {
  selectedItem: MemoryItem | null;
  onClose: () => void;
  isFound: boolean;
  
  // Chat Props
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  language: 'zh' | 'en';
  setLanguage: (lang: 'zh' | 'en') => void;
  status: 'idle' | 'thinking' | 'speaking';
  onSaveConversation: () => void;
  
  // View Mode
  viewMode: 'history' | 'personal';
  setViewMode: (mode: 'history' | 'personal') => void;

  // Background Audio Control
  bgmPlaying: boolean;
  toggleBgm: () => void;

  // Audio Visualizer
  audioLevelRef: React.MutableRefObject<number>;
}

export const UI: React.FC<UIProps> = ({ 
    selectedItem, onClose, isFound, 
    messages, onSendMessage, language, setLanguage, status, onSaveConversation,
    viewMode, setViewMode, bgmPlaying, toggleBgm,
    audioLevelRef
}) => {
  
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isListening, setIsListening] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  
  // Audio Analysis Refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, status]);

  // Focus input when chat opens
  useEffect(() => {
    if (isFound && inputRef.current) {
        inputRef.current.focus();
    }
  }, [isFound]);

  // Reset save state when opening new item
  useEffect(() => {
    setHasSaved(false);
  }, [selectedItem]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputRef.current && inputRef.current.value.trim()) {
        onSendMessage(inputRef.current.value);
        inputRef.current.value = '';
    }
  };

  const startAudioAnalysis = async () => {
      try {
          if (!audioContextRef.current) {
              audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
          }
          const ctx = audioContextRef.current;
          
          // Get Mic Stream just for analysis (SpeechRecognition handles the text separate, typically)
          // Note: In some browsers, asking for mic twice might trigger permission again or fail.
          // However, standard SpeechRecognition doesn't expose raw bytes.
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStreamRef.current = stream;

          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          analyserRef.current = analyser;

          const bufferLength = analyser.frequencyBinCount;
          const dataArray = new Uint8Array(bufferLength);

          const updateVolume = () => {
              if (!analyserRef.current) return;
              analyserRef.current.getByteFrequencyData(dataArray);
              
              // Calculate average volume
              let sum = 0;
              for(let i = 0; i < bufferLength; i++) {
                  sum += dataArray[i];
              }
              const average = sum / bufferLength;
              
              // Normalize 0-255 to 0-1
              audioLevelRef.current = average / 255; // Write to shared ref

              animationFrameRef.current = requestAnimationFrame(updateVolume);
          };
          updateVolume();

      } catch (e) {
          console.error("Visualizer Error:", e);
      }
  };

  const stopAudioAnalysis = () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (micStreamRef.current) {
          micStreamRef.current.getTracks().forEach(track => track.stop());
          micStreamRef.current = null;
      }
      audioLevelRef.current = 0;
  };

  const handleMicClick = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        alert("Speech recognition not supported in this browser.");
        return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = language === 'zh' ? 'zh-CN' : 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true; // Use interim to keep mic open longer visually if needed

    recognition.onstart = () => {
        setIsListening(true);
        startAudioAnalysis();
    };
    
    recognition.onend = () => {
        setIsListening(false);
        stopAudioAnalysis();
    };

    recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (inputRef.current) {
            inputRef.current.value = transcript;
        }
        if (event.results[0].isFinal) {
             onSendMessage(transcript);
             inputRef.current!.value = '';
        }
    };

    recognition.start();
  };

  const handleSave = () => {
    onSaveConversation();
    setHasSaved(true);
  };

  // 1. Exploration Mode HUD
  if (!selectedItem) {
    return (
        <div className="absolute top-0 left-0 p-6 pointer-events-none z-10 w-full flex justify-between items-start">
            <div className="bg-black/40 backdrop-blur-sm p-4 rounded-lg border border-white/10 text-white/80 max-w-xs pointer-events-auto shadow-2xl">
                <h1 className="text-xl font-bold text-white mb-2 tracking-wider">MEMORY GARDEN</h1>
                <p className="text-sm mb-3 text-cyan-200">
                    {viewMode === 'history' ? 'Tianjin Magnetic Card History' : 'My Personal Archives'}
                </p>
                <div className="flex gap-2 mt-4">
                    <button 
                        onClick={() => setViewMode('history')}
                        className={`flex-1 py-2 rounded text-xs font-bold border transition-colors flex items-center justify-center gap-2 ${viewMode === 'history' ? 'bg-cyan-900/80 border-cyan-500 text-white' : 'bg-black/30 border-white/20 text-gray-400'}`}
                    >
                        <Globe className="w-3 h-3" />
                        Explore
                    </button>
                    <button 
                        onClick={() => setViewMode('personal')}
                        className={`flex-1 py-2 rounded text-xs font-bold border transition-colors flex items-center justify-center gap-2 ${viewMode === 'personal' ? 'bg-purple-900/80 border-purple-500 text-white' : 'bg-black/30 border-white/20 text-gray-400'}`}
                    >
                        <History className="w-3 h-3" />
                        My Records
                    </button>
                </div>
                <div className="text-xs space-y-1 font-mono text-gray-400 mt-4 pt-4 border-t border-white/10">
                    <p><span className="text-white border border-white/30 rounded px-1">WASD</span> to Fly</p>
                    <p><span className="text-white border border-white/30 rounded px-1">Drag</span> to Rotate</p>
                    <p><span className="text-white border border-white/30 rounded px-1">Click</span> to Inspect</p>
                </div>
            </div>

            <button 
                onClick={toggleBgm}
                className="bg-black/40 backdrop-blur-sm p-3 rounded-full border border-white/10 text-white/60 hover:text-white pointer-events-auto transition-colors"
            >
                {bgmPlaying ? <Pause size={20} /> : <Play size={20} />}
            </button>
        </div>
    );
  }

  // 2. Inspection / Game Mode
  return (
    <div className="absolute inset-0 z-50 pointer-events-none flex flex-col items-center justify-between p-4 md:p-8">
        
        {/* Top Header with Language Toggle */}
        <div className="w-full flex justify-between items-start pointer-events-auto">
             <div className="bg-black/60 backdrop-blur-md p-4 rounded-lg border border-cyan-500/30 flex flex-col gap-2 shadow-[0_0_30px_rgba(0,255,255,0.1)]">
                <div>
                    <h2 className="text-xl font-bold text-cyan-400">{selectedItem.title}</h2>
                    <p className="text-xs text-cyan-200 font-mono">YEAR: {selectedItem.year}</p>
                </div>
                {isFound && (
                    <div className="flex bg-black/50 rounded-lg p-1 w-fit border border-white/10">
                        <button 
                            onClick={() => setLanguage('zh')}
                            className={`px-3 py-1 text-xs font-bold rounded transition-all ${language === 'zh' ? 'bg-cyan-600 text-white' : 'text-gray-400 hover:text-white'}`}
                        >
                            中文
                        </button>
                        <button 
                            onClick={() => setLanguage('en')}
                            className={`px-3 py-1 text-xs font-bold rounded transition-all ${language === 'en' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'}`}
                        >
                            EN
                        </button>
                    </div>
                )}
             </div>
             
             <button 
                onClick={onClose}
                className="bg-black/60 hover:bg-red-900/60 text-white p-3 rounded-full border border-white/20 transition-colors"
             >
                <X size={24} />
             </button>
        </div>

        {/* Center Hint (Only if not found) */}
        {!isFound && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
                 <div className="animate-bounce mb-4 flex justify-center">
                    <Search className="w-16 h-16 text-yellow-400 opacity-80" />
                 </div>
                 <div className="bg-black/70 backdrop-blur px-6 py-3 rounded-full border border-yellow-500/50">
                    <p className="text-yellow-300 font-mono tracking-widest text-sm uppercase">Lost Item Detected</p>
                    <p className="text-white text-xs mt-1">Look behind objects to find the card</p>
                 </div>
            </div>
        )}

        {/* Chat Interface (Only if found) */}
        {isFound && (
             <div className="w-full max-w-2xl pointer-events-auto animate-in slide-in-from-bottom-10 fade-in duration-500 flex flex-col h-[450px]">
                {/* Spacer to push chat to bottom, visualizer appears above this */}
                <div className="flex-1 bg-[#0f1219]/90 backdrop-blur-xl border border-cyan-500/30 rounded-t-2xl overflow-hidden shadow-[0_0_50px_rgba(0,255,255,0.2)] flex flex-col">
                    
                    {/* Chat Header */}
                    <div className="bg-gradient-to-r from-cyan-950 to-purple-950 p-3 border-b border-white/10 flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-cyan-600 flex items-center justify-center relative">
                                <Bot className="text-white w-5 h-5" />
                                {status === 'speaking' && (
                                    <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                      <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                                    </span>
                                )}
                            </div>
                            <div>
                                <p className="text-sm font-bold text-cyan-300">Guide Lin (AI)</p>
                                <p className="text-[10px] text-cyan-100/60">
                                    {status === 'thinking' ? 'Thinking...' : (status === 'speaking' ? 'Speaking...' : 'Listening')}
                                </p>
                            </div>
                        </div>

                        <button 
                            onClick={handleSave}
                            disabled={hasSaved || messages.length < 2}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border transition-all
                                ${hasSaved 
                                    ? 'bg-green-900/50 border-green-500 text-green-300 cursor-default' 
                                    : 'bg-white/5 border-white/20 text-white hover:bg-white/10'
                                }
                                ${messages.length < 2 ? 'opacity-50 cursor-not-allowed' : ''}
                            `}
                        >
                            <Save size={14} />
                            {hasSaved ? 'Saved' : 'Save Record'}
                        </button>
                    </div>

                    {/* Messages Area */}
                    <div 
                        ref={scrollRef}
                        className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar"
                    >
                        <div className="text-xs text-gray-500 text-center mb-4 italic border-b border-white/5 pb-2">
                            Memory Data: {selectedItem.details}
                        </div>

                        {messages.map((msg) => (
                            <div 
                                key={msg.id} 
                                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                            >
                                <div className={`
                                    max-w-[85%] p-3 rounded-2xl text-sm leading-relaxed
                                    ${msg.role === 'user' 
                                        ? 'bg-purple-900/80 text-white rounded-tr-sm border border-purple-500/30' 
                                        : 'bg-cyan-950/80 text-cyan-50 rounded-tl-sm border border-cyan-500/30'
                                    }
                                `}>
                                    <p>{msg.text}</p>
                                    {msg.role === 'ai' && msg.isAudioPlaying && (
                                        <div className="mt-2 flex items-center gap-2 text-[10px] text-cyan-400 font-mono">
                                            <Radio size={12} className="animate-pulse" /> Speaking...
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                        
                        {status === 'thinking' && (
                            <div className="flex justify-start">
                                <div className="bg-cyan-950/40 p-3 rounded-2xl rounded-tl-sm border border-white/5 flex items-center gap-2">
                                    <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                                    <span className="text-xs text-cyan-200">Processing response...</span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Input Area */}
                    <form onSubmit={handleSubmit} className="p-3 border-t border-white/10 bg-black/40 shrink-0 flex gap-2 items-center">
                        <button
                            type="button"
                            onClick={handleMicClick}
                            className={`p-2 rounded-full border transition-all ${isListening ? 'bg-red-500/20 border-red-500 text-red-500 animate-pulse' : 'bg-black/50 border-white/10 text-gray-400 hover:text-white'}`}
                        >
                            <Mic size={18} />
                        </button>
                        
                        <input
                            ref={inputRef}
                            type="text"
                            disabled={status !== 'idle' && status !== 'speaking'}
                            placeholder={language === 'zh' ? "Ask Lin about this memory..." : "Ask Lin about this memory..."}
                            className="flex-1 bg-black/50 border border-white/10 rounded-full px-4 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50 disabled:opacity-50"
                        />
                        <button 
                            type="submit"
                            disabled={status !== 'idle' && status !== 'speaking'}
                            className="bg-cyan-600 hover:bg-cyan-500 disabled:bg-gray-700 text-white p-2 rounded-full transition-colors"
                        >
                            <Send size={18} />
                        </button>
                    </form>
                </div>
             </div>
        )}
    </div>
  );
};
